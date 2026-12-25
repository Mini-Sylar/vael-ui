import { smooth } from '../motion/smooth'
import { computed, isRef, nextTick, onScopeDispose, shallowRef, toValue, watch } from 'vue'
import type { MaybeRefOrGetter, Ref } from 'vue'
import { motionOffAt } from '../motion/styleHolder'
import { springEasing } from '../motion/springEasing'
import { inlineKey, isRtl, prefersReducedMotion } from './dom'
import { dampen, gestureSprings } from './gesture'
import { takePointer } from './pointerOwner'

export type ResizeDirection = 'horizontal' | 'vertical'

/** Which edge of the panel the handle sits on, and therefore which way a drag GROWS it: `'end'` (the default — a handle on the far/trailing edge, e.g. a left-docked sidebar's right border) grows the panel as the pointer moves toward larger clientX/clientY; `'start'` (a handle on the near/leading edge, e.g. a right-docked panel's left border) flips that. */
export type ResizeEdge = 'start' | 'end'

export interface UseResizableOptions {
  min?: MaybeRefOrGetter<number>
  max?: MaybeRefOrGetter<number>
  direction?: MaybeRefOrGetter<ResizeDirection>
  edge?: MaybeRefOrGetter<ResizeEdge>
  disabled?: MaybeRefOrGetter<boolean>
  /**
   * Snaps to a multiple of `step` on release (the drag itself stays smooth), and an arrow key
   * moves one step. Unset, a drag doesn't snap and an arrow key moves 16 px. The model takes the
   * snapped value at once and the panel eases onto it.
   */
  step?: MaybeRefOrGetter<number | undefined>
  /**
   * Where it starts, for a span such as a timeline bar: a second model beside the size. A handle
   * for the `'start'` edge then moves the start and the size together, so the far end stays put,
   * and `onMovePointerdown` / `onMoveKeydown` move the start alone. One instance covers both
   * ends: each handle names its edge, `onHandlePointerdown(event, 'start')`. A handle pulled past `min`
   * flips the span over its other end, so one press can pull a span out either way.
   */
  offset?: Ref<number> | (() => Ref<number> | undefined)
  /**
   * With `offset`: a handle pulled past `min` flips the span over its other end, so one press can
   * pull a span out either way (a timeline bar). `false` stops it at `min` instead, for a panel.
   * @default true
   */
  flip?: MaybeRefOrGetter<boolean>
  /**
   * Resizes from the middle: the edge you pull follows the pointer and the opposite edge moves the
   * same distance the other way, so the centre stays put. With `offset`, the start moves to keep
   * it there. @default false
   */
  centered?: MaybeRefOrGetter<boolean>
  /** With `offset`: the span stays within `[start, end]`. */
  bounds?: MaybeRefOrGetter<[number, number] | undefined>
  /** A scrolling container: near its edges it scrolls under the pointer during a drag, and the
   * drag follows. Its `scroll-padding` marks what covers it, such as a sticky column. */
  scrollEl?: MaybeRefOrGetter<HTMLElement | null | undefined>
  /** The handle's `aria-valuetext`, from the size in px: `(px) => \`${px / dayWidth} days\``. */
  valueText?: (size: number) => string
  /** Fires once per settled interaction (pointer release, or a keyboard step/jump) — mirrors useSlider's onCommit: the "committed" moment, distinct from the live model updates that fire on every drag frame. */
  onCommit?: () => void
}

export interface UseResizableReturn {
  /** True for the entire span of a pointer drag — from pointerdown to release. A move counts
   * from when it first moves, so a still press stays a click. */
  isDragging: Ref<boolean>
  /**
   * Press on a handle. With `offset`, a span has two handles: name the one you pressed,
   * `onHandlePointerdown(event, 'start')`. Left out, it's the `edge` option.
   */
  onHandlePointerdown: (event: PointerEvent, edge?: ResizeEdge) => void
  /** The arrow keys, Home and End on a handle; name its edge as `onHandlePointerdown` does. */
  onHandleKeydown: (event: KeyboardEvent, edge?: ResizeEdge) => void
  /** With `offset`: press on the whole span to move it. */
  onMovePointerdown: (event: PointerEvent) => void
  /** With `offset`: the arrow keys move the whole span a step. */
  onMoveKeydown: (event: KeyboardEvent) => void
  /** A handle's separator role and values, from `min`, `max` and the size: `v-bind="handleAttrs()"`. Add your own `aria-label`. */
  handleAttrs: (edge?: ResizeEdge) => ResizableHandleAttrs
}

export interface ResizableHandleAttrs {
  role: 'separator'
  'aria-orientation': 'horizontal' | 'vertical'
  'aria-valuenow': number
  'aria-valuemin': number
  'aria-valuemax': number | undefined
  'aria-valuetext': string | undefined
  'aria-disabled': true | undefined
  tabindex: 0 | -1
}

/** The options for one axis of a pair: everything in `UseResizableOptions` except `direction`, `edge` and `onCommit`. */
export type UseResizableAxisOptions = Omit<UseResizableOptions, 'direction' | 'edge' | 'onCommit'>

/** One size per axis, in px. `horizontal` follows `clientX` and `vertical` follows `clientY`, as `direction` does. */
export interface UseResizableModels {
  horizontal: Ref<number>
  vertical: Ref<number>
}

export interface UseResizableBothOptions {
  /** Options for the horizontal size, such as `min`, `max`, `step`, `offset` and `bounds`. */
  horizontal?: UseResizableAxisOptions
  /** Options for the vertical size, the same as `horizontal`. */
  vertical?: UseResizableAxisOptions
  /** Ignores pointer and key input on both axes while `true`. An axis's own `disabled` wins. */
  disabled?: MaybeRefOrGetter<boolean>
  /** Snaps both axes to a multiple of `step` on release. An axis's own `step` wins. */
  step?: MaybeRefOrGetter<number | undefined>
  /** Fires once per settled interaction, even when a corner moves both axes. */
  onCommit?: () => void
}

/** Where a handle sits on screen. A side pulls one axis and a corner pulls both. */
export type ResizeHandle = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'

export interface UseResizableBothReturn {
  /** True while either axis is being dragged. */
  isDragging: Ref<boolean>
  /** Press on a handle and name where it sits. A side pulls one axis, a corner both. */
  onHandlePointerdown: (event: PointerEvent, handle: ResizeHandle) => void
  /** The arrow keys, Home and End on a handle. On a corner each arrow resizes along its own axis. */
  onHandleKeydown: (event: KeyboardEvent, handle: ResizeHandle) => void
  /** With an `offset` on either axis: press on the whole span to move it. */
  onMovePointerdown: (event: PointerEvent) => void
  /** With an `offset` on either axis: the arrow keys move the whole span a step. */
  onMoveKeydown: (event: KeyboardEvent) => void
}

const KEYBOARD_STEP = 16 // px per arrow press — one nominal rem at the default root font-size
// Gentler than pull-to-refresh (wider range spans wider min/max)
const RUBBER_BAND_DAMPEN = 60
// Travel before a press on the whole span becomes a move.
const MOVE_THRESHOLD = 4
// How near the scroll container's edge it starts to scroll, and its top speed per frame.
const EDGE_ZONE = 56
const EDGE_SPEED = 18

// How many ancestors of a handle it searches for the panel it resizes.
const PANEL_DEPTH = 4

/**
 * One size along one axis, or a pair of them for a handle that drags both (a window's corner).
 * Pass a ref for the one, `{ horizontal, vertical }` for the other.
 */
export function useResizable(
  models: UseResizableModels,
  options?: UseResizableBothOptions,
): UseResizableBothReturn
// Last, so `Parameters<typeof useResizable>` stays the one-size form.
export function useResizable(model: Ref<number>, options?: UseResizableOptions): UseResizableReturn
export function useResizable(
  model: Ref<number> | UseResizableModels,
  options: UseResizableOptions | UseResizableBothOptions = {},
): UseResizableReturn | UseResizableBothReturn {
  return isRef(model)
    ? useAxis(model, options as UseResizableOptions)
    : useBoth(model, options as UseResizableBothOptions)
}

// Two axes are two engines, one per size, pressed by the same pointer.
function useBoth(
  models: UseResizableModels,
  options: UseResizableBothOptions,
): UseResizableBothReturn {
  // A corner settles both axes in one release: one commit.
  let committing = false
  const isDragging = computed(() => horizontal.isDragging.value || vertical.isDragging.value)
  const commit = () => {
    // The other axis hears the same release after this one, and commits for both.
    if (committing || !options.onCommit || isDragging.value) return
    committing = true
    queueMicrotask(() => {
      committing = false
      options.onCommit?.()
    })
  }
  const shared = { disabled: options.disabled, step: options.step, onCommit: commit }
  const horizontal = useAxis(models.horizontal, {
    ...shared,
    ...options.horizontal,
    direction: 'horizontal',
  })
  const vertical = useAxis(models.vertical, {
    ...shared,
    ...options.vertical,
    direction: 'vertical',
  })
  // The screen's east is the trailing edge left to right and the leading edge right to left.
  const edgesOf = (handle: ResizeHandle, el: Element | null) => {
    const rtl = isRtl(el)
    const side = (west: boolean): ResizeEdge => (west === rtl ? 'end' : 'start')
    return {
      horizontal: handle.includes('e')
        ? side(false)
        : handle.includes('w')
          ? side(true)
          : undefined,
      vertical: handle.includes('s') ? 'end' : handle.includes('n') ? 'start' : undefined,
    } as { horizontal?: ResizeEdge; vertical?: ResizeEdge }
  }
  return {
    isDragging,
    onHandlePointerdown: (event, handle) => {
      const edge = edgesOf(handle, event.currentTarget as Element | null)
      if (edge.horizontal) horizontal.onHandlePointerdown(event, edge.horizontal)
      if (edge.vertical) vertical.onHandlePointerdown(event, edge.vertical)
    },
    onHandleKeydown: (event, handle) => {
      const edge = edgesOf(handle, event.currentTarget as Element | null)
      if (edge.horizontal) horizontal.onHandleKeydown(event, edge.horizontal)
      if (edge.vertical && !event.defaultPrevented) vertical.onHandleKeydown(event, edge.vertical)
    },
    onMovePointerdown: (event) => {
      horizontal.onMovePointerdown(event)
      vertical.onMovePointerdown(event)
    },
    onMoveKeydown: (event) => {
      horizontal.onMoveKeydown(event)
      if (!event.defaultPrevented) vertical.onMoveKeydown(event)
    },
  }
}

function useAxis(model: Ref<number>, options: UseResizableOptions = {}): UseResizableReturn {
  const isDragging = shallowRef(false)
  // A getter lets a component turn the span on and off as its props change.
  const spanStart = () => (typeof options.offset === 'function' ? options.offset() : options.offset)

  const min = () => toValue(options.min) ?? 0
  const max = () => toValue(options.max) ?? Infinity
  const direction = () => toValue(options.direction) ?? 'horizontal'
  const edge = () => toValue(options.edge) ?? 'end'
  // The edge a handle names when pressed or keyed, else the option. Anything else is ignored.
  const edgeOf = (named?: unknown): ResizeEdge =>
    named === 'start' || named === 'end' ? named : edge()
  const isDisabled = () => toValue(options.disabled) ?? false
  const centered = () => toValue(options.centered) ?? false
  const step = () => toValue(options.step) || undefined
  const bounds = () => (spanStart() ? toValue(options.bounds) : undefined) ?? [-Infinity, Infinity]
  const horizontal = () => direction() === 'horizontal'

  // The most the size may be from where it starts: `max`, and the span's end bound.
  const sizeMax = (start: number) => Math.min(max(), bounds()[1] - start)

  function clamp(value: number, start = spanStart()?.value ?? 0): number {
    return Math.min(sizeMax(start), Math.max(min(), value))
  }
  function rubberBand(value: number, hi: number): number {
    const lo = min()
    if (value > hi) return hi + dampen(value - hi, RUBBER_BAND_DAMPEN)
    if (value < lo) return lo - dampen(lo - value, RUBBER_BAND_DAMPEN)
    return value
  }
  const snap = (value: number) => {
    const size = step()
    return size ? Math.round(value / size) * size : value
  }

  type Mode = 'resize' | 'move'
  let mode: Mode = 'resize'
  // The edge of the handle being dragged.
  let grip: ResizeEdge = 'end'
  let pointerId: number | null = null
  let target: HTMLElement | null = null
  // Right to left, the trailing edge is on the left: a drag that grows it moves the other way.
  let mirrored = false
  let moved = false
  let startCoord = 0
  let lastCoord = 0
  let startSize = 0
  let startOffset = 0
  let startScroll = 0
  let scroller: HTMLElement | null = null
  let coverStart = 0
  let coverEnd = 0
  let liveSize = 0
  let liveOffset = 0
  // With `offset`, the end of the span that stays put while a handle pulls the other one.
  let anchor = 0
  let anchorAtEnd = false
  let frame = 0
  let disarmTimer = 0

  const coordOf = (event: { clientX: number; clientY: number }) =>
    horizontal() ? event.clientX : event.clientY
  const scrollOf = (el: HTMLElement | null) =>
    !el ? 0 : horizontal() ? el.scrollLeft : el.scrollTop

  function begin(event: PointerEvent, as: Mode, named?: ResizeEdge) {
    if (isDisabled() || event.button > 0) return
    // Caught mid-glide: the pointer takes it from where the model is.
    stopGlide()
    mode = as
    grip = edgeOf(named)
    pointerId = event.pointerId
    target = event.currentTarget as HTMLElement
    takePointer(event, target)
    startCoord = lastCoord = coordOf(event)
    mirrored = horizontal() && isRtl(target)
    startSize = liveSize = model.value
    startOffset = liveOffset = spanStart()?.value ?? 0
    scroller = toValue(options.scrollEl) ?? null
    startScroll = scrollOf(scroller)
    if (scroller) {
      const style = getComputedStyle(scroller)
      const pad = (value: string) => Number.parseFloat(value) || 0
      coverStart = pad(horizontal() ? style.scrollPaddingLeft : style.scrollPaddingTop)
      coverEnd = pad(horizontal() ? style.scrollPaddingRight : style.scrollPaddingBottom)
    }
    // A resize starts at once; a move waits for the pointer to travel, so a still press stays a click.
    moved = as === 'resize'
    // No text selection or native link drag; a still press still clicks.
    event.preventDefault()
    if (moved) target.setPointerCapture?.(event.pointerId)
    listen(true)
    isDragging.value = moved
  }

  /** Where the drag puts things now, from the pointer and how far the container has scrolled. */
  function apply() {
    const offset = spanStart()
    const travel = lastCoord - startCoord + (scrollOf(scroller) - startScroll)
    const delta = travel * (mirrored ? -1 : 1)
    const [lo, hi] = bounds()
    if (mode === 'move') {
      liveOffset = Math.min(Math.max(startOffset + delta, lo), hi - startSize)
      if (offset) offset.value = liveOffset
      return
    }
    if (centered()) {
      // The pulled edge follows the pointer and the other mirrors it: twice the size change.
      const grow = grip === 'end' ? delta : -delta
      const room = offset ? Math.min(startOffset - lo, hi - startOffset - startSize) : Infinity
      liveSize = rubberBand(startSize + 2 * grow, Math.min(max(), startSize + 2 * room))
      if (offset) {
        liveOffset = startOffset - (liveSize - startSize) / 2
        offset.value = liveOffset
      }
    } else if (offset) {
      // The far end stays put. Pulled past `min`, the span flips over it, so a span can be
      // pulled out either way from one press.
      const fromStart = grip === 'start'
      const reach = startSize + (fromStart ? -delta : delta)
      const m = min()
      const flipped = reach < m && (toValue(options.flip) ?? true)
      anchorAtEnd = fromStart !== flipped
      const far = fromStart ? startOffset + startSize : startOffset
      anchor = flipped ? far + (fromStart ? -m : m) : far
      const room = anchorAtEnd ? anchor - lo : hi - anchor
      liveSize = rubberBand(flipped ? 2 * m - reach : reach, Math.min(max(), room))
      liveOffset = anchorAtEnd ? anchor - liveSize : anchor
      offset.value = liveOffset
    } else {
      const signed = grip === 'end' ? delta : -delta
      liveSize = rubberBand(startSize + signed, sizeMax(startOffset))
    }
    model.value = liveSize
  }

  // Scroll speed this frame: faster the closer the pointer is to the container's edge.
  function edgeSpeed(): number {
    if (!scroller || !moved) return 0
    const box = scroller.getBoundingClientRect()
    const near = (horizontal() ? box.left : box.top) + coverStart
    const far = (horizontal() ? box.right : box.bottom) - coverEnd
    if (lastCoord < near + EDGE_ZONE)
      return -EDGE_SPEED * Math.min(1, (near + EDGE_ZONE - lastCoord) / EDGE_ZONE)
    if (lastCoord > far - EDGE_ZONE)
      return EDGE_SPEED * Math.min(1, (lastCoord - (far - EDGE_ZONE)) / EDGE_ZONE)
    return 0
  }

  // One write a frame, however many pointer events arrive; it keeps ticking only while the
  // container is scrolling under the pointer.
  let lastTick = 0
  function tick(now: number) {
    frame = 0
    if (pointerId === null) return
    // EDGE_SPEED is per 60 Hz frame: scaled by the time since the last, so 120 Hz isn't faster.
    const frames = lastTick ? Math.min(3, Math.max(0, (now - lastTick) * 0.06)) : 1
    const speed = edgeSpeed() * frames
    lastTick = speed ? now : 0
    if (speed && scroller) {
      if (horizontal()) scroller.scrollLeft += speed
      else scroller.scrollTop += speed
    }
    apply()
    if (speed) frame = requestAnimationFrame(tick)
  }

  function onPointerMove(event: PointerEvent) {
    if (event.pointerId !== pointerId) return
    lastCoord = coordOf(event)
    if (!moved) {
      if (Math.abs(lastCoord - startCoord) < MOVE_THRESHOLD) return
      moved = true
      isDragging.value = true
      target?.setPointerCapture?.(event.pointerId)
    }
    frame ||= requestAnimationFrame(tick)
  }

  function stop() {
    if (frame) cancelAnimationFrame(frame)
    frame = 0
    lastTick = 0
    pointerId = null
    target = null
    scroller = null
    listen(false)
    isDragging.value = false
  }

  function endDrag(event: PointerEvent) {
    if (event.pointerId !== pointerId) return
    if (!moved) {
      stop()
      return
    }
    lastCoord = coordOf(event)
    apply()
    const el = target
    stop()
    swallowClick(true)
    glide(el, mode === 'move', settle)
    options.onCommit?.()
  }

  // Release overshoot back within bounds, and onto the step.
  function settle() {
    const offset = spanStart()
    const [lo, hi] = bounds()
    if (mode === 'move') {
      if (offset) offset.value = Math.min(Math.max(snap(liveOffset), lo), hi - model.value)
      return
    }
    if (centered()) {
      const room = offset ? Math.min(startOffset - lo, hi - startOffset - startSize) : Infinity
      const size = Math.min(Math.max(snap(liveSize), min()), max(), startSize + 2 * room)
      if (offset) offset.value = startOffset - (size - startSize) / 2
      model.value = size
      return
    }
    if (offset) {
      const room = anchorAtEnd ? anchor - lo : hi - anchor
      const size = Math.min(Math.max(snap(liveSize), min()), max(), room)
      offset.value = anchorAtEnd ? anchor - size : anchor
      model.value = size
      return
    }
    model.value = clamp(snap(liveSize), startOffset)
  }

  /** Puts everything back where the drag found it. */
  function cancel() {
    if (pointerId === null) return
    const wasMoved = moved
    const el = target
    stop()
    if (!wasMoved) return
    glide(el, mode === 'move', () => {
      model.value = startSize
      const offset = spanStart()
      if (offset) offset.value = startOffset
    })
    // The button is still down: its release would click the span.
    swallowClick(false)
  }

  // The model lands at once; the panel (pressed, or the box a handle or a press resized) eases after it.
  let glides: Animation[] = []
  function stopGlide() {
    for (const animation of glides) animation.cancel()
    glides = []
  }
  function glide(pressed: HTMLElement | null, moving: boolean, write: () => void) {
    if (!pressed?.animate || prefersReducedMotion() || motionOffAt(pressed)) return write()
    const chain: HTMLElement[] = []
    for (let el = moving ? pressed : pressed.parentElement; el; el = el.parentElement) {
      chain.push(el)
      if (moving || chain.length === PANEL_DEPTH) break
    }
    // Pressed outside the box it sizes (a row that makes a bar): the sized boxes inside it.
    if (!moving) chain.push(...pressed.querySelectorAll<HTMLElement>('[style]'))
    const before = chain.map((el) => el.getBoundingClientRect())
    const h = horizontal()
    const rtl = h && isRtl(pressed)
    const placed = !!spanStart()
    // From where it shows, mid-glide included; one easing by CSS hasn't moved, so it's left alone.
    stopGlide()
    write()
    void nextTick(() => {
      const at = chain.findIndex((el, i) => {
        const now = el.getBoundingClientRect()
        return (
          moving ||
          Math.abs(h ? now.width - before[i]!.width : now.height - before[i]!.height) > 0.5
        )
      })
      const el = chain[at]
      if (!el || el.closest('[data-motion="off"]')) return
      const was = before[at]!
      const now = el.getBoundingClientRect()
      const timing = springEasing(gestureSprings(el).settle)
      const grew = h ? was.width - now.width : was.height - now.height
      if (Math.abs(grew) > 0.5) {
        // Whichever property sizes it inline, else its used size.
        const names = h
          ? ['flexBasis', 'inlineSize', 'width']
          : ['flexBasis', 'blockSize', 'height']
        const name = (names.find((n) => el.style[n as 'width'].endsWith('px')) ??
          names[2]) as 'width'
        const to = el.style[name] || getComputedStyle(el)[name]
        const from = `${Number.parseFloat(to) + grew}px`
        glides.push(el.animate({ [name]: [from, to] }, timing))
      }
      // A span's start edge eases by translate, added to its own.
      const edge = (box: DOMRect) => (h ? (rtl ? box.right : box.left) : box.top)
      const shift = placed || moving ? edge(was) - edge(now) : 0
      if (Math.abs(shift) > 0.5) {
        const translate = [h ? `${shift}px 0px` : `0px ${shift}px`, '0px 0px']
        glides.push(smooth(el.animate({ translate }, { ...timing, composite: 'add' })))
      }
    })
  }

  // The click a drag's release makes is not a press on the span (or on the span a handle sits
  // in). Armed until that click, or a tick after the release, so it never eats a later click.
  function swallowClick(released: boolean) {
    disarm()
    window.addEventListener('click', onSwallowedClick, true)
    window.addEventListener('pointerdown', disarm, true)
    if (released) disarmTimer = window.setTimeout(disarm)
    else window.addEventListener('pointerup', disarmSoon, true)
  }
  function onSwallowedClick(event: MouseEvent) {
    event.preventDefault()
    event.stopPropagation()
    disarm()
  }
  function disarmSoon() {
    window.removeEventListener('pointerup', disarmSoon, true)
    disarmTimer = window.setTimeout(disarm)
  }
  function disarm() {
    clearTimeout(disarmTimer)
    window.removeEventListener('click', onSwallowedClick, true)
    window.removeEventListener('pointerdown', disarm, true)
    window.removeEventListener('pointerup', disarmSoon, true)
  }

  // Escape puts it back. Heard first, so a dialog around it doesn't also close.
  function onKeydown(event: KeyboardEvent) {
    if (event.key !== 'Escape' || !moved) return
    event.preventDefault()
    event.stopPropagation()
    cancel()
  }

  function onPointerCancel(event: PointerEvent) {
    if (event.pointerId === pointerId) cancel()
  }

  // Window listeners only for the length of a drag; idle instances add none.
  function listen(on: boolean) {
    const method = on ? 'addEventListener' : 'removeEventListener'
    window[method]('pointermove', onPointerMove as EventListener)
    window[method]('pointerup', endDrag as EventListener)
    window[method]('pointercancel', onPointerCancel as EventListener)
    window[method]('keydown', onKeydown as EventListener, true)
  }

  watch(isDisabled, (disabled) => disabled && cancel())
  onScopeDispose(() => {
    stopGlide()
    if (pointerId !== null) stop()
    if (typeof window !== 'undefined') disarm()
  })

  function keyDelta(event: KeyboardEvent): number {
    const forwardKey = horizontal() ? 'ArrowRight' : 'ArrowDown'
    const backwardKey = horizontal() ? 'ArrowLeft' : 'ArrowUp'
    const key = inlineKey(event.key, event.currentTarget as Element)
    const amount = step() ?? KEYBOARD_STEP
    return key === forwardKey ? amount : key === backwardKey ? -amount : 0
  }

  function onHandleKeydown(event: KeyboardEvent, named?: ResizeEdge) {
    if (isDisabled()) return
    const side = edgeOf(named)
    const offset = spanStart()
    const middle = centered()
    const fromStart = !middle && side === 'start' && offset
    const start = offset?.value ?? 0
    const end = start + model.value
    // The largest it can be: up to `max`, within the bounds on the side the handle moves (both
    // sides, from the middle).
    const [lo, hi] = bounds()
    const top = middle
      ? Math.min(
          max(),
          model.value + 2 * (offset ? Math.max(0, Math.min(start - lo, hi - end)) : Infinity),
        )
      : fromStart
        ? Math.min(max(), end - lo)
        : sizeMax(start)
    let size: number
    if (event.key === 'Home') size = min()
    // With no max there's nowhere for End to go, so the key passes through.
    else if (event.key === 'End' && Number.isFinite(top)) size = top
    else {
      const delta = keyDelta(event)
      if (!delta) return
      size = model.value + (side === 'end' ? delta : -delta) * (middle ? 2 : 1)
    }
    event.preventDefault()
    const next = Math.min(Math.max(size, min()), top)
    glide(event.currentTarget as HTMLElement, false, () => {
      if (fromStart) offset.value = end - next
      else if (middle && offset) offset.value = start - (next - model.value) / 2
      model.value = next
    })
    options.onCommit?.()
  }

  function onMoveKeydown(event: KeyboardEvent) {
    const offset = spanStart()
    if (isDisabled() || !offset) return
    const delta = keyDelta(event)
    if (!delta) return
    event.preventDefault()
    const [lo, hi] = bounds()
    const to = Math.min(Math.max(offset.value + delta, lo), hi - model.value)
    glide(event.currentTarget as HTMLElement, true, () => (offset.value = to))
    options.onCommit?.()
  }

  return {
    isDragging,
    handleAttrs: () => {
      const size = Math.round(model.value)
      const disabled = isDisabled()
      return {
        role: 'separator',
        // A separator's orientation is its line's: a panel resized sideways has an upright handle.
        'aria-orientation': direction() === 'horizontal' ? 'vertical' : 'horizontal',
        'aria-valuenow': size,
        'aria-valuemin': min(),
        'aria-valuemax': Number.isFinite(max()) ? max() : undefined,
        'aria-valuetext': options.valueText?.(size),
        'aria-disabled': disabled || undefined,
        tabindex: disabled ? -1 : 0,
      }
    },
    onHandlePointerdown: (event, named) => begin(event, 'resize', named),
    onHandleKeydown,
    onMovePointerdown: (event) => {
      if (spanStart()) begin(event, 'move')
    },
    onMoveKeydown,
  }
}
