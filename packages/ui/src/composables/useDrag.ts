import { getCurrentScope, onScopeDispose, shallowRef, toValue, watch } from 'vue'
import type { MaybeRefOrGetter, Ref } from 'vue'
import { motionOffAt } from '../motion/styleHolder'
import { publishSpeed } from '../motion/velocity'
import { createSpring } from '../motion/useSpringValue'
import type { SpringName } from '../motion/springNames'
import type { Spring } from '../motion/types'
import { prefersReducedMotion } from './dom'
import { createClickGuard } from './dragDom'
import type { ElRef } from './dom'
import {
  createVelocityTracker,
  dampen,
  DRAG_THRESHOLD,
  gestureSprings,
  holdText,
  limitOvershoot,
  screenPerTranslate,
  undampen,
} from './gesture'
import { isOwnPress, isPointerTaken, takePointer } from './pointerOwner'

// A drag that decides on release: the element follows the pointer 1:1, and when it lets go you
// say where it goes (thrown out, snapped somewhere, or back home) and it gets there on a spring
// that keeps the throw's speed. A card deck, a swipe to dismiss, a sheet.

/** Apple's scroll deceleration: where a throw would come to rest if nothing caught it. */
const DECELERATION = 0.998
const EPSILON = 0.5
/** The furthest a throw swings past a bound, px. */
const PAST = 14

export interface DragPoint {
  x: number
  y: number
}

export interface DragBounds {
  /** The least and the most it moves sideways, px from home. */
  x?: [number, number]
  /** The least and the most it moves up and down, px from home. */
  y?: [number, number]
}

export interface DragRelease {
  /** Where it is, px from home. */
  offset: DragPoint
  /** How fast it was going when let go, px per second. */
  velocity: DragPoint
  /** Where it would come to rest if it coasted on (Apple's projection), px from home. */
  projected: DragPoint
  /** Where the pointer let go, in viewport px (`clientX`, `clientY`). */
  point: DragPoint
  /** The element under the pointer, past the dragged one: a drop target is `target?.closest('[data-drop]')`. Read when asked. */
  readonly target: Element | null
}

export interface UseDragOptions {
  /**
   * The element you drag. It moves by its own `translate`, so nothing else is restyled. A press on a
   * slider, in a text field or on another drag inside it stays theirs.
   */
  el: ElRef<HTMLElement | null>
  /**
   * A CSS selector for the grab area inside `el`, such as a dialog's header: only a press there
   * drags. Give that area `touch-action: none`. Default: all of `el`.
   */
  handle?: string
  /** `'x'` or `'y'` to move along one axis only. Default both. */
  axis?: MaybeRefOrGetter<'x' | 'y' | 'both'>
  /**
   * How far it goes, px from home: `{ x: [0, 240] }`. A pull past an end gives less and less, and it
   * never rests outside. `{ x: [0, Infinity] }` lets it go one way only. Read as you drag.
   */
  bounds?: MaybeRefOrGetter<DragBounds | undefined>
  /** Ignores the pointer: for a drag that only applies some of the time. */
  disabled?: MaybeRefOrGetter<boolean>
  /**
   * The spring it settles on: a name or `{ damping, response }`. Unset, the nearest
   * ConfigProvider's `spring`, else the default every component uses. A hand's release gets a little give, reduced motion none.
   */
  spring?: MaybeRefOrGetter<Spring | SpringName | undefined>
  /**
   * Runs when it's let go. Return where it goes, px from home (thrown out of view, say), or
   * nothing for home. Escape during a drag, or a cancelled touch, goes home without asking.
   */
  onRelease?: (release: DragRelease) => DragPoint | null | void
  /** Runs once it comes to rest, at `offset`: remove a thrown card here. */
  onRest?: (offset: DragPoint) => void
}

export interface UseDragReturn {
  /**
   * px from home, live. Link a look to them with a `v-animate` `progress` getter (`() => drag.x.value`
   * mapped to 0 to 1): it follows every frame without re-rendering.
   */
  x: Ref<number>
  y: Ref<number>
  isDragging: Ref<boolean>
  /** Sends it to `to` (px from home) on a spring, as if thrown: a button doing the swipe. */
  throwTo: (to: DragPoint, options?: { velocity?: DragPoint }) => void
  /** Back home on a spring, or at once with `animate: false`. */
  reset: (options?: { animate?: boolean }) => void
}

export function useDrag(options: UseDragOptions): UseDragReturn {
  const axis = () => toValue(options.axis) ?? 'both'
  const x = shallowRef(0)
  const y = shallowRef(0)
  const isDragging = shallowRef(false)

  // One source for the springs: the app's (or the one you name), with give for a hand's release.
  const springs = () => gestureSprings(toValue(options.el), toValue(options.spring))
  // Each axis is its own spring, so a throw up and to the side keeps both speeds.
  let moving = false
  const frame = () => {
    const el = toValue(options.el)
    if (el) el.style.translate = x.value || y.value ? `${x.value}px ${y.value}px` : ''
    if (moving && !sx.isAnimating && !sy.isAnimating && !isDragging.value) {
      moving = false
      options.onRest?.({ x: x.value, y: y.value })
    }
  }
  const sx = createSpring(0, { ...springs().settle, epsilon: EPSILON }, (v) => {
    x.value = v
    frame()
  })
  const sy = createSpring(0, { ...springs().settle, epsilon: EPSILON }, (v) => {
    y.value = v
    frame()
  })
  const trackX = createVelocityTracker()
  const trackY = createVelocityTracker()
  const clickGuard = createClickGuard()

  const ends = (side: 'x' | 'y'): [number, number] =>
    toValue(options.bounds)?.[side] ?? [-Infinity, Infinity]
  const clamp = (side: 'x' | 'y', at: number) => {
    const [lo, hi] = ends(side)
    return Math.min(Math.max(at, lo), hi)
  }
  const inside = (at: DragPoint) => ({ x: clamp('x', at.x), y: clamp('y', at.y) })
  // Where a pull shows, and the pull behind where it shows: past an end it gives.
  const past = (side: 'x' | 'y', at: number, give: (over: number) => number) => {
    const end = clamp(side, at)
    return at === end ? at : end + Math.sign(at - end) * give(Math.abs(at - end))
  }

  // `thrown`: a hand let go of it, so a return home may bounce.
  function go(target: DragPoint, velocity: DragPoint, thrown = false) {
    const to = inside(target)
    // `motion: false` on a ConfigProvider around it: there at once, and at rest.
    const el = toValue(options.el)
    if (el && motionOffAt(el)) {
      place(to)
      moving = true
      return frame()
    }
    const reduced = prefersReducedMotion()
    const all = springs()
    const spring = reduced
      ? all.reduced
      : thrown && to.x === 0 && to.y === 0
        ? all.home
        : all.settle
    // Both axes start before either can report rest: an axis already there settles inside `set`,
    // and `onRest` would run with the other one's flight still to come.
    moving = false
    for (const [side, handle] of [
      ['x', sx],
      ['y', sy],
    ] as const) {
      const [lo, hi] = ends(side)
      const out = to[side] === hi ? 1 : to[side] === lo ? -1 : 0
      const speed = velocity[side]
      if (reduced) handle.set(to[side], { ...spring, velocity: 0 })
      else if (!out) handle.set(to[side], { ...spring, velocity: speed })
      else {
        // At an end there's no bounce of its own: only a throw swings past it, and barely.
        const over = (handle.value - to[side]) * out
        const kept = limitOvershoot(over, speed * out, spring.response ?? 0.32, PAST)
        handle.set(to[side], { ...spring, damping: 1, velocity: out * kept })
      }
    }
    moving = true
    frame()
  }
  // Stopped by a press: it rests there, or goes back in if that's past an end.
  function caught() {
    const at = { x: x.value, y: y.value }
    const to = inside(at)
    if (to.x === at.x && to.y === at.y) frame()
    else go(to, { x: 0, y: 0 })
  }
  function place(to: DragPoint) {
    moving = false
    sx.jump(to.x)
    sy.jump(to.y)
  }
  const throwTo: UseDragReturn['throwTo'] = (to, opts = {}) =>
    go(to, opts.velocity ?? { x: 0, y: 0 })
  const reset: UseDragReturn['reset'] = (opts = {}) =>
    opts.animate === false ? place({ x: 0, y: 0 }) : go({ x: 0, y: 0 }, { x: 0, y: 0 })

  // --- drag ---
  let pointerId: number | null = null
  let start = { x: 0, y: 0 }
  let from = { x: 0, y: 0 }
  let committed = false
  // The px of the drag threshold not yet followed: it starts under the finger, not ahead of it, and
  // catches up over the next few moves instead of jumping.
  let slack = { x: 0, y: 0 }
  // Screen px per px of translate: 1 unless an ancestor is scaled.
  let unit = { x: 1, y: 1 }
  let freeText: (() => void) | undefined

  function onPointerdown(event: PointerEvent) {
    if (toValue(options.disabled) || pointerId !== null) return
    if (event.pointerType === 'mouse' && event.button !== 0) return
    // A slider or a field inside it has a use of its own for the press.
    if (isOwnPress(event, toValue(options.el))) return
    if (options.handle && !(event.target as Element | null)?.closest(options.handle)) {
      // A press anywhere on it catches it mid-flight; only the handle drags.
      if (moving && !isDragging.value) {
        sx.stop()
        sy.stop()
        caught()
      }
      return
    }
    pointerId = event.pointerId
    committed = false
    start = { x: event.clientX, y: event.clientY }
    // Catch it mid-flight: the pointer takes over from where the springs are.
    sx.stop()
    sy.stop()
    from = { x: past('x', x.value, undampen), y: past('y', y.value, undampen) }
    const el = toValue(options.el)
    unit = el ? screenPerTranslate(el) : { x: 1, y: 1 }
    trackX.reset(event.clientX)
    trackY.reset(event.clientY)
    window.addEventListener('pointermove', onPointermove)
    window.addEventListener('pointerup', onPointerup)
    window.addEventListener('pointercancel', onPointerup)
    window.addEventListener('keydown', onKeydown, true)
  }

  function stopListening() {
    window.removeEventListener('pointermove', onPointermove)
    window.removeEventListener('pointerup', onPointerup)
    window.removeEventListener('pointercancel', onPointerup)
    window.removeEventListener('keydown', onKeydown, true)
    pointerId = null
    freeText?.()
    freeText = undefined
  }

  function onPointermove(event: PointerEvent) {
    if (event.pointerId !== pointerId) return
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    if (!committed) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return
      const along = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y'
      // One axis only, and the drag started across it: that's the page's scroll, not ours. Or a
      // drag inside this one took it first.
      if ((axis() !== 'both' && along !== axis()) || isPointerTaken(event, toValue(options.el))) {
        stopListening()
        // Caught mid-flight by the press: it rests there.
        return caught()
      }
      committed = true
      slack = { x: Math.sign(dx) * DRAG_THRESHOLD, y: Math.sign(dy) * DRAG_THRESHOLD }
      isDragging.value = true
      moving = true
      const el = toValue(options.el)
      takePointer(event, el)
      freeText = holdText(el)
      if (el) {
        try {
          el.setPointerCapture(event.pointerId)
        } catch {
          // A synthetic pointer can't be captured; the window listeners still follow it.
        }
      }
    }
    trackX.add(event.clientX)
    trackY.add(event.clientY)
    // The finger's screen distance, in the element's own px (an ancestor may scale them).
    slack = { x: slack.x * 0.8, y: slack.y * 0.8 }
    if (axis() !== 'y') sx.jump(past('x', from.x + (dx - slack.x) / unit.x, dampen))
    if (axis() !== 'x') sy.jump(past('y', from.y + (dy - slack.y) / unit.y, dampen))
    if (event.cancelable) event.preventDefault()
  }

  function onPointerup(event: PointerEvent) {
    if (event.pointerId !== pointerId) return
    const wasCommitted = committed
    stopListening()
    // A tap that caught it mid-flight rests it there, as a press off the handle does.
    if (!wasCommitted) return caught()
    isDragging.value = false
    clickGuard.arm()
    // A cancelled touch goes home: there's no telling what the hand meant.
    if (event.type !== 'pointerup') return go({ x: 0, y: 0 }, { x: 0, y: 0 })
    trackX.add(event.clientX)
    trackY.add(event.clientY)
    const velocity = {
      x: axis() !== 'y' ? (trackX.velocity() * 1000) / unit.x : 0,
      y: axis() !== 'x' ? (trackY.velocity() * 1000) / unit.y : 0,
    }
    const coast = DECELERATION / (1 - DECELERATION) / 1000
    const offset = { x: x.value, y: y.value }
    const projected = inside({
      x: offset.x + velocity.x * coast,
      y: offset.y + velocity.y * coast,
    })
    const point = { x: event.clientX, y: event.clientY }
    const dragged = options.el.value
    const to = options.onRelease?.({
      offset,
      velocity,
      projected,
      point,
      // A hit test only when a handler reads it.
      get target() {
        for (const hit of document.elementsFromPoint(point.x, point.y))
          if (!dragged?.contains(hit)) return hit
        return null
      },
    }) ?? { x: 0, y: 0 }
    // Let go where it should stay: an axis kept where it is doesn't coast past and come back.
    go(to, { x: to.x === offset.x ? 0 : velocity.x, y: to.y === offset.y ? 0 : velocity.y }, true)
  }

  // Escape mid-drag puts it back and stops the drag, without closing a dialog around it.
  function onKeydown(event: KeyboardEvent) {
    if (event.key !== 'Escape' || !committed) return
    event.preventDefault()
    event.stopPropagation()
    stopListening()
    isDragging.value = false
    clickGuard.arm()
    go({ x: 0, y: 0 }, { x: 0, y: 0 })
  }

  function onClickCapture(event: MouseEvent) {
    if (!clickGuard.consume()) return
    event.preventDefault()
    event.stopPropagation()
  }
  const onDragstart = (event: Event) => event.preventDefault()

  watch(
    () => toValue(options.el),
    (el, _, onCleanup) => {
      if (!el) return
      // A new element (the next card) starts at home.
      moving = false
      sx.jump(0)
      sy.jump(0)
      const previous = el.style.touchAction
      // Along a free axis the drag owns the touch; across a single axis the page still scrolls. A
      // handle's own CSS decides for its area.
      if (!options.handle)
        el.style.touchAction = axis() === 'x' ? 'pan-y' : axis() === 'y' ? 'pan-x' : 'none'
      el.addEventListener('pointerdown', onPointerdown)
      el.addEventListener('click', onClickCapture, true)
      el.addEventListener('dragstart', onDragstart)
      // How fast it's moving, for a `v-animate` exit that takes over: a thrown card keeps going.
      const unpublish = publishSpeed(el, () =>
        isDragging.value
          ? { x: (trackX.velocity() * 1000) / unit.x, y: (trackY.velocity() * 1000) / unit.y }
          : { x: sx.velocity, y: sy.velocity },
      )
      onCleanup(() => {
        // Its component is going, not the element swapped: its exit reads where it is, and how fast
        // it's moving, after this.
        if (toValue(options.el) === el) queueMicrotask(unpublish)
        else {
          unpublish()
          el.style.translate = ''
        }
        el.style.touchAction = previous
        el.removeEventListener('pointerdown', onPointerdown)
        el.removeEventListener('click', onClickCapture, true)
        el.removeEventListener('dragstart', onDragstart)
      })
    },
    { immediate: true, flush: 'post' },
  )

  // Nothing to undo on the server, where there is no window.
  if (getCurrentScope() && typeof window !== 'undefined') {
    onScopeDispose(() => {
      sx.destroy()
      sy.destroy()
      clickGuard.disarm()
      stopListening()
    })
  }

  return { x, y, isDragging, throwTo, reset }
}
