import { nextTick, shallowRef, toValue } from 'vue'
import type { MaybeRefOrGetter } from 'vue'
import {
  SHIFT_SPRING,
  holdLayout,
  resolveInsertionIndex,
  resolveRowShifts,
  useSortable,
} from './useSortable'
import type {
  GroupMemberBinding,
  SortableAxis,
  SortableGroupHandle,
  SortableSource,
  UseSortableOptions,
  UseSortableReturn,
} from './useSortable'
import { createSpring } from '../motion/useSpringValue'
import type { SpringHandle } from '../motion/useSpringValue'
import {
  contentOffset,
  findScrollParent,
  sightAlong,
  moveRow,
  scrollIntoReach,
} from './sortableAutoScroll'
import type { Point } from './sortableSettle'
import { prefersReducedMotion } from './dom'
import { nearestSlot, slotAt, slotOffset, translateOf } from './sortableGrid'
import type { GridLayout } from './sortableGrid'

/** Where a dragged value sits, or would land, within one member list. */
export interface GroupDropPosition {
  groupId: string | number
  index: number
}

/** Everything `canDrop`/`beforeDrop`/`onDropError` need to describe a cross-container move. */
export interface GroupDropDetails {
  value: string | number
  from: GroupDropPosition
  to: GroupDropPosition
}

export interface UseSortableGroupOptions {
  /**
   * Splice the item at `from.index` out of the array named by `from.groupId`, in at `to.index` of
   * `to.groupId`'s. `value` is the item's key from a Sortable, but its position from `v-draggable`.
   */
  onTransfer: (value: string | number, from: GroupDropPosition, to: GroupDropPosition) => void
  /** Vetoes a cross-container move — e.g. a WIP limit on the target column. Asked again whenever
   * the target list or slot changes while dragging, and once more at the drop. */
  canDrop?: (details: GroupDropDetails) => boolean
  /** Async gate at drop time. Rejection reverts, same contract as `useSortable`'s own. */
  beforeDrop?: (details: GroupDropDetails) => boolean | Promise<boolean>
  /** `beforeDrop` threw or rejected; the move is already reverted by the time this fires. */
  onDropError?: (error: unknown, details: GroupDropDetails) => void
  /** `false` skips the springs for the ghost gap opened in a foreign column while hovering it. */
  motion?: MaybeRefOrGetter<boolean>
}

interface GroupContainerRect {
  groupId: string | number
  left: number
  top: number
  right: number
  bottom: number
}

/** Which registered container the point is over — inside a rect wins;
 * otherwise the nearest one by clamped edge distance, so a drag that
 * slightly overshoots a column still resolves sensibly. `null` only when
 * there's nothing registered at all. */
export function resolveHoveredGroup(
  containers: readonly GroupContainerRect[],
  point: { x: number; y: number },
): string | number | null {
  for (const rect of containers) {
    if (
      point.x >= rect.left &&
      point.x <= rect.right &&
      point.y >= rect.top &&
      point.y <= rect.bottom
    ) {
      return rect.groupId
    }
  }
  let best: GroupContainerRect | null = null
  let bestDistance = Infinity
  for (const rect of containers) {
    const dx = Math.max(rect.left - point.x, 0, point.x - rect.right)
    const dy = Math.max(rect.top - point.y, 0, point.y - rect.bottom)
    const distance = dx * dx + dy * dy
    if (distance < bestDistance) {
      bestDistance = distance
      best = rect
    }
  }
  return best?.groupId ?? null
}

/** Next/previous id in visual order, clamped at either end. `null` if
 * `currentId` isn't in `order` at all. */
export function resolveAdjacentGroup(
  order: readonly (string | number)[],
  currentId: string | number,
  direction: 1 | -1,
): string | number | null {
  const index = order.indexOf(currentId)
  if (index === -1) return null
  const next = index + direction
  return next >= 0 && next < order.length ? order[next]! : null
}

function translateFor(offset: number, axis: SortableAxis): string {
  if (offset === 0) return ''
  return axis === 'x' ? `${offset}px 0` : `0 ${offset}px`
}

function captureTops(binding: GroupMemberBinding): Map<HTMLElement, Point> {
  const tops = new Map<HTMLElement, Point>()
  for (const row of binding.rows()) {
    const el = binding.getElement(row.value)
    if (!el) continue
    const rect = el.getBoundingClientRect()
    tops.set(el, { x: rect.left, y: rect.top })
  }
  return tops
}

function focusHandle(el: HTMLElement) {
  // The row itself when it's what you hold (`handle="item"`), not a button in its card.
  const handle = el.tabIndex < 0 && el.querySelector<HTMLElement>('button, [tabindex]')
  ;(handle || el).focus()
}

/**
 * Coordinates cross-container drag between multiple `useSortable()` lists —
 * the primitive a Kanban board (or any "drag between lists" UI) is built
 * from. Each list still calls `useSortable()` itself, either directly with
 * this handle as its `group` option, or via the `.join()` convenience below.
 *
 * The origin list keeps full ownership of the pointer/keyboard gesture for
 * its whole duration — this only ever decides which container currently
 * shows the open gap, and runs the actual transfer on drop.
 */
export function useSortableGroup(options: UseSortableGroupOptions): SortableGroupHandle {
  const members = new Map<string | number, GroupMemberBinding>()
  // Ghost shifts closing on their own, by row: a new shift for the row takes over from them.
  const settlingGhosts = new WeakMap<HTMLElement, ReturnType<typeof createSpring>>()

  let originGroupId: string | number | null = null
  let sessionSource: SortableSource = 'pointer'
  let currentHostId: string | number | null = null
  let currentIndex = 0
  let ghostBands: { value: string | number; start: number; size: number }[] = []
  let ghostSprings = new Map<string | number, SpringHandle>()
  // canDrop's verdict on the current list and slot, and which ones it was asked about.
  let vetoed = false
  let askedFor = ''

  function reducedMotion(): boolean {
    if (toValue(options.motion) === false) return true
    return prefersReducedMotion()
  }

  // The lists' boxes for this drag, measured again only once something has moved them (a scroll,
  // a list making room): read per pointermove, after the move's own writes, each was a layout.
  let rectsCache: GroupContainerRect[] | null = null
  const forgetRects = () => (rectsCache = null)
  function containerRects(): GroupContainerRect[] {
    return (rectsCache ??= measureRects())
  }
  function measureRects(): GroupContainerRect[] {
    const rects: GroupContainerRect[] = []
    for (const [groupId, binding] of members) {
      const el = binding.container()
      if (!el) continue
      const rect = el.getBoundingClientRect()
      rects.push({
        groupId,
        left: rect.left,
        top: rect.top,
        right: rect.right,
        bottom: rect.bottom,
      })
    }
    return rects
  }

  function visualOrder(axis: SortableAxis): (string | number)[] {
    const entries: { groupId: string | number; pos: number }[] = []
    for (const [groupId, binding] of members) {
      const rect = binding.container()?.getBoundingClientRect()
      if (!rect) continue
      entries.push({ groupId, pos: axis === 'x' ? rect.left : rect.top })
    }
    entries.sort((a, b) => a.pos - b.pos)
    return entries.map((entry) => entry.groupId)
  }

  // Ghost bands are frozen in viewport coordinates; the host list may scroll after that.
  let ghostScrollEl: HTMLElement | null = null
  let ghostOffsetAtFreeze = 0

  // A host whose items wrap (a card grid): the gap opens slot to slot in reading order.
  let ghostGrid: GridLayout | null = null

  function freezeBands(binding: GroupMemberBinding) {
    const axis = binding.axis()
    ghostGrid = binding.grid()
    ghostScrollEl = findScrollParent(binding.container(), axis)
    ghostOffsetAtFreeze = contentOffset(ghostScrollEl, axis)
    ghostBands = binding.rows().map((row) => {
      const rect = binding.getElement(row.value)?.getBoundingClientRect()
      return {
        value: row.value,
        start: rect ? (axis === 'x' ? rect.left : rect.top) : 0,
        size: rect ? (axis === 'x' ? rect.width : rect.height) : 0,
      }
    })
  }

  function driveGhost(hostBinding: GroupMemberBinding, insertionIndex: number, blockSize: number) {
    const instant = reducedMotion()
    const axis = hostBinding.axis()
    const layout = ghostGrid
    const shifts = resolveRowShifts(
      ghostBands.map((band) => ({ value: band.value, wasBelowSource: false })),
      insertionIndex,
      layout ? 1 : blockSize,
    )
    const near = ghostSight(axis)
    for (const [home, band] of ghostBands.entries()) {
      const { value } = band
      const shift = shifts.get(value) ?? 0
      const still = instant || !near(band)
      let spring = ghostSprings.get(value)
      // Out of sight and in place already: nothing to move.
      if (!spring && !near(band) && shift === 0) continue
      let settling: ReturnType<typeof createSpring> | undefined
      if (!spring) {
        // Still settling from a moment ago (the pointer came straight back): it takes over from
        // there, so two springs never write the same row.
        const row = hostBinding.getElement(value)
        settling = row ? settlingGhosts.get(row) : undefined
        if (row) settlingGhosts.delete(row)
        settling?.destroy()
        spring = createSpring(settling?.value ?? 0, SHIFT_SPRING, (offset) => {
          const el = hostBinding.getElement(value)
          if (!el) return
          el.style.translate = layout
            ? translateOf(slotOffset(layout.slots, home, offset))
            : translateFor(offset, axis)
        })
        ghostSprings.set(value, spring)
      }
      moveRow(spring, shift, still, settling?.velocity)
    }
  }

  /** Whether a frozen band is near enough to the window to be seen moving, wherever it scrolled. */
  function ghostSight(axis: SortableAxis): (band: { start: number; size: number }) => boolean {
    const scrolled = contentOffset(ghostScrollEl, axis) - ghostOffsetAtFreeze
    const inSight = sightAlong(axis)
    return ({ start, size }) => inSight(start - scrolled, start - scrolled + size)
  }

  /** Springs a foreign host's ghost gap closed. Springs are abandoned, not
   * awaited or destroyed — they keep settling to 0 on their own via the
   * shared rAF loop, same pattern `useSortable`'s own settle springs use. */
  function settleGhost() {
    const instant = reducedMotion()
    const host = currentHostId == null ? undefined : members.get(currentHostId)
    const near = ghostSight(host?.axis() ?? 'y')
    for (const band of ghostBands) {
      const spring = ghostSprings.get(band.value)
      if (!spring) continue
      const still = instant || !near(band)
      moveRow(spring, 0, still)
      const row = host?.getElement(band.value)
      if (row && !still) settlingGhosts.set(row, spring)
    }
    ghostSprings = new Map()
    ghostBands = []
    ghostGrid = null
  }

  function positionPreviewAtGap(
    originBinding: GroupMemberBinding,
    hostBinding: GroupMemberBinding,
    insertionIndex: number,
  ) {
    const containerRect = hostBinding.container()?.getBoundingClientRect()
    if (!containerRect) return
    const axis = hostBinding.axis()
    if (ghostGrid) {
      const slot = slotAt(ghostGrid.slots, insertionIndex)
      originBinding.setPreviewPosition(containerRect.top + slot.y, containerRect.left + slot.x)
      return
    }
    const band = ghostBands[insertionIndex]
    const last = ghostBands[ghostBands.length - 1]
    const along = band ? band.start : last ? last.start + last.size : 0
    if (axis === 'x') originBinding.setPreviewPosition(containerRect.top, along)
    else originBinding.setPreviewPosition(along, containerRect.left)
  }

  function switchHost(newHostId: string | number) {
    forgetRects()
    if (currentHostId === newHostId) return
    if (currentHostId === originGroupId) {
      members.get(originGroupId!)?.onHostChange(false)
    } else if (currentHostId != null) {
      settleGhost()
      members.get(currentHostId)?.onForeignHover(false)
      members.get(currentHostId)?.makeRoom(0)
    }
    currentHostId = newHostId
    askedFor = ''
    if (vetoed) members.get(originGroupId!)?.setValidDrop(true)
    vetoed = false
    if (newHostId === originGroupId) {
      members.get(originGroupId!)?.onHostChange(true)
    } else {
      freezeBands(members.get(newHostId)!)
      members.get(newHostId)?.onForeignHover(true)
      // The list grows to take the row in, so the gap has real room, at its end too.
      const size = members.get(originGroupId!)?.draggedBlockSize()
      if (size) members.get(newHostId)?.makeRoom(size)
    }
  }

  function resetSession() {
    // After the drop has measured and set its glides, unless another drag began.
    setTimeout(() => originGroupId == null && (active.value = false))
    forgetRects()
    if (typeof window !== 'undefined')
      window.removeEventListener('scroll', forgetRects, { capture: true })
    if (currentHostId != null && currentHostId !== originGroupId) {
      members.get(currentHostId)?.onForeignHover(false)
      members.get(currentHostId)?.makeRoom(0)
    }
    if (vetoed && originGroupId != null) members.get(originGroupId)?.setValidDrop(true)
    vetoed = false
    askedFor = ''
    originGroupId = null
    currentHostId = null
    currentIndex = 0
    ghostBands = []
    ghostGrid = null
    ghostSprings = new Map()
    sessionSource = 'pointer'
  }

  function __register(groupId: string | number, binding: GroupMemberBinding) {
    members.set(groupId, binding)
    // The first list's unregister must not drop a later list that took the same id.
    return () => {
      if (members.get(groupId) === binding) members.delete(groupId)
    }
  }

  // A drag in any list: a list that renders only some of its rows keeps them all until it ends.
  const active = shallowRef(false)
  function __prepare(): boolean {
    let ready = true
    for (const binding of members.values()) if (binding.prepare && !binding.prepare()) ready = false
    return ready
  }

  function __beginSession(
    groupId: string | number,
    value: string | number,
    source: SortableSource,
  ) {
    active.value = true
    originGroupId = groupId
    sessionSource = source
    currentHostId = groupId
    forgetRects()
    if (typeof window !== 'undefined')
      window.addEventListener('scroll', forgetRects, { capture: true, passive: true })
    currentIndex = members.get(groupId)?.sourceSlot() ?? 0
  }

  // Asks canDrop about the list and slot the drag is over, once per change: a refused list shows
  // refused and opens no gap, and the dragged row shows blocked.
  function judge(origin: GroupMemberBinding, host: GroupMemberBinding): boolean {
    const value = origin.draggedValue()
    const key = `${String(currentHostId)}\u0000${currentIndex}`
    if (!options.canDrop || value == null || key === askedFor) return vetoed
    askedFor = key
    const refused = !options.canDrop({
      value,
      from: { groupId: originGroupId!, index: origin.sourceSlot() },
      to: { groupId: currentHostId!, index: currentIndex },
    })
    if (refused === vetoed) return vetoed
    vetoed = refused
    host.onForeignHover(true, !refused)
    origin.setValidDrop(!refused)
    host.makeRoom(refused ? 0 : origin.draggedBlockSize())
    return vetoed
  }

  // The gap opens at the slot, or nowhere on a refused list.
  function showSlot(origin: GroupMemberBinding, host: GroupMemberBinding) {
    const refused = judge(origin, host)
    driveGhost(host, refused ? ghostBands.length : currentIndex, origin.draggedBlockSize())
  }

  function __pointerMove(point: { x: number; y: number }) {
    if (originGroupId == null) return
    const hoveredId = resolveHoveredGroup(containerRects(), point)
    if (hoveredId == null) return
    switchHost(hoveredId)
    if (currentHostId === originGroupId) return
    const hostBinding = members.get(currentHostId!)!
    const origin = members.get(originGroupId)!
    const axis = hostBinding.axis()
    // The card's centre, as a same-list drag uses the block's centre, so where a card lands
    // doesn't depend on where it was grabbed. Taken from the pointer, not the preview, which
    // `restrictToList` holds inside the list: a card taller than the first one could never get its
    // centre above that one's, and the top slot would be out of reach.
    const centre = origin.dragCentre(point) ?? point
    const along = axis === 'x' ? centre.x : centre.y
    const list = hostBinding.container()?.getBoundingClientRect()
    currentIndex =
      ghostGrid && list
        ? // The slot, of every one plus one past the end, nearest the card's centre.
          nearestSlot(
            ghostGrid.slots,
            { x: centre.x - list.left, y: centre.y - list.top },
            ghostGrid.slots.length + 1,
          )
        : resolveInsertionIndex(
            ghostBands,
            along + contentOffset(ghostScrollEl, axis) - ghostOffsetAtFreeze,
          )
    showSlot(origin, hostBinding)
  }

  function __keyboardMove(direction: 1 | -1, kind: 'reorder' | 'transfer') {
    if (originGroupId == null || currentHostId == null) return
    const origin = members.get(originGroupId)!

    if (kind === 'transfer') {
      const order = visualOrder(origin.axis())
      const nextHostId = resolveAdjacentGroup(order, currentHostId, direction)
      if (nextHostId == null) return
      switchHost(nextHostId)
      const hostBinding = members.get(nextHostId)!
      currentIndex = hostBinding.rows().length
      if (nextHostId === originGroupId) origin.resumeOwnRows(currentIndex)
      else {
        showSlot(origin, hostBinding)
        positionPreviewAtGap(origin, hostBinding, currentIndex)
      }
      return
    }

    const hostBinding = members.get(currentHostId)!
    currentIndex = Math.min(Math.max(currentIndex + direction, 0), hostBinding.rows().length)
    if (currentHostId === originGroupId) origin.resumeOwnRows(currentIndex)
    else {
      showSlot(origin, hostBinding)
      positionPreviewAtGap(origin, hostBinding, currentIndex)
    }
  }

  async function performTransfer() {
    const origin = members.get(originGroupId!)
    const dest = members.get(currentHostId!)
    const value = origin?.draggedValue()
    if (!origin || !dest || value == null) {
      resetSession()
      return
    }
    const from: GroupDropPosition = { groupId: originGroupId!, index: origin.sourceSlot() }
    const to: GroupDropPosition = { groupId: currentHostId!, index: currentIndex }
    const details: GroupDropDetails = { value, from, to }

    if (options.canDrop && !options.canDrop(details)) {
      await rejectTransfer(origin)
      return
    }
    if (options.beforeDrop) {
      const turn = ++sessionSeq
      let approved = false
      try {
        const verdict = options.beforeDrop(details)
        if (verdict instanceof Promise) {
          origin.setPending(true)
          approved = await verdict
        } else approved = verdict
      } catch (error) {
        options.onDropError?.(error, details)
        approved = false
      } finally {
        origin.setPending(false)
      }
      // Cancelled while it was being decided: the transfer never happens.
      if (turn !== sessionSeq) return
      if (!approved) {
        await rejectTransfer(origin)
        return
      }
    }

    const releaseVelocity = origin.releaseVelocity()
    const previewRect = origin.previewRect()
    const departCapture = origin.beginDepart()
    const destBefore = captureTops(dest)
    // A list whose values are positions (`v-draggable`) already has a row by this one: there, the
    // row that lands is the one at the drop's index.
    const taken = !!dest.getElement(value)
    const destCount = dest.rows().length
    const destAxis = dest.axis()
    const keyboardSourced = sessionSource === 'keyboard'
    const destGhostVelocities = new Map<HTMLElement, number>()
    for (const [rowValue, spring] of ghostSprings) {
      const el = dest.getElement(rowValue)
      if (el) {
        // A grid's ghost shifts run in slots, not px: its rows land from a standstill.
        if (!ghostGrid) destGhostVelocities.set(el, spring.velocity)
        // Otherwise the leftover shift is still there when `destAfter` reads
        // this row's real position below, cancelling out of the FLIP delta
        // and stranding it at its mid-hover offset instead of its true slot.
        el.style.translate = ''
      }
      spring.destroy()
    }
    ghostSprings = new Map()

    // Taken now, while the lifted row is still on the page to copy.
    const lifted = keyboardSourced ? null : origin.copyLiftedRow()
    origin.fadePlaceholder()
    // The row takes over the room its new list made for it, in the same frame, so neither moves.
    dest.makeRoom(0, true)
    const leaving = origin.draggedBlockSize()
    holdLayout(origin.container(), dest.container())
    options.onTransfer(value, from, to)
    resetSession()

    await nextTick()

    origin.finishDepart(departCapture)

    const landed = !taken
      ? value
      : dest.rows().length > destCount
        ? dest.rows()[to.index]?.value
        : undefined
    const destEl = landed === undefined ? null : dest.getElement(landed)
    // Measured after any scroll that shows the new slot, so the column's rows glide through it.
    if (destEl) scrollIntoReach(destEl, destAxis)
    const destAfter = captureTops(dest)
    const velocity = destAxis === 'x' ? { x: releaseVelocity, y: 0 } : { x: 0, y: releaseVelocity }
    // A floating copy flies into the new slot above every column, and the card shows once it's
    // there. The real card would be clipped by its new list and pass under its new neighbours.
    // A lifted real card ('element') lands the same way, through a copy of itself.
    const copy = destEl && !keyboardSourced ? (origin.takeCopy() ?? lifted) : null
    if (copy !== lifted) lifted?.remove()
    origin.destroyOwnPreview()
    // The list it left closes up behind it instead of snapping to its new size.
    origin.makeRoom(leaving, true)
    origin.makeRoom(0)
    if (copy && destEl) dest.landCopy(copy, destEl, landed!, velocity)
    if (!copy && destEl && previewRect) {
      const after = destAfter.get(destEl)
      if (after) {
        // Both axes: the preview was wherever the pointer left it, and the whole way from there
        // to the slot glides.
        const delta = { x: previewRect.left - after.x, y: previewRect.top - after.y }
        if (Math.abs(delta.x) >= 0.5 || Math.abs(delta.y) >= 0.5)
          dest.settle(destEl, landed!, delta, velocity, true)
        else destEl.style.translate = ''
      }
    }
    // The landing watches the destination's rows too: an optimistic update that re-sorts the
    // column right after the drop then glides them instead of snapping.
    dest.watchRows()
    // The rest of the destination's rows land through the same settler, so one writer owns
    // their translate if the column re-sorts while they settle.
    const destValueOf = new Map<HTMLElement, string | number>()
    for (const row of dest.rows()) {
      const el = dest.getElement(row.value)
      if (el) destValueOf.set(el, row.value)
    }
    const inSight = sightAlong(destAxis)
    for (const [el, before] of destBefore) {
      if (el === destEl) continue
      const rowValue = destValueOf.get(el)
      const after = destAfter.get(el)
      if (rowValue == null || !after) continue
      const delta = { x: before.x - after.x, y: before.y - after.y }
      if (Math.abs(delta.x) < 0.5 && Math.abs(delta.y) < 0.5) continue
      const [from, to] = [before[destAxis], after[destAxis]]
      if (!inSight(Math.min(from, to), Math.max(from, to) + leaving)) continue
      const carried = destGhostVelocities.get(el) ?? 0
      dest.settle(
        el,
        rowValue,
        delta,
        destAxis === 'x' ? { x: carried, y: 0 } : { x: 0, y: carried },
      )
    }

    if (keyboardSourced && destEl) focusHandle(destEl)
  }

  async function rejectTransfer(origin: GroupMemberBinding) {
    settleGhost()
    resetSession()
    await origin.revertLocally()
  }

  async function __finish() {
    if (originGroupId == null) return
    if (currentHostId === originGroupId || currentHostId == null) {
      const origin = members.get(originGroupId)
      resetSession()
      await origin?.commitLocally()
      return
    }
    await performTransfer()
  }

  // Each pending transfer's turn: a cancel meanwhile moves it on, and the late verdict is dropped.
  let sessionSeq = 0
  function __cancel() {
    sessionSeq++
    if (originGroupId == null) return
    const origin = members.get(originGroupId)
    if (currentHostId !== originGroupId) settleGhost()
    resetSession()
    void origin?.revertLocally()
  }

  /** `useSortable()` with `group`/`groupId` already wired in — a column is one
   * call instead of two things to keep consistent by hand. `groupId` is
   * optional (auto-assigned if omitted), but a real one is what `onTransfer`
   * receives to know which array/branch it's dealing with. */
  function join(
    memberOptions: Omit<UseSortableOptions, 'group' | 'groupId'> & { groupId?: string | number },
  ): UseSortableReturn {
    return useSortable({ ...memberOptions, group: handle, groupId: memberOptions.groupId })
  }

  function __hostContainer(): HTMLElement | null {
    return currentHostId == null ? null : (members.get(currentHostId)?.container() ?? null)
  }

  function __hostScroller(): HTMLElement | null {
    const host = currentHostId == null ? undefined : members.get(currentHostId)
    return host ? findScrollParent(host.container(), host.axis()) : null
  }

  const handle: SortableGroupHandle = {
    join,
    __register,
    __beginSession,
    __pointerMove,
    __keyboardMove,
    __finish,
    __cancel,
    __hostScroller,
    __hostContainer,
    __prepare,
    __active: active,
  }
  return handle
}
