import { getCurrentScope, onScopeDispose, shallowRef, toValue, watch } from 'vue'
import type { MaybeRefOrGetter, Ref } from 'vue'
import { motionOffAt } from '../motion/styleHolder'
import { createSpring } from '../motion/useSpringValue'
import type { SpringName } from '../motion/springNames'
import type { Spring } from '../motion/types'
import { prefersReducedMotion } from './dom'
import { CONTROL, createClickGuard, itemsIn } from './dragDom'
import type { ElRef } from './dom'
import { DRAG_THRESHOLD, gestureSprings } from './gesture'
import { isOwnPress, isPointerTaken } from './pointerOwner'
import { AUTO_SCROLL_EDGE, AUTO_SCROLL_MAX_SPEED, findScrollParent } from './sortableAutoScroll'

// A drag-select band: drag across empty space in a box and everything it touches is selected. The
// box's children are the items (the same convention as useWheel), or what `items` matches inside it,
// by their position among them, or by what `getKey` reads off each.
// An item is judged in the content of whatever scrolls it, so a column that scrolls by itself keeps
// what went past, and a row a virtual list stops drawing is remembered where it was.
// A press on a control inside (a button, a link, a field) is the control's own. So is one on an item,
// unless the markup says the items are only there to be picked: options in a multi-select list, or
// checkboxes.
// A mouse or pen draws it at once; a touch has to press and hold first, so a swipe still scrolls,
// except where `touch-action: none` says nothing scrolls.

/** How long a touch holds still before it starts a band, in ms. */
const HOLD = 350

export interface UseDragSelectOptions<K = number> {
  /** The box you drag in. Its children are the items; one with `pointer-events: none` isn't. */
  el: ElRef<HTMLElement | null>
  /**
   * A CSS selector for the items at any depth in the box, for example the cards in a board's
   * columns. A drag that starts on an item is that item's own, unless the items are options of a
   * list that takes several (`role="option"` in `aria-multiselectable="true"`) or checkboxes, and
   * don't drag. An item the band never reached in a column that scrolls isn't selected. Default: the
   * box's children.
   */
  items?: MaybeRefOrGetter<string | undefined>
  /** Ignores the pointer. */
  disabled?: MaybeRefOrGetter<boolean>
  /**
   * `true` lets the band's moving corner trail the pointer on a spring, so it stretches and catches
   * up: the nearest ConfigProvider's `spring`, else the default every component uses. A name or
   * `{ damping, response }` sets your own, and a bouncy one overshoots a little. What's selected
   * follows the band you see. Default: the corner stays under the pointer. Reduced motion and
   * `motion: false` keep it there.
   */
  spring?: MaybeRefOrGetter<boolean | Spring | SpringName | undefined>
  /**
   * What identifies an item, read from its element: `(el) => Number(el.dataset.id)`. `selected` then
   * holds these. A virtual list needs it, because a row's position changes as rows are drawn and
   * removed, and one no longer drawn stays selected while the band covers where it was. Default: the
   * item's position.
   */
  getKey?: (el: Element, index: number) => K
  /** Your own ref to keep the selection in, when it lives outside. Default: a new one. */
  selected?: Ref<K[]>
}

export interface UseDragSelectReturn<K = number> {
  /**
   * The band, in px from the box's top left, live. Draw it inside the box (`position: absolute`,
   * `pointer-events: none`) and link its look to these with `v-animate` live values. Give `x` as
   * text, `` x: () => `${x.value}px` ``: a plain number is mirrored in a right-to-left page.
   */
  x: Ref<number>
  y: Ref<number>
  width: Ref<number>
  height: Ref<number>
  /**
   * How far the band's moving corner is behind the pointer along each axis, px, live: the band's
   * tension. It's negative when the corner overshoots. Bow the band's sides in by it, as a stretched
   * rubber band pinches. Zero without a `spring`.
   */
  stretch: Ref<{ x: number; y: number }>
  /** Whether a band is being drawn. */
  isDragging: Ref<boolean>
  /**
   * The selected items, by position among the box's children, or among the `items` matches in
   * document order. With `getKey`, by their keys. Set it to select from code.
   */
  selected: Ref<K[]>
  /** Selects nothing. */
  clear: () => void
}

// Scrolling boxes between an item and the box, and the band as their content sees it this frame.
interface Chain {
  els: HTMLElement[]
  x0: number
  y0: number
  frame: number
  dx: number
  dy: number
  hit: boolean
  left: number
  top: number
  right: number
  bottom: number
}
// Where a covered item was, in its chain's content.
interface Spot {
  l: number
  t: number
  r: number
  b: number
  chain: Chain | undefined
  frame: number
}
let warned = false

/** What a multi-select list calls its items. */
const PICKED = '[role=option],[role=gridcell],[role=row]'
/** The checkbox an item is: itself, or the one it labels. */
function checkboxOf(item: Element) {
  const input = item instanceof HTMLLabelElement ? item.control : item
  return input instanceof HTMLInputElement && input.type === 'checkbox' ? input : null
}
/** Whether a drag on this item selects: it's there to be picked, and nothing under the press drags. */
function isPickable(item: Element, target: Element, box: Element) {
  const drags = target.closest('[draggable=true]')
  if (drags && box.contains(drags)) return false
  const checkbox = checkboxOf(item)
  return checkbox
    ? !checkbox.disabled
    : item.matches(PICKED) && !!item.closest('[aria-multiselectable=true]')
}

// Where a band that began at `p` starts in content that has since scrolled by `d`.
const anchor = (p: number, lo: number, hi: number, d: number) =>
  p < lo ? lo + Math.min(0, d) : p > hi ? hi + Math.max(0, d) : p
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi)
const edgePush = (pos: number, lo: number, hi: number, start: number) =>
  pos - lo < AUTO_SCROLL_EDGE && pos < start
    ? -Math.min(2, 1 - (pos - lo) / AUTO_SCROLL_EDGE)
    : hi - pos < AUTO_SCROLL_EDGE && pos > start
      ? Math.min(2, 1 - (hi - pos) / AUTO_SCROLL_EDGE)
      : 0

export function useDragSelect<K = number>(
  options: UseDragSelectOptions<K>,
): UseDragSelectReturn<K> {
  const x = shallowRef(0)
  const y = shallowRef(0)
  const width = shallowRef(0)
  const height = shallowRef(0)
  const stretch = shallowRef({ x: 0, y: 0 })
  const isDragging = shallowRef(false)
  const selected = options.selected ?? (shallowRef<K[]>([]) as Ref<K[]>)
  const clickGuard = createClickGuard()

  let pointerId: number | null = null
  let committed = false
  // The press began on an item, whose click is the list's own.
  let onItem = false
  let origin = { x: 0, y: 0 }
  let from = { x: 0, y: 0 }
  let last = { x: 0, y: 0 }
  // Where the corner is heading: the pointer, kept inside the box.
  let aim = { x: 0, y: 0 }
  let base: K[] = []
  let baseSet = new Set<K>()
  // What the band covers, by key, and where each was.
  let covered = new Map<K, Spot>()
  let dirty = false
  let frameId = 0
  let count = -1
  let rtl = false
  // Boxes inside that scroll by themselves, found as their items are.
  let inner: { el: HTMLElement; x: boolean; y: boolean }[] = []
  // Shift adds to what's selected, ctrl or cmd toggles, plain replaces. From a checkbox, the rest
  // follow it: on from one that's off, off from one that's on.
  let mode: 'replace' | 'add' | 'toggle' | 'remove' = 'replace'
  let frame = 0
  let before = 0
  // The band is where this frame's last move put it.
  let current = false
  let userSelect = ''
  // Let go, the band is still catching up; and Escape froze what's selected.
  let settling = false
  let frozen = false
  // A touch that is still waiting out its hold, and the timer for it.
  let holding = false
  let holdTimer = 0
  // The band's moving corner, one spring per axis: they share dynamics, so the corner stays put.
  // Both move in one frame, so the first leaves the band to the second.
  let moving = false
  const sx = createSpring(0, { epsilon: 0.5 }, () => moving || sy.isAnimating || place())
  const sy = createSpring(0, { epsilon: 0.5 }, place)

  const el = () => toValue(options.el)
  // The box's scale under a transform, so a scaled box still gets its own px.
  const scaleOf = (box: HTMLElement, r: DOMRect) =>
    (box.offsetWidth && r.width / box.offsetWidth) || 1
  // A point on screen, in px from the box's top left including what it has scrolled.
  function inBox(box: HTMLElement, cx: number, cy: number) {
    const r = box.getBoundingClientRect()
    const s = scaleOf(box, r)
    return {
      x: (cx - r.left) / s - box.clientLeft + box.scrollLeft,
      y: (cy - r.top) / s - box.clientTop + box.scrollTop,
    }
  }
  // Read once per element per band: every item is asked on every frame.
  let pressable = new WeakMap<Element, boolean>()
  function isItem(node: Element) {
    let yes = pressable.get(node)
    if (yes === undefined)
      pressable.set(node, (yes = getComputedStyle(node).pointerEvents !== 'none'))
    return yes
  }
  const itemsOf = (box: HTMLElement) => {
    const match = toValue(options.items)
    return match ? [...box.querySelectorAll(match)] : itemsIn(box)
  }
  // What scrolls or clips each item inside the box, found once per band.
  let chainByParent = new WeakMap<Element, Chain | null>()
  let chainByClip = new WeakMap<Element, Chain>()
  function chainOf(item: Element, box: HTMLElement): Chain | undefined {
    const parent = item.parentElement
    if (!parent || parent === box) return undefined
    let chain = chainByParent.get(parent)
    if (chain !== undefined) return chain ?? undefined
    const els: HTMLElement[] = []
    let x0 = 0
    let y0 = 0
    for (let up: HTMLElement | null = parent; up && up !== box; up = up.parentElement) {
      const style = getComputedStyle(up)
      if (style.overflow === 'visible') continue
      els.push(up)
      x0 += up.scrollLeft
      y0 += up.scrollTop
      if (!inner.some((known) => known.el === up))
        inner.push({
          el: up,
          x: /auto|scroll/.test(style.overflowX),
          y: /auto|scroll/.test(style.overflowY),
        })
    }
    chain = els.length ? chainByClip.get(els[0]!) : null
    if (chain === undefined) {
      chain = {
        els,
        x0,
        y0,
        frame: 0,
        dx: 0,
        dy: 0,
        hit: false,
        left: 0,
        top: 0,
        right: 0,
        bottom: 0,
      }
      chainByClip.set(els[0]!, chain)
    }
    chainByParent.set(parent, chain)
    return chain ?? undefined
  }

  // Where the pointer is now, and the band's moving corner heading there (on a spring, or at once).
  function update() {
    const box = el()
    if (!box) return
    const p = inBox(box, last.x, last.y)
    // In a right-to-left box the content runs left of zero.
    const px = rtl
      ? clamp(p.x, box.clientWidth - box.scrollWidth, box.clientWidth)
      : clamp(p.x, 0, box.scrollWidth)
    const py = clamp(p.y, 0, box.scrollHeight)
    aim = { x: px, y: py }
    const spring = springNow(box)
    if (!spring) {
      moving = true
      sx.jump(px)
      moving = false
      sy.jump(py)
    } else {
      sx.set(px, spring)
      sy.set(py, spring)
    }
  }
  function springNow(box: HTMLElement): Spring | undefined {
    const own = toValue(options.spring)
    if (!own || prefersReducedMotion() || motionOffAt(box)) return undefined
    return gestureSprings(box, own === true ? undefined : own).settle
  }

  // The band from where the drag began to its moving corner, and what it touches.
  function place() {
    const box = el()
    if (!box || (!committed && !settling)) return
    const left = Math.min(from.x, sx.value)
    const top = Math.min(from.y, sy.value)
    const w = Math.abs(sx.value - from.x)
    const h = Math.abs(sy.value - from.y)
    x.value = left
    y.value = top
    width.value = w
    height.value = h
    // Behind the pointer along the way it's going: positive stretched, negative overshot.
    const along = (corner: number, origin: number, aim: number) =>
      (aim - corner) * (Math.sign(corner - origin) || Math.sign(aim - origin))
    stretch.value = {
      x: along(sx.value, from.x, aim.x),
      y: along(sy.value, from.y, aim.y),
    }
    if (!frozen) select(box, left, top, w, h)
    // Let go, and it has caught up: the band is done.
    if (settling && !sx.isAnimating && !sy.isAnimating) {
      settling = false
      isDragging.value = false
    }
  }
  function select(box: HTMLElement, left: number, top: number, w: number, h: number) {
    const frame = ++frameId
    const right = left + w
    const bottom = top + h
    const r = box.getBoundingClientRect()
    const s = scaleOf(box, r)
    const ox = box.scrollLeft - box.clientLeft
    const oy = box.scrollTop - box.clientTop
    const bx = (v: number) => (v - r.left) / s + ox
    const by = (v: number) => (v - r.top) / s + oy
    // The band as a chain's content sees it: from where it began there to the corner, inside what shows.
    const measure = (chain: Chain) => {
      chain.frame = frame
      let dx = -chain.x0
      let dy = -chain.y0
      let kl = -Infinity
      let kt = -Infinity
      let kr = Infinity
      let kb = Infinity
      for (const el of chain.els) {
        dx += el.scrollLeft
        dy += el.scrollTop
        const c = el.getBoundingClientRect()
        kl = Math.max(kl, bx(c.left))
        kt = Math.max(kt, by(c.top))
        kr = Math.min(kr, bx(c.right))
        kb = Math.min(kb, by(c.bottom))
      }
      chain.dx = dx
      chain.dy = dy
      chain.hit = chain.els[0]!.isConnected && kl < right && kr > left && kt < bottom && kb > top
      if (!chain.hit) return
      const ax = anchor(from.x, kl, kr, dx)
      const ay = anchor(from.y, kt, kb, dy)
      const cx = clamp(sx.value, kl, kr) + dx
      const cy = clamp(sy.value, kt, kb) + dy
      chain.left = Math.min(ax, cx)
      chain.right = Math.max(ax, cx)
      chain.top = Math.min(ay, cy)
      chain.bottom = Math.max(ay, cy)
    }
    const under = (spot: Spot) => {
      const chain = spot.chain
      if (!chain) return spot.l < right && spot.r > left && spot.t < bottom && spot.b > top
      if (chain.frame !== frame) measure(chain)
      return (
        chain.hit &&
        spot.l < chain.right &&
        spot.r > chain.left &&
        spot.t < chain.bottom &&
        spot.b > chain.top
      )
    }
    const getKey = options.getKey
    const items = itemsOf(box)
    if (process.env.NODE_ENV !== 'production' && !getKey && !warned) {
      if (count >= 0 && items.length !== count) {
        warned = true
        // oxlint-disable-next-line no-console -- dev-only, stripped in production
        console.warn(
          '[vael-ui] useDragSelect: items were added or removed during a drag, so their positions no longer say which is which. Pass `getKey` to select them by id.',
        )
      }
      count = items.length
    }
    const probe: Spot = { l: 0, t: 0, r: 0, b: 0, chain: undefined, frame }
    const keys: K[] = []
    items.forEach((child, i) => {
      if (!isItem(child)) return
      const b = child.getBoundingClientRect()
      if (!b.width && !b.height) return
      const key = getKey ? getKey(child, i) : (i as K)
      const chain = chainOf(child, box)
      if (chain && chain.frame !== frame) measure(chain)
      probe.chain = chain
      probe.l = bx(b.left) + (chain ? chain.dx : 0)
      probe.t = by(b.top) + (chain ? chain.dy : 0)
      probe.r = probe.l + b.width / s
      probe.b = probe.t + b.height / s
      const spot = covered.get(key)
      if (!under(probe)) {
        if (spot) dirty = covered.delete(key)
        return
      }
      keys.push(key)
      if (spot) Object.assign(spot, probe)
      else {
        covered.set(key, { ...probe })
        dirty = true
      }
    })
    // One no longer drawn stays while the band still covers where it was; a position can't.
    for (const [key, spot] of covered) {
      if (spot.frame === frame) continue
      if (getKey && under(spot)) keys.push(key)
      else dirty = covered.delete(key)
    }
    if (!dirty) return
    dirty = false
    const next =
      mode === 'replace'
        ? keys
        : mode === 'add'
          ? [...base, ...keys.filter((k) => !baseSet.has(k))]
          : [
              ...base.filter((k) => !covered.has(k)),
              ...(mode === 'toggle' ? keys.filter((k) => !baseSet.has(k)) : []),
            ]
    if (typeof next[0] === 'number') (next as number[]).sort((a, b) => a - b)
    if (next.length !== selected.value.length || next.some((v, i) => v !== selected.value[i]))
      selected.value = next
  }

  // Near an edge of whatever scrolls, once the pointer has moved toward it, it scrolls and the band
  // grows with it. A press near an edge doesn't scroll by itself, as in a desktop file manager.
  function edgeScroll(axis: 'x' | 'y', dt: number): boolean {
    let scrolled = false
    const box = el()
    const scroller = box && findScrollParent(box, axis)
    const pos = axis === 'x' ? last.x : last.y
    const across = axis === 'x' ? last.y : last.x
    const start = axis === 'x' ? origin.x : origin.y
    const speed = (AUTO_SCROLL_MAX_SPEED * dt) / 16.7
    const side = axis === 'x' ? 'scrollLeft' : 'scrollTop'
    if (scroller) {
      const page = scroller === document.scrollingElement
      const r = page
        ? { left: 0, top: 0, width: innerWidth, height: innerHeight }
        : scroller.getBoundingClientRect()
      const lo = axis === 'x' ? r.left : r.top
      const push = edgePush(pos, lo, lo + (axis === 'x' ? r.width : r.height), start)
      if (push) {
        scroller[side] += push * speed
        scrolled = true
      }
    }
    // A box inside that scrolls by itself, with the pointer in line with it.
    for (const known of inner) {
      if (!known[axis] || !known.el.isConnected) continue
      const r = known.el.getBoundingClientRect()
      if (axis === 'x' ? across < r.top || across > r.bottom : across < r.left || across > r.right)
        continue
      const lo = axis === 'x' ? r.left : r.top
      const push = edgePush(pos, lo, lo + (axis === 'x' ? r.width : r.height), start)
      if (push) {
        known.el[side] += push * speed
        scrolled = true
      }
    }
    return scrolled
  }
  function tick(now: number) {
    if (!committed) return
    const dt = Math.min(48, now - (before || now))
    before = now
    const scrolled = [edgeScroll('x', dt), edgeScroll('y', dt)].includes(true)
    // A move this frame has placed the band already.
    if (scrolled || !current) update()
    current = false
    frame = requestAnimationFrame(tick)
  }

  function onPointerdown(event: PointerEvent) {
    const box = el()
    if (!box || toValue(options.disabled) || pointerId !== null) return
    if (event.button !== 0) return
    pressable = new WeakMap()
    const target = event.target as HTMLElement
    // A press on a scrollbar drags the scrollbar.
    if (
      event.offsetX < 0 ||
      event.offsetY < 0 ||
      (target.clientWidth && event.offsetX > target.clientWidth) ||
      (target.clientHeight && event.offsetY > target.clientHeight)
    )
      return
    // Another drag has it already.
    if (isOwnPress(event, box)) return
    // On an item, a drag is that item's own, unless it's only there to be picked.
    const match = toValue(options.items)
    let on: Element | null = target
    if (match) on = target.closest(match)
    else while (on && on.parentElement !== box) on = on.parentElement
    onItem = !!on && on !== box && box.contains(on) && isItem(on)
    if (onItem && !isPickable(on!, target, box)) return
    const control = target.closest(CONTROL)
    const checkbox = onItem ? checkboxOf(on!) : null
    if (
      control &&
      control !== box &&
      box.contains(control) &&
      !(onItem && control === on) &&
      control !== checkbox
    )
      return
    pointerId = event.pointerId
    committed = false
    chainByParent = new WeakMap()
    chainByClip = new WeakMap()
    inner = []
    covered = new Map()
    dirty = true
    count = -1
    rtl = getComputedStyle(box).direction === 'rtl'
    origin = { x: event.clientX, y: event.clientY }
    const touch = event.pointerType === 'touch'
    holding = touch && getComputedStyle(target).touchAction !== 'none'
    last = { ...origin }
    from = inBox(box, event.clientX, event.clientY)
    // The last band, still catching up, is done.
    if (settling) isDragging.value = false
    settling = false
    frozen = false
    sx.stop()
    sy.stop()
    sx.jump(from.x)
    sy.jump(from.y)
    base = selected.value
    baseSet = new Set(base)
    if (checkbox) mode = checkbox.checked ? 'remove' : 'add'
    else mode = event.shiftKey ? 'add' : event.ctrlKey || event.metaKey ? 'toggle' : 'replace'
    userSelect = box.style.userSelect
    box.style.userSelect = 'none'
    window.addEventListener('pointermove', onPointermove)
    window.addEventListener('pointerup', onPointerup)
    window.addEventListener('pointercancel', onPointerup)
    window.addEventListener('keydown', onKeydown, true)
    window.addEventListener('blur', stop)
    if (onItem) window.addEventListener('dragstart', holdDrag, true)
    if (touch) {
      // A swipe before the hold ends is a scroll. Once held, the band owns the touch.
      window.addEventListener('touchmove', holdTouch, { passive: false })
      window.addEventListener('contextmenu', holdMenu, true)
      box.style.setProperty('-webkit-touch-callout', 'none')
      if (holding) holdTimer = window.setTimeout(startBand, HOLD)
    }
  }
  // The band starts where the press was, so it never shows where the last one ended.
  function begin() {
    committed = true
    place()
    isDragging.value = true
    before = 0
    getSelection()?.removeAllRanges()
    frame = requestAnimationFrame(tick)
  }
  // Starts the band under a finger that has held still.
  function startBand() {
    if (pointerId === null || !holding) return
    holding = false
    begin()
    navigator.vibrate?.(8)
    update()
  }
  // Held: the page doesn't scroll under the band.
  function holdTouch(event: TouchEvent) {
    if (committed && event.cancelable) event.preventDefault()
  }

  // A long press opens the context menu on some phones: not while it is starting a band.
  function holdMenu(event: Event) {
    event.preventDefault()
  }

  // A picture or a link in the item would be dragged by the browser instead.
  function holdDrag(event: Event) {
    event.preventDefault()
  }

  function stop() {
    window.clearTimeout(holdTimer)
    holding = false
    window.removeEventListener('touchmove', holdTouch)
    window.removeEventListener('contextmenu', holdMenu, true)
    el()?.style.removeProperty('-webkit-touch-callout')
    window.removeEventListener('pointermove', onPointermove)
    window.removeEventListener('pointerup', onPointerup)
    window.removeEventListener('pointercancel', onPointerup)
    window.removeEventListener('keydown', onKeydown, true)
    window.removeEventListener('blur', stop)
    window.removeEventListener('dragstart', holdDrag, true)
    cancelAnimationFrame(frame)
    pointerId = null
    const box = el()
    if (box) box.style.userSelect = userSelect
    if (committed) {
      committed = false
      clickGuard.arm()
      // The band is done once its corner has caught up with where the pointer let go.
      settling = sx.isAnimating || sy.isAnimating
      if (!settling) isDragging.value = false
    }
  }

  function onPointermove(event: PointerEvent) {
    if (event.pointerId !== pointerId) return
    last = { x: event.clientX, y: event.clientY }
    if (holding) {
      // It moved before the hold ended: a scroll, not a band.
      if (Math.hypot(last.x - origin.x, last.y - origin.y) >= DRAG_THRESHOLD) stop()
      return
    }
    if (!committed) {
      if (Math.hypot(last.x - origin.x, last.y - origin.y) < DRAG_THRESHOLD) return
      // Something inside that drags took it first, such as a row being sorted.
      if (isPointerTaken(event, el())) return stop()
      begin()
    }
    update()
    current = true
  }

  function onPointerup(event: PointerEvent) {
    if (event.pointerId !== pointerId) return
    // A click on empty space, not a drag, selects nothing.
    if (!committed && !onItem && mode === 'replace' && event.type === 'pointerup')
      selected.value = []
    if (committed && event.type !== 'pointerup') {
      selected.value = base
      frozen = true
    }
    stop()
  }

  // Escape puts the selection back and ends the drag, without closing a dialog around it.
  function onKeydown(event: KeyboardEvent) {
    if (event.key !== 'Escape') return
    if (committed) {
      event.preventDefault()
      event.stopPropagation()
    }
    selected.value = base
    frozen = true
    stop()
  }

  const onClickCapture = (event: MouseEvent) => {
    if (!clickGuard.consume()) return
    event.preventDefault()
    event.stopPropagation()
  }

  watch(
    el,
    (box, _, onCleanup) => {
      if (!box) return
      box.addEventListener('pointerdown', onPointerdown)
      box.addEventListener('click', onClickCapture, true)
      onCleanup(() => {
        box.removeEventListener('pointerdown', onPointerdown)
        box.removeEventListener('click', onClickCapture, true)
      })
    },
    { immediate: true, flush: 'post' },
  )
  // Nothing to undo on the server, where there is no window.
  if (getCurrentScope() && typeof window !== 'undefined')
    onScopeDispose(() => {
      sx.destroy()
      sy.destroy()
      stop()
      clickGuard.disarm()
    })

  return { x, y, width, height, stretch, isDragging, selected, clear: () => (selected.value = []) }
}
