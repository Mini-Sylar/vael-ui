import { computed, onScopeDispose, shallowRef, toValue } from 'vue'
import { useListeners } from './listen'
import type { ComputedRef, MaybeRefOrGetter, Ref } from 'vue'
import type { ElRef } from './dom'
import { createVelocityTracker, dampen, DRAG_THRESHOLD } from './gesture'

export type PullToRefreshState = 'idle' | 'pulling' | 'ready' | 'loading' | 'done'

export interface UsePullToRefreshOptions {
  /** The scrollable element the gesture engages on — only when its `scrollTop` is 0 and the drag moves down. */
  scrollEl: ElRef<HTMLElement | null>
  /** Runs on release. Return `false`, or a promise of it, to close without the `done` state. */
  onRefresh: () => boolean | void | Promise<boolean | void>
  /** Px the zone can be dragged to before rubber-band resistance takes over. Default 80. */
  maxPull?: MaybeRefOrGetter<number | undefined>
  /** Px past which a release commits to a refresh. Default 60. */
  threshold?: MaybeRefOrGetter<number | undefined>
  /** How long the `done` state holds before settling back to `idle`. Default 650. */
  doneHoldMs?: MaybeRefOrGetter<number | undefined>
}

export interface UsePullToRefreshReturn {
  state: Ref<PullToRefreshState>
  pullDistance: Ref<number>
  /** 0..1, relative to `threshold` (not `maxPull`) — reaches 1 exactly where `ready` starts, same as the visual state it drives. */
  progress: ComputedRef<number>
  /** Programmatic trigger — walks the same loading/done state machine a drag-past-threshold release does. */
  refresh: () => Promise<void>
}

const DEFAULT_MAX_PULL = 80
const DEFAULT_THRESHOLD = 60
const DEFAULT_DONE_HOLD_MS = 650
const DAMPEN_FACTOR = 40 // px scale for the log curve below
const VELOCITY_THRESHOLD = 0.5 // px/ms — a decisive flick commits even short of `threshold`
const VELOCITY_MIN_DISTANCE_FRACTION = 0.8 // of `threshold`: a flick still has to be most of a pull
const RUBBER = 0.55 // the resistance a pull meets from its first pixel, as a scroll view's overscroll
const SCROLL_IDLE_MS = 200 // a box that scrolled this recently may still be moving

/*
  Touch events, not Pointer Events, drive the pull.

  Suppressing the native scroll / overscroll-bounce for the exact span of a downward drag at
  `scrollTop 0` needs `preventDefault()` on a NON-passive `touchmove` — that is the only call a
  browser actually honours for this, on iOS Safari and Android Chrome alike. `preventDefault()`
  on a `pointermove` is spec'd not to affect scrolling at all, and the alternative (toggling
  `touch-action` from a `scroll` listener) always lags the moment you settle back at the top by
  an event or two, so a swipe there scrolls instead of pulling. Pointer Events stay wired up for
  a real mouse only, so the docs demo still drags on desktop.
*/
export function usePullToRefresh(options: UsePullToRefreshOptions): UsePullToRefreshReturn {
  const state = shallowRef<PullToRefreshState>('idle')
  const pullDistance = shallowRef(0)

  // A box that just scrolled may be passing through the top on its way back from a bounce, so a
  // touch then is a scroll. Scroll events don't bubble: one capture listener sees every box inside.
  let lastScroll = -Infinity
  const scrolledLately = () => performance.now() - lastScroll < SCROLL_IDLE_MS

  function maxPullValue(): number {
    return toValue(options.maxPull) ?? DEFAULT_MAX_PULL
  }
  function thresholdValue(): number {
    return toValue(options.threshold) ?? DEFAULT_THRESHOLD
  }
  function doneHoldValue(): number {
    return toValue(options.doneHoldMs) ?? DEFAULT_DONE_HOLD_MS
  }

  /** Where the content waits: where it would at the default `maxPull`, unless the ends say otherwise. */
  function restValue(): number {
    return Math.min(maxPullValue(), Math.max(thresholdValue(), DEFAULT_MAX_PULL))
  }

  const progress = computed(() => Math.min(1, pullDistance.value / thresholdValue()))

  type DragSource = { kind: 'touch' | 'pointer'; id: number }
  let drag: DragSource | null = null
  let startY = 0
  let startX = 0
  // The box's height, read once per touch: the pull's resistance scales with it.
  let span = 0
  // Speed over the end of the pull: a slow pull that ends in a flick reads as a flick.
  const tracker = createVelocityTracker()
  let dragging = false
  let captured = false
  let refreshToken: symbol | null = null
  let doneTimer: ReturnType<typeof setTimeout> | undefined

  function settleZero() {
    pullDistance.value = 0
    state.value = 'idle'
  }

  function wait(ms: number) {
    return new Promise<void>((resolve) => {
      doneTimer = setTimeout(resolve, ms)
    })
  }

  async function startRefresh(): Promise<void> {
    const myToken = Symbol('pull-to-refresh')
    refreshToken = myToken
    state.value = 'loading'
    pullDistance.value = restValue()
    let updated: boolean | void
    try {
      updated = await options.onRefresh()
    } catch {
      updated = false
    }
    if (refreshToken !== myToken) return
    // Nothing was updated, so it closes without saying so.
    if (updated === false) return settleZero()
    state.value = 'done'
    await wait(doneHoldValue())
    if (refreshToken !== myToken) return
    settleZero()
  }

  function refresh(): Promise<void> {
    if (state.value === 'loading' || state.value === 'done') return Promise.resolve()
    return startRefresh()
  }

  /**
   * Whether a press on `target` may pull: nothing on the way up owns the drag (`touch-action:
   * none`), and every box that scrolls on the way, the scroll box included, sits at its top.
   * One walk, at the start of a press only.
   */
  function canPull(target: EventTarget | null, box: HTMLElement): boolean {
    for (let el = target as Element | null; el && el !== box; el = el.parentElement) {
      if (el.nodeType !== 1) continue
      const style = getComputedStyle(el)
      if (style.touchAction === 'none') return false
      if (el.scrollTop > 0 && (style.overflowY === 'auto' || style.overflowY === 'scroll'))
        return false
    }
    return box.scrollTop === 0
  }

  /** Arms a drag if every box under the press is at its top; returns whether it took. */
  function begin(x: number, y: number, target: EventTarget | null): boolean {
    const el = options.scrollEl.value
    if (!el || drag !== null || scrolledLately() || !canPull(target, el)) return false
    startX = x
    startY = y
    span = el.clientHeight || 700
    tracker.reset(0)
    dragging = false
    captured = false
    return true
  }

  /**
   * Feeds a move into the state machine. `'pull'` means the caller should keep the browser out
   * of it (`preventDefault`); `'release'` means the scroll box left the top and the gesture is
   * the page's now; `'ignore'` is a move too short to read; `'hold'` is one that already leans down,
   * kept from the browser too: iOS gives the whole touch to the scroll if its first move isn't.
   */
  function applyMove(x: number, y: number): 'pull' | 'release' | 'ignore' | 'hold' {
    const el = options.scrollEl.value
    if (!el) return 'release'
    const delta = y - startY
    if (!dragging) {
      if (el.scrollTop !== 0) return 'release'
      // A pull is down first, and more down than sideways. Up first or sideways is the page's.
      const across = Math.abs(x - startX)
      if (delta < -DRAG_THRESHOLD || (across > DRAG_THRESHOLD && across >= delta)) return 'release'
      if (delta <= DRAG_THRESHOLD) return delta > 0 && delta > across ? 'hold' : 'ignore'
      dragging = true
    }
    // Re-checked every move even after committing - reversing back past the start hands the gesture back to native scroll instead of staying locked into `pull` for the rest of the touch.
    if (delta <= 0) return 'release'
    // Resistance from the first pixel, as a scroll view's overscroll: a refresh takes a real pull.
    const band = (1 - 1 / ((delta * RUBBER) / span + 1)) * span
    const max = maxPullValue()
    pullDistance.value = band <= max ? band : max + dampen(band - max, DAMPEN_FACTOR)
    state.value = pullDistance.value >= thresholdValue() ? 'ready' : 'pulling'
    tracker.add(pullDistance.value)
    return 'pull'
  }

  function endDrag(commit: boolean) {
    const wasDragging = dragging
    const wasReady = state.value === 'ready'
    const velocity = tracker.velocity()
    const wasFastFlick =
      velocity > VELOCITY_THRESHOLD &&
      pullDistance.value >= thresholdValue() * VELOCITY_MIN_DISTANCE_FRACTION
    drag = null
    dragging = false
    captured = false
    if (!wasDragging) return
    if (commit && (wasReady || wasFastFlick)) startRefresh()
    else settleZero()
  }

  /** Hand the gesture back mid-drag (the scroll box scrolled away from the top). */
  function abandonDrag() {
    drag = null
    dragging = false
    captured = false
    if (state.value === 'pulling' || state.value === 'ready') settleZero()
  }

  function findTouch(list: TouchList, id: number): Touch | null {
    for (let i = 0; i < list.length; i++) {
      if (list[i]!.identifier === id) return list[i]!
    }
    return null
  }

  function onTouchStart(event: TouchEvent) {
    if (drag !== null || event.touches.length !== 1) return
    const touch = event.touches[0]!
    if (begin(touch.clientX, touch.clientY, event.target))
      drag = { kind: 'touch', id: touch.identifier }
  }

  function onTouchMove(event: TouchEvent) {
    if (drag?.kind !== 'touch') return
    const touch = findTouch(event.touches, drag.id)
    if (!touch) return
    const result = applyMove(touch.clientX, touch.clientY)
    if (result === 'release') abandonDrag()
    else if (result !== 'ignore' && event.cancelable) event.preventDefault()
  }

  function onTouchEnd(event: TouchEvent) {
    if (drag?.kind !== 'touch' || !findTouch(event.changedTouches, drag.id)) return
    endDrag(true)
  }

  function onTouchCancel() {
    if (drag?.kind === 'touch') endDrag(false)
  }

  function onPointerDown(event: PointerEvent) {
    // Touch goes through the touch handlers, where `preventDefault` on a non-passive
    // `touchmove` can actually hold back the native scroll.
    if (event.pointerType === 'touch' || drag !== null) return
    if (begin(event.clientX, event.clientY, event.target))
      drag = { kind: 'pointer', id: event.pointerId }
  }

  function onPointerMove(event: PointerEvent) {
    if (drag?.kind !== 'pointer' || event.pointerId !== drag.id) return
    const result = applyMove(event.clientX, event.clientY)
    if (result === 'release') {
      abandonDrag()
      return
    }
    if (result !== 'pull') return
    event.preventDefault()
    if (!captured) {
      try {
        options.scrollEl.value?.setPointerCapture(drag.id)
        captured = true
      } catch {
        // Capture can fail for synthetic events; not fatal.
      }
    }
  }

  function onPointerUp(event: PointerEvent) {
    if (drag?.kind === 'pointer' && event.pointerId === drag.id) endDrag(true)
  }

  function onPointerCancel(event: PointerEvent) {
    if (drag?.kind === 'pointer' && event.pointerId === drag.id) endDrag(false)
  }

  useListeners(options.scrollEl, {
    touchstart: [onTouchStart, { passive: true }],
    touchmove: [onTouchMove, { passive: false }],
    touchend: [onTouchEnd, { passive: true }],
    touchcancel: [onTouchCancel, { passive: true }],
    pointerdown: onPointerDown,
    pointermove: [onPointerMove, { passive: false }],
    pointerup: onPointerUp,
    pointercancel: onPointerCancel,
    scroll: [() => (lastScroll = performance.now()), { capture: true, passive: true }],
  })

  onScopeDispose(() => {
    refreshToken = null
    clearTimeout(doneTimer)
  })

  return { state, pullDistance, progress, refresh }
}
