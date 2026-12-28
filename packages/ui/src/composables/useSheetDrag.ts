import { effectScope, shallowRef, toValue, watch } from 'vue'
import type { MaybeRefOrGetter, Ref } from 'vue'
import { useEventListener } from '@vueuse/core'
import { watchResize } from './watchResize'
import type { ElRef } from './dom'
import { prefersReducedMotion } from './dom'
import { createVelocityTracker, dampen, DRAG_THRESHOLD } from './gesture'
import { flingTiming } from '../motion/fling'

export interface SheetSnapPoint {
  id: string
  /**
   * Fraction of the viewport's height (`0.6` for 60%), or `'fit'`: as tall as the sheet's content,
   * following it as it grows or shrinks, up to 92% (past that the content scrolls).
   */
  height: number | 'fit'
}

/** How a sheet settles: ms or a CSS duration, and a CSS easing. */
export interface SheetTiming {
  duration: number | string
  easing: string
}

export interface UseSheetDragOptions {
  /** The element that's translated (drag, snap-settle, entrance/exit) — never resized. */
  panelEl: ElRef<HTMLElement | null>
  /** Pointer-down here always starts a drag. */
  handleEl: ElRef<HTMLElement | null>
  /** Pointer-down here only starts a drag once its own scroll is at the top, the drag is vertically dominant, and it moves downward — otherwise it's an ordinary scroll (or a horizontal gesture that belongs to something nested, like a swipe-to-reveal row). */
  contentEl?: ElRef<HTMLElement | null>
  /** Element the sheet fills instead of the viewport. */
  bounds?: MaybeRefOrGetter<HTMLElement | null | undefined>
  /** Ordered smallest to largest. */
  snapPoints: MaybeRefOrGetter<SheetSnapPoint[]>
  initialSnap?: MaybeRefOrGetter<string | undefined>
  /** Whether a drag past the smallest snap point can dismiss at all. Default true. */
  dismissible?: MaybeRefOrGetter<boolean>
  /**
   * Fires when a release decides to dismiss, with the panel where the drag left it. Request your
   * close flow here. `velocity` is the release speed in px/ms, positive toward closed.
   */
  onDismiss: (velocity: number) => void
  /**
   * While dragging: how open the sheet is, `1` at the lowest snap point or above, `0` closed. Once
   * it's let go without closing, `null` with the timing it settles on; unset means the drawer's.
   */
  onProgress?: (progress: number | null, timing?: { duration: number; easing: string }) => void
}

export interface UseSheetDragReturn {
  /** The snap point the sheet rests on. Set it to move the sheet there. */
  activeSnap: Ref<string | null>
  isDragging: Ref<boolean>
  /** Re-applies the initial snap position — call after the panel becomes visible again. */
  reset: () => void
  /**
   * Recedes the panel while a child sheet is stacked on top: it scales down slightly and shifts up,
   * on top of where it rests. A number is how many sheets are over it, part of one mid-drag.
   * `timing` is the child's own, `null` for at once.
   */
  setReceded: (receded: boolean | number, timing?: SheetTiming | null) => void
  /** Back to where it rests: a refused dismiss springs back from where it was let go. */
  settle: () => void
}

// Vaul physics: translateY on fixed height, not per-frame resize.
const DRAWER: SheetTiming = {
  duration: 'var(--ui-duration-drawer, 500ms)',
  easing: 'var(--ui-ease-drawer, cubic-bezier(0.32, 0.72, 0, 1))',
}
const transition = ({ duration, easing } = DRAWER) =>
  `transform ${typeof duration === 'number' ? `${duration}ms` : duration} ${easing}`
const FAST_VELOCITY = 2 // px/ms — a real flick, matches Vaul's jump-to-extreme threshold
const VELOCITY_THRESHOLD = 0.4 // px/ms — matches Vaul's "was this deliberate" gate
const SHORT_DRAG_FRACTION = 0.4 // of viewport height — Vaul's step-one-snap-point vs settle-to-nearest split
// Of the lowest snap point's height: a slow drag must go this far below it to close (Vaul's value).
const CLOSE_THRESHOLD = 0.25
const NESTED_DISPLACEMENT = 16 // px — Vaul's own recede distance for stacked sheets
// Only the end of a drag counts, so a slow drag that ends in a flick reads as a flick.
const VELOCITY_WINDOW = 80 // ms
// Shifted-log curve (Vaul); viewport-scale range.
const RUBBER_BAND_DAMPEN = 60
// A `fit` stop's ceiling, the default large stop's height: the page behind still shows above it.
const FIT_MAX = 0.92

function reducedMotion(): boolean {
  return prefersReducedMotion()
}

// visualViewport tracks a mobile browser's dynamic toolbar show/hide live; window.innerHeight is a one-time read that only updates on an actual 'resize' event, which mobile browsers don't reliably fire for toolbar changes.
function viewportHeight(): number {
  return window.visualViewport?.height ?? window.innerHeight
}
function viewportWidth(): number {
  return window.visualViewport?.width ?? window.innerWidth
}

export function useSheetDrag(
  active: Ref<boolean>,
  options: UseSheetDragOptions,
): UseSheetDragReturn {
  const activeSnap = shallowRef<string | null>(null)
  const isDragging = shallowRef(false)
  let lastAppliedOffset = 0
  // How many sheets are over it. Every move keeps it, a resize or its content growing too.
  let recededBy = 0

  // The area the sheet fills: its container when contained, else the viewport.
  function areaHeight(): number {
    return toValue(options.bounds)?.clientHeight ?? viewportHeight()
  }
  function areaWidth(): number {
    return toValue(options.bounds)?.clientWidth ?? viewportWidth()
  }

  function points(): SheetSnapPoint[] {
    return toValue(options.snapPoints)
  }

  // The content's own height: from the panel's top to the last row's bottom, plus what closes
  // the panel below it. The body grows to fill the panel, so its box can't say.
  function fitHeight(): number {
    const panel = options.panelEl.value
    const content = options.contentEl?.value
    if (!panel || !content) return Infinity
    const last = content.lastElementChild
    const contentTop = content.getBoundingClientRect().top
    const inner = last
      ? last.getBoundingClientRect().bottom +
        Number.parseFloat(getComputedStyle(last).marginBlockEnd) -
        contentTop +
        content.scrollTop
      : 0
    const below = (style: CSSStyleDeclaration) =>
      Number.parseFloat(style.paddingBlockEnd) + Number.parseFloat(style.borderBlockEndWidth)
    const panelRect = panel.getBoundingClientRect()
    // Measured mid-entrance the panel may be scaled: screen sizes back to layout sizes.
    const scale = panel.offsetHeight > 0 ? panelRect.height / panel.offsetHeight : 1
    return (
      (contentTop - panelRect.top + inner) / scale +
      below(getComputedStyle(content)) +
      below(getComputedStyle(panel))
    )
  }

  function offsetFor(point: SheetSnapPoint): number {
    const height = areaHeight()
    const visible =
      point.height === 'fit' ? Math.min(fitHeight(), height * FIT_MAX) : point.height * height
    return height - visible
  }

  function offsets(): number[] {
    return points().map(offsetFor)
  }

  function currentPoint(): SheetSnapPoint | undefined {
    return points().find((point) => point.id === activeSnap.value)
  }

  // Panel is always as tall as its area; translateY(0) = the area's top.
  function applyFixedHeight() {
    const panel = options.panelEl.value
    if (panel) panel.style.blockSize = `${areaHeight()}px`
  }

  // The scrolling body is capped at the height that shows (--sheet-visible-height), so a sheet
  // resting at a low snap point still scrolls to its last row. Changing the cap lays out the whole
  // sheet again, so a drag never touches it: it is raised once when the drag starts, to the highest
  // snap point, and lowered only after a settle, when the part it cuts is below the screen.
  let stopPendingCap: (() => void) | null = null

  function currentCap(panel: HTMLElement): number {
    const value = Number.parseFloat(panel.style.getPropertyValue('--sheet-visible-height'))
    return Number.isNaN(value) ? -1 : value
  }

  function setVisibleCap(visible: number) {
    stopPendingCap?.()
    stopPendingCap = null
    const panel = options.panelEl.value
    if (!panel || currentCap(panel) === visible) return
    panel.style.setProperty('--sheet-visible-height', `${visible}px`)
  }

  function setVisibleCapAfterSettle(panel: HTMLElement, visible: number) {
    stopPendingCap?.()
    const onEnd = (event: TransitionEvent) => {
      if (event.target === panel && event.propertyName === 'transform') setVisibleCap(visible)
    }
    // In case the transition never ends (interrupted, or the panel was hidden).
    const duration = getComputedStyle(panel).transitionDuration
    const ms = Number.parseFloat(duration) * (duration.endsWith('ms') ? 1 : 1000)
    const timer = setTimeout(() => setVisibleCap(visible), (Number.isNaN(ms) ? 500 : ms) + 50)
    panel.addEventListener('transitionend', onEnd)
    stopPendingCap = () => {
      panel.removeEventListener('transitionend', onEnd)
      clearTimeout(timer)
    }
  }

  // A drag reported progress: the settle after it says so.
  let scrubbing = false
  function progressAt(offset: number): number {
    const showing = areaHeight() - Math.max(...offsets())
    return showing > 0 ? Math.min(1, Math.max(0, (areaHeight() - offset) / showing)) : 1
  }
  // Closing carries on from where the drag left it.
  function dismiss(velocity: number) {
    scrubbing = false
    options.onDismiss(velocity)
  }

  /** `timing`: a release's own spring, starting at the finger's speed (`flingTiming`). */
  // Only the transform's transition is the drag's: a reopen mid-exit keeps the engine's fade going.
  function setTransformTransition(panel: HTMLElement, transform: string) {
    const others = panel.style.transition
      // Not at a comma in brackets, one pair inside another too: `var(--x, linear(0, 1))`.
      .split(/,(?![^(]*\)|[^()]*\([^()]*\)[^()]*\))/)
      .map((part) => part.trim())
      .filter((part) => part && part !== 'none' && !/^(transform|all)\b/.test(part))
    panel.style.transition = [...others, transform].join(', ')
  }
  function place(panel: HTMLElement) {
    const back = recededBy * NESTED_DISPLACEMENT
    const width = areaWidth()
    // From the top edge: from the centre the shrinking would swallow the shift up.
    if (back) panel.style.transformOrigin = '50% 0'
    panel.style.transform = back
      ? `translateY(${lastAppliedOffset - back}px) scale(${(width - back) / width})`
      : `translateY(${lastAppliedOffset}px)`
  }
  function moveTo(
    offset: number,
    animate: boolean,
    dragging = false,
    timing?: { duration: number; easing: string },
  ) {
    const panel = options.panelEl.value
    if (!panel) return
    const animated = animate && !reducedMotion()
    setTransformTransition(panel, animated ? transition(timing) : 'transform 0s')
    lastAppliedOffset = offset
    place(panel)
    if (dragging) {
      scrubbing = !!options.onProgress
      options.onProgress?.(progressAt(offset))
      return
    }
    if (scrubbing) {
      scrubbing = false
      options.onProgress?.(null, animated ? timing : { duration: 0, easing: 'linear' })
    }
    const visible = Math.max(0, areaHeight() - offset)
    // More showing: raise the cap now so nothing comes in blank. Less: wait for the panel to stop.
    if (!animated || visible >= currentCap(panel)) setVisibleCap(visible)
    else setVisibleCapAfterSettle(panel, visible)
  }

  // Writing `activeSnap` from outside settles the sheet there; the sheet's own writes don't.
  let ownWrite = false
  function setSnap(id: string) {
    ownWrite = true
    activeSnap.value = id
    ownWrite = false
  }

  /** `velocity` (px/ms, positive down): the release speed it carries on from. */
  function settleTo(point: SheetSnapPoint, velocity = 0) {
    setSnap(point.id)
    const offset = offsetFor(point)
    const timing = velocity ? flingTiming(offset - lastAppliedOffset, velocity) : undefined
    moveTo(offset, true, false, timing)
  }

  // Opening: rest at the first snap point at once. The rise from below is the motion engine's
  // (on `translate`), so the drag's `transform` never animates in or out.
  function reset() {
    area = areaSize()
    const list = points()
    if (list.length === 0) return
    const initial = list.find((point) => point.id === toValue(options.initialSnap)) ?? list[0]
    applyFixedHeight()
    setSnap(initial.id)
    moveTo(offsetFor(initial), false)
  }
  // Closing leaves the panel where it is: the engine slides it out from there.
  watch(active, (value) => value && reset())

  let dragSource: 'handle' | 'content' | null = null
  let dragStartX = 0
  let dragStartY = 0
  let dragStartOffset = 0
  let dragStartTime = 0
  let dragStartScrollTop = 0
  // Release speed over the end of the drag only, so a slow drag that ends in a flick reads as one.
  const tracker = createVelocityTracker(VELOCITY_WINDOW)
  const addSample = (clientY: number) => tracker.add(clientY)
  const releaseVelocity = () => tracker.velocity()

  // `from`: where the finger went down, so a drag past the threshold doesn't trail it.
  function beginDrag(clientY: number, from = clientY) {
    const point = currentPoint()
    if (!point) return
    dragStartY = from
    dragStartOffset = lastAppliedOffset
    dragStartTime = performance.now()
    tracker.reset(clientY, dragStartTime)
    isDragging.value = true
    moveTo(dragStartOffset, false, true)
    // Room for the highest snap point up front, so no drag frame resizes the body.
    const panel = options.panelEl.value
    if (panel) {
      const top = Math.max(0, areaHeight() - Math.min(...offsets()))
      setVisibleCap(Math.max(top, currentCap(panel)))
    }
  }

  function onHandlePointerDown(event: PointerEvent) {
    dragSource = 'handle'
    beginDrag(event.clientY)
    try {
      ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
    } catch {
      // Capture can fail for synthetic/non-standard pointer ids; not fatal.
    }
    event.preventDefault()
  }

  // How far the content under the pointer is scrolled: the body, or any scroller inside it (a
  // ScrollArea, a list) from the touched element up. Only at 0 can a pull down drag the sheet.
  function scrolledAbove(target: EventTarget | null): number {
    const content = options.contentEl?.value
    if (!content) return 0
    let el: Element | null =
      target instanceof Element && content.contains(target) ? target : content
    for (; el; el = el.parentElement) {
      if (el.scrollTop > 0) return el.scrollTop
      if (el === content) break
    }
    return 0
  }

  function onContentPointerDown(event: PointerEvent) {
    dragSource = 'content'
    dragStartX = event.clientX
    dragStartY = event.clientY
    dragStartScrollTop = scrolledAbove(event.target)
  }

  // Touch: the content is a native scroller, so a drag that belongs to the sheet would also scroll
  // or bounce the content under the finger, and the browser would cancel the pointer once it took
  // the gesture. Who owns it is settled on the first move, the last point a scroll can be cancelled:
  // down from the top is the sheet's, for the whole touch; anything else is the content's.
  let touchStartX = 0
  let touchStartY = 0
  // A number, not the touched element: a row removed mid-gesture isn't held on to.
  let touchStartScrolled = 0
  let touchOwner: 'sheet' | 'content' | null = null
  let nestedClaimed = false

  function onContentTouchStart(event: TouchEvent) {
    const touch = event.touches[0]
    if (!touch || event.touches.length > 1) return
    touchStartX = touch.clientX
    touchStartY = touch.clientY
    touchStartScrolled = scrolledAbove(event.target)
    touchOwner = null
    nestedClaimed = false
  }

  function onContentTouchMove(event: TouchEvent) {
    const touch = event.touches[0]
    if (!touch || event.touches.length > 1) return
    if (touchOwner === null) {
      const dx = touch.clientX - touchStartX
      const dy = touch.clientY - touchStartY
      if (dx === 0 && dy === 0) return
      const atTop = touchStartScrolled <= 0
      touchOwner = atTop && dy > 0 && Math.abs(dy) > Math.abs(dx) ? 'sheet' : 'content'
    }
    // A nested horizontal gesture claimed it after all (see onPointerMove): hand it back.
    if (touchOwner === 'sheet' && nestedClaimed) touchOwner = 'content'
    if (touchOwner === 'sheet' && event.cancelable) event.preventDefault()
  }

  function onPointerMove(event: PointerEvent) {
    if (!dragSource) return
    if (dragSource === 'content') {
      const dx = event.clientX - dragStartX
      const dy = event.clientY - dragStartY
      if (Math.abs(dx) < DRAG_THRESHOLD && Math.abs(dy) < DRAG_THRESHOLD) return
      // Horizontally-dominant → belongs to something nested (a swipe-to-reveal row), not a dismiss.
      if (Math.abs(dx) >= Math.abs(dy)) {
        dragSource = null
        nestedClaimed = true
        return
      }
      const draggingDown = dy > 0
      const atTop = dragStartScrollTop === 0
      if (!(atTop && draggingDown)) return
      dragSource = 'handle'
      beginDrag(event.clientY, dragStartY)
      // Now the sheet's drag: a release over the backdrop must still reach the panel.
      try {
        ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
      } catch {
        // Capture can fail for synthetic/non-standard pointer ids; not fatal.
      }
      return
    }
    const list = offsets()
    if (list.length === 0) return
    addSample(event.clientY)
    const delta = event.clientY - dragStartY // positive = pointer down
    const rawOffset = dragStartOffset + delta
    // Top boundary gets resistance; bottom is unclamped (dismiss gesture).
    // Floor at 0 (panel's physical limit with fixed height).
    const topBoundary = Math.min(...list)
    const nextOffset =
      rawOffset < topBoundary
        ? Math.max(0, topBoundary - dampen(topBoundary - rawOffset, RUBBER_BAND_DAMPEN))
        : rawOffset
    moveTo(nextOffset, false, true)
  }

  function onPointerUp(event: PointerEvent) {
    const wasDragging = isDragging.value
    const source = dragSource
    dragSource = null
    isDragging.value = false
    if (!wasDragging || source !== 'handle') return
    addSample(event.clientY)

    const list = points()
    const offsetList = offsets()
    const currentOffset = dragStartOffset + (event.clientY - dragStartY)
    const draggedDistance = dragStartY - event.clientY // positive = dragged up (toward open)
    const hasDraggedUp = draggedDistance > 0
    const dismissible = toValue(options.dismissible) ?? true
    const currentIndex = list.findIndex((point) => point.id === activeSnap.value)

    // Speed and direction come from the end of the gesture, so a slow drag that ends in a flick
    // reads as a flick, and a quick one that stops and holds before release doesn't.
    const endVelocity = releaseVelocity() // px/ms, positive = down
    const speed = Math.abs(endVelocity)
    const movingDown = endVelocity !== 0 ? endVelocity > 0 : !hasDraggedUp
    const last = list.length - 1
    // Closing takes a sheet let go below where it rests at its lowest. A raised sheet pulled back
    // down, however fast, only goes back to rest.
    const maxOffset = Math.max(...offsetList)
    const closeOrRest = () => {
      if (dismissible && currentOffset > maxOffset) dismiss(releaseVelocity())
      else settleTo(list[0], endVelocity)
    }

    if (speed > FAST_VELOCITY) {
      if (movingDown) closeOrRest()
      else settleTo(list[last], endVelocity)
      return
    }

    if (
      speed > VELOCITY_THRESHOLD &&
      Math.abs(draggedDistance) < areaHeight() * SHORT_DRAG_FRACTION
    ) {
      if (!movingDown) settleTo(list[Math.min(currentIndex + 1, last)], endVelocity)
      else if (currentIndex <= 0) closeOrRest()
      else settleTo(list[currentIndex - 1], endVelocity)
      return
    }

    // A slow release closes only well below the lowest snap point. Comparing with the highest one
    // closed the sheet on any slow drag that ended a little lower than it started.
    const lowestShowing = areaHeight() - maxOffset
    if (movingDown && dismissible && currentOffset > maxOffset + lowestShowing * CLOSE_THRESHOLD) {
      dismiss(releaseVelocity())
      return
    }

    let closestIndex = 0
    let closestDistance = Infinity
    for (const [i, offset] of offsetList.entries()) {
      const distance = Math.abs(offset - currentOffset)
      if (distance < closestDistance) {
        closestDistance = distance
        closestIndex = i
      }
    }
    settleTo(list[closestIndex], endVelocity)
  }

  function onPointerCancel() {
    const wasDragging = isDragging.value
    dragSource = null
    isDragging.value = false
    if (!wasDragging) return
    const point = currentPoint()
    if (point) settleTo(point)
  }

  function setReceded(receded: boolean | number, timing?: SheetTiming | null) {
    recededBy = Number(receded)
    const panel = options.panelEl.value
    if (!panel || !currentPoint()) return
    const animated = timing !== null && !reducedMotion()
    setTransformTransition(panel, animated ? transition(timing) : 'transform 0s')
    place(panel)
  }

  // The area changed size: a phone's toolbars hid or showed, the keyboard opened or closed, or the
  // container resized. Refit the panel and stay on the same snap point at once: the browser already
  // animates its keyboard and toolbars, and a glide after it replays the sheet's own slide. Mid-drag
  // the finger owns the position; the release settles it.
  // The area's size as the sheet opened: an observer's first report, the same size, isn't a resize
  // and mustn't cut the opening slide short.
  let area = ''
  const areaSize = () => `${areaWidth()}x${areaHeight()}`
  function onAreaResize() {
    if (!active.value || areaSize() === area) return
    area = areaSize()
    applyFixedHeight()
    if (isDragging.value) return
    const point = currentPoint()
    if (point) moveTo(offsetFor(point), false)
  }
  // The content grew or shrank (a section came or went): a sheet resting on a `fit` stop follows.
  function onContentResize() {
    if (!active.value || isDragging.value) return
    const point = currentPoint()
    if (point?.height === 'fit') moveTo(offsetFor(point), true)
  }
  // Its listeners and watchers start with the first panel: a sheet never opened sets up none.
  const live = effectScope()
  let started = false
  function start() {
    started = true
    live.run(() => {
      watch(
        activeSnap,
        (id) => {
          if (ownWrite || isDragging.value) return
          const point = points().find((candidate) => candidate.id === id)
          if (point) moveTo(offsetFor(point), !reducedMotion())
        },
        { flush: 'sync' },
      )
      useEventListener(options.handleEl, 'pointerdown', onHandlePointerDown)
      useEventListener(options.contentEl, 'pointerdown', onContentPointerDown)
      useEventListener(options.contentEl, 'touchstart', onContentTouchStart, { passive: true })
      // Not passive: it has to be able to cancel the browser's own scroll.
      useEventListener(options.contentEl, 'touchmove', onContentTouchMove, { passive: false })
      useEventListener(options.panelEl, 'pointermove', onPointerMove)
      useEventListener(options.panelEl, 'pointerup', onPointerUp)
      useEventListener(options.panelEl, 'pointercancel', onPointerCancel)
      // Capture lost mid-drag (the panel left, or the browser took it): settle as a cancel.
      // Only the panel's own capture: a touch's implicit capture on the content bubbles here too.
      useEventListener(options.panelEl, 'lostpointercapture', (event: PointerEvent) => {
        if (event.target === event.currentTarget) onPointerCancel()
      })
      // Only while open: a closed sheet costs nothing.
      useEventListener(
        () =>
          typeof window === 'undefined' || !active.value
            ? undefined
            : (window.visualViewport ?? window),
        'resize',
        onAreaResize,
      )
      watchResize(
        () => (active.value ? (toValue(options.bounds) ?? undefined) : undefined),
        onAreaResize,
      )
      // Only with a `fit` stop, and only while open: each of the content's children as it resizes,
      // and children that come or go.
      watch(
        () =>
          active.value && points().some((point) => point.height === 'fit')
            ? options.contentEl?.value
            : undefined,
        (content, _, onCleanup) => {
          if (!content) return
          const sizes = new ResizeObserver(onContentResize)
          const observeChildren = () => {
            sizes.disconnect()
            for (const child of content.children) sizes.observe(child)
          }
          const children = new MutationObserver(() => {
            observeChildren()
            onContentResize()
          })
          observeChildren()
          children.observe(content, { childList: true })
          onCleanup(() => {
            sizes.disconnect()
            children.disconnect()
          })
        },
        { immediate: true },
      )
    })
  }
  // A panel that mounts as it opens (or is there at mount) rests at its snap point before it shows.
  watch(
    options.panelEl,
    (panel) => {
      if (!panel) return
      if (!started) start()
      if (toValue(active)) reset()
    },
    { flush: 'sync', immediate: true },
  )

  /** Back to where it rests (a refused dismiss springs back from where it was let go). */
  function settle() {
    const point = currentPoint()
    if (point) settleTo(point)
  }

  return { activeSnap, isDragging, reset, setReceded, settle }
}
