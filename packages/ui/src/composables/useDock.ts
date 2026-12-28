import { onMounted, onScopeDispose, nextTick, toValue, watch } from 'vue'
import type { MaybeRefOrGetter } from 'vue'
import { useEventListener } from '@vueuse/core'
import { watchResize } from './watchResize'
import { ssrWindow } from '../ssr'
import type { ElRef } from './dom'
import { prefersReducedMotion } from './dom'
import { stepSpring } from '../motion/springStep'

export type DockOrientation = 'horizontal' | 'vertical'

export interface UseDockOptions {
  orientation?: MaybeRefOrGetter<DockOrientation>
  /** Resting icon size, in px. */
  baseSize?: MaybeRefOrGetter<number>
  /** Icon size, in px, directly under the pointer (distance 0). */
  maxSize?: MaybeRefOrGetter<number>
  /** Distance (px, along the dock's main axis) at which the magnification has fully tapered back to `baseSize` — the falloff's "radius". Defaults to 3.5x `baseSize`, landing neighbor falloff around the 3-4 icon mark a real dock reads as (see `dockFalloff` below). */
  range?: MaybeRefOrGetter<number | undefined>
  disabled?: MaybeRefOrGetter<boolean>
  /** `false` turns off the pointer-proximity size effect entirely — the dock stays fully interactive (click, keyboard nav, tooltips), items just never grow. Distinct from `disabled`, which also blocks interaction outright; this only opts out of the one visual effect. */
  magnify?: MaybeRefOrGetter<boolean>
  /** `true` magnifies by changing each item's real size, so the dock grows with its items. Default `false` scales and spreads items with transforms: the dock keeps its size and the end items can reach past it. */
  grow?: MaybeRefOrGetter<boolean>
  /** A spring for items to chase the pointer on, overshoot included. Unset, they ease in without one. */
  spring?: MaybeRefOrGetter<{ damping?: number; response?: number } | undefined>
}

export interface UseDockReturn {
  /** Bind as `:ref="setItemEl(index)"` on each item's own root element. */
  setItemEl: (index: number) => (el: unknown) => void
  /** Bind to the root's `pointerdown`: a finger or pen magnifies only once it has slid from here. */
  onPointerDown: (event: PointerEvent) => void
  onPointerMove: (event: PointerEvent) => void
  /** Bind to the root's `pointerleave`, `pointerup` and `pointercancel`. */
  onPointerLeave: (event?: PointerEvent) => void
  /** Whether the finger or pen that is down has slid far enough to magnify; false means a tap. */
  touchSlid: () => boolean
  /** Re-measures each item's resting center. Called automatically on mount, on root resize, and when `itemCount` changes — exposed for a consumer that mutates layout some other way (e.g. a font swap mid-session). */
  remeasure: () => void
}

export interface DockFalloffOptions {
  baseSize: number
  maxSize: number
  range: number
}

// Raised-cosine falloff: C1-continuous, spring-like.
export function dockFalloff(distance: number, range: number): number {
  if (range <= 0) return 0
  const clamped = Math.min(Math.abs(distance), range)
  return (Math.cos((clamped / range) * Math.PI) + 1) / 2
}

export function dockItemSize(distance: number, options: DockFalloffOptions): number {
  const factor = dockFalloff(distance, options.range)
  return options.baseSize + (options.maxSize - options.baseSize) * factor
}

// Pure function for unit testing with known distances (DOM-free).
export function dockItemSizes(
  pointerPosition: number,
  centers: readonly number[],
  options: DockFalloffOptions,
): number[] {
  return centers.map((center) => dockItemSize(pointerPosition - center, options))
}

// Offsets to spread magnified items; virtual re-layout computed in JS.
export function dockItemOffsets(
  sizes: readonly number[],
  centers: readonly number[],
  gap: number,
): number[] {
  if (sizes.length === 0) return []
  // Laid out in the order they sit on screen, not index order: right to left (or row-reverse),
  // the first item is at the far end.
  const order = centers.map((_, i) => i).sort((a, b) => centers[a]! - centers[b]!)
  const virtualCenters: number[] = []
  let cursor = 0
  for (const i of order) {
    virtualCenters[i] = cursor + sizes[i]! / 2
    cursor += sizes[i]! + gap
  }
  const [first, last] = [order[0]!, order[order.length - 1]!]
  const restingMid = (centers[first]! + centers[last]!) / 2
  const virtualMid = (virtualCenters[first]! + virtualCenters[last]!) / 2
  const shift = restingMid - virtualMid
  return virtualCenters.map((center, i) => center + shift - centers[i]!)
}

/** The offset for an item on its way between two places: part of the way from one's to the other's. */
export function dockOffsetAt(
  position: number,
  centers: readonly number[],
  offsets: readonly number[],
): number {
  const order = centers.map((_, i) => i).sort((a, b) => centers[a]! - centers[b]!)
  const next = order.findIndex((i) => centers[i]! >= position)
  if (next <= 0) return offsets[order.at(next)!] ?? 0
  const [a, b] = [order[next - 1]!, order[next]!]
  const share = (position - centers[a]!) / (centers[b]! - centers[a]! || 1)
  return offsets[a]! + (offsets[b]! - offsets[a]!) * share
}

/**
 * Maps a pointer position on a grown dock back onto the resting layout, where
 * item `i` spans `[i * (restSize + gap), i * (restSize + gap) + restSize]`. The
 * pointer keeps the same fractional position inside whichever item or gap it's
 * over, so sizes derived from it never feed back into the layout they grew.
 */
export function dockRestingPosition(
  pointer: number,
  spans: readonly (readonly [start: number, end: number])[],
  restSize: number,
  gap: number,
): number {
  if (spans.length === 0) return pointer
  const pitch = restSize + gap
  const [firstStart] = spans[0]!
  if (pointer < firstStart) return pointer - firstStart
  for (let i = 0; i < spans.length; i++) {
    const [start, end] = spans[i]!
    const restStart = i * pitch
    if (pointer <= end) {
      const length = end - start
      return restStart + (length > 0 ? ((pointer - start) / length) * restSize : 0)
    }
    const next = spans[i + 1]
    if (next && pointer < next[0]) {
      const gapLength = next[0] - end
      return restStart + restSize + (gapLength > 0 ? ((pointer - end) / gapLength) * gap : 0)
    }
  }
  const lastEnd = spans[spans.length - 1]![1]
  return (spans.length - 1) * pitch + restSize + (pointer - lastEnd)
}

export function useDock(
  rootEl: ElRef<HTMLElement | null>,
  itemCount: MaybeRefOrGetter<number>,
  options: UseDockOptions = {},
): UseDockReturn {
  function orientation(): DockOrientation {
    return toValue(options.orientation) ?? 'horizontal'
  }
  function baseSize(): number {
    return toValue(options.baseSize) ?? 48
  }
  function maxSize(): number {
    return toValue(options.maxSize) ?? 76
  }
  function range(): number {
    return toValue(options.range) ?? baseSize() * 3.5
  }
  function isDisabled(): boolean {
    return toValue(options.disabled) ?? false
  }
  function magnifyEnabled(): boolean {
    return toValue(options.magnify) ?? true
  }
  function grows(): boolean {
    return toValue(options.grow) ?? false
  }

  const itemEls: (HTMLElement | null)[] = []
  function setItemEl(index: number) {
    let mine: HTMLElement | null = null
    return (el: unknown) => {
      const resolved =
        el && typeof el === 'object' && '$el' in el
          ? ((el as { $el?: Element }).$el as HTMLElement | undefined)
          : (el as HTMLElement | null)
      // A removed item's ref clears after the item that took its index has set it: only clear our own.
      if (resolved) itemEls[index] = mine = resolved
      else if (itemEls[index] === mine) itemEls[index] = null
    }
  }

  // Resting centers measured once for virtual re-layout. Items can rest below
  // `baseSize` when a narrow container shrinks them, so the real resting size is
  // measured too and magnification scales from it.
  let centers: number[] = []
  let gap = 0
  let restSize = 0
  // In grow mode the root resizes every frame while magnified; only the resting
  // layout is worth measuring.
  let magnified = false
  // How far the bar has widened past its resting length, half on each side (transforms only).
  let spread = 0
  function setSpread(px: number) {
    const root = rootEl.value
    spread = Math.abs(px) < 0.5 ? 0 : px
    if (spread) root?.style.setProperty('--ui-dock-spread', `${spread}px`)
    else root?.style.removeProperty('--ui-dock-spread')
  }

  // Real macOS Dock magnification is a continuous spring-like catch-up, not
  // a value tweened between discrete pointermove samples — a CSS transition
  // retargeted every frame is the wrong tool (apple-design's own guidance:
  // avoid transitions for anything gesture-driven) and is what caused the
  // Safari-specific judder this replaces. currentScale/currentOffset chase
  // targetScale/targetOffset every animation frame via exponential decay,
  // independent of how often pointermove itself fires.
  // Kept by element, not by place: items put in another order keep the size they're drawn at.
  interface Drawn {
    scale: number
    offset: number
    toScale: number
    toOffset: number
    scaleVelocity: number
    offsetVelocity: number
  }
  const drawn = new WeakMap<HTMLElement, Drawn>()
  function drawnOf(el: HTMLElement): Drawn {
    let item = drawn.get(el)
    if (!item) {
      item = { scale: 1, offset: 0, toScale: 1, toOffset: 0, scaleVelocity: 0, offsetVelocity: 0 }
      drawn.set(el, item)
    }
    return item
  }
  let rafId: number | null = null
  let lastFrameTime = 0
  const SETTLE_HALF_LIFE_MS = 30 // time to close half the remaining distance to target
  const SCALE_EPSILON = 0.001
  const OFFSET_EPSILON = 0.05

  function clearStyles(el: HTMLElement) {
    el.style.transform = ''
    el.style.inlineSize = ''
    el.style.blockSize = ''
  }

  function writeTransform(el: HTMLElement, { scale, offset }: Drawn, vertical: boolean) {
    const atRest = Math.abs(scale - 1) < SCALE_EPSILON && Math.abs(offset) < OFFSET_EPSILON
    if (grows()) {
      if (atRest) {
        clearStyles(el)
        return
      }
      const size = `${scale * restSize}px`
      el.style.transform = ''
      el.style.inlineSize = size
      el.style.blockSize = size
      return
    }
    if (atRest) {
      // Fully settled — clear the inline style so `.ui-dock-item:active`'s
      // press-shrink (gated on no live transform being present) can apply.
      el.style.transform = ''
      return
    }
    el.style.transform = vertical
      ? `translateY(${offset}px) scale(${scale})`
      : `translateX(${offset}px) scale(${scale})`
  }

  function tick(time: number) {
    const dt = lastFrameTime ? time - lastFrameTime : 16
    lastFrameTime = time
    const factor = 1 - Math.pow(0.5, dt / SETTLE_HALF_LIFE_MS)
    const spring = toValue(options.spring)
    // A tab coming back after a while doesn't fling the items.
    const seconds = Math.min(dt, 64) / 1000
    const vertical = orientation() === 'vertical'
    // Items on the move: their places, and so their sizes, change under a still pointer.
    let stillMoving = reordering() && aim()
    let atRest = true
    let widened = 0
    for (const el of itemEls) {
      if (!el) continue
      const item = drawnOf(el)
      // Its copy is in the hand: it keeps that size, so it's let go at the size it was held.
      if (el.hasAttribute('data-sortable-source')) {
        widened += (item.scale - 1) * restSize
        atRest = false
        stillMoving = true
        continue
      }
      const scaleDelta = item.toScale - item.scale
      const offsetDelta = item.toOffset - item.offset
      const coasting =
        !!spring &&
        (Math.abs(item.scaleVelocity) > SCALE_EPSILON * 10 ||
          Math.abs(item.offsetVelocity) > OFFSET_EPSILON * 10)
      if (
        coasting ||
        Math.abs(scaleDelta) > SCALE_EPSILON ||
        Math.abs(offsetDelta) > OFFSET_EPSILON
      ) {
        if (spring) {
          const { damping, response } = spring
          const step = (value: number, velocity: number, to: number) =>
            stepSpring({ value, velocity }, to, seconds, damping, response)
          const scale = step(item.scale, item.scaleVelocity, item.toScale)
          const offset = step(item.offset, item.offsetVelocity, item.toOffset)
          item.scale = scale.value
          item.scaleVelocity = scale.velocity
          item.offset = offset.value
          item.offsetVelocity = offset.velocity
        } else {
          item.scale += scaleDelta * factor
          item.offset += offsetDelta * factor
        }
        stillMoving = true
      } else {
        item.scale = item.toScale
        item.offset = item.toOffset
        item.scaleVelocity = item.offsetVelocity = 0
      }
      if (Math.abs(item.scale - 1) >= SCALE_EPSILON) atRest = false
      writeTransform(el, item, vertical)
      widened += (item.scale - 1) * restSize
    }
    // The bar widens with the items, so the end ones never hang off it.
    if (!grows()) setSpread(atRest ? 0 : widened)
    magnified = !atRest
    rafId = stillMoving ? requestAnimationFrame(tick) : null
    if (!stillMoving) lastFrameTime = 0
  }

  function startLoop() {
    if (rafId == null) rafId = requestAnimationFrame(tick)
  }

  /** Its middle along the dock, without the push it gets from its neighbours' sizes. */
  function middleOf(el: HTMLElement, vertical: boolean): number {
    const rect = el.getBoundingClientRect()
    const middle = vertical ? rect.top + rect.height / 2 : rect.left + rect.width / 2
    return middle - (drawn.get(el)?.offset ?? 0)
  }

  function measure() {
    const root = rootEl.value
    if (!root || (grows() && magnified)) return
    // A removed item leaves its slot behind (its ref is set to null, not dropped): no phantom item.
    const count = toValue(itemCount)
    if (itemEls.length > count) itemEls.length = count
    const rootRect = root.getBoundingClientRect()
    const vertical = orientation() === 'vertical'
    // From where the bar's edge rests, however far it has widened.
    const origin = (vertical ? rootRect.top : rootRect.left) + spread / 2
    const first = itemEls.find((el): el is HTMLElement => !!el)
    // offsetWidth/Height ignore transforms, so this is the resting size even mid-magnify.
    if (first) restSize = vertical ? first.offsetHeight : first.offsetWidth
    if (!reordering()) centers = itemEls.map((el) => (el ? middleOf(el, vertical) - origin : 0))
    const gapProperty = vertical ? 'rowGap' : 'columnGap'
    gap = parseFloat(getComputedStyle(root)[gapProperty]) || 0
  }

  // A finger or a pen has no hover, so it magnifies while it is down and sliding along the dock
  // (the dock's touch-action: none keeps the page from scrolling then), and settles when it
  // lifts. It has to travel this far first: a tap on an item is a tap, not a slide.
  const TOUCH_SLIDE = 8
  let touchStart: { x: number; y: number } | null = null
  let touchSliding = false

  function onPointerDown(event: PointerEvent) {
    if (event.pointerType !== 'touch' && event.pointerType !== 'pen') return
    touchStart = { x: event.clientX, y: event.clientY }
    touchSliding = false
  }

  function canMagnify(event?: PointerEvent): boolean {
    if (isDisabled() || !magnifyEnabled()) return false
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
    if (prefersReducedMotion()) return false
    if (event && (event.pointerType === 'touch' || event.pointerType === 'pen')) {
      if (!touchStart || !(event.buttons > 0 || event.pressure > 0)) return false
      if (!touchSliding)
        touchSliding =
          Math.hypot(event.clientX - touchStart.x, event.clientY - touchStart.y) >= TOUCH_SLIDE
      return touchSliding
    }
    return window.matchMedia('(hover: hover) and (pointer: fine)').matches
  }

  // Instant — stops live tracking and jumps straight to rest, no easing.
  // For when magnify becomes unavailable mid-frame (disabled toggled,
  // prefers-reduced-motion just turned on): pointerleave gets the smooth
  // spring settle below instead (settleToRest), same as the real Dock.
  function resetSizes() {
    if (rafId != null) {
      cancelAnimationFrame(rafId)
      rafId = null
      lastFrameTime = 0
    }
    pointer = null
    magnified = false
    setSpread(0)
    for (const el of itemEls) {
      if (!el) continue
      drawn.delete(el)
      clearStyles(el)
    }
  }

  // Smooth — the pointer left, but the effect is still "on": ease every
  // item back to rest through the same spring loop live tracking uses,
  // instead of cutting straight to resetSizes()'s instant snap.
  function settleToRest() {
    pointer = null
    for (const el of itemEls) if (el) Object.assign(drawnOf(el), { toScale: 1, toOffset: 0 })
    startLoop()
  }

  function onPointerMove(event: PointerEvent) {
    if (!canMagnify(event)) {
      // Only what it drew itself: with `magnify` off the items' styles are yours.
      if (magnified && event.pointerType !== 'touch' && event.pointerType !== 'pen') resetSizes()
      return
    }
    pointer = { x: event.clientX, y: event.clientY }
    if (aim()) startLoop()
  }

  // Where the pointer is while the dock follows it.
  let pointer: { x: number; y: number } | null = null
  /** An item is being dragged to another place (`v-draggable`), or still landing in it. */
  const reordering = () =>
    !!pointer && !!rootEl.value?.querySelector('[data-sortable-source], [data-sortable-settling]')

  /** Sets what each item heads for with the pointer where it is; false when there's nothing to. */
  function aim(): boolean {
    const root = rootEl.value
    if (!root || !pointer || centers.length === 0 || restSize === 0) return false
    const rootRect = root.getBoundingClientRect()
    const vertical = orientation() === 'vertical'
    const origin = (vertical ? rootRect.top : rootRect.left) + spread / 2
    let pointerPosition = (vertical ? pointer.y : pointer.x) - origin
    if (grows()) {
      // The layout itself has grown; map the pointer back onto the resting one.
      const spans = itemEls.map((el): [number, number] => {
        if (!el) return [0, 0]
        const rect = el.getBoundingClientRect()
        return vertical ? [rect.top, rect.bottom] : [rect.left, rect.right]
      })
      const firstStart = centers[0]! - restSize / 2
      pointerPosition =
        dockRestingPosition(vertical ? pointer.y : pointer.x, spans, restSize, gap) + firstStart
    }
    // Sizes are designed against baseSize; a shrunken dock magnifies in proportion.
    const ratio = restSize / baseSize()
    const falloff = { baseSize: restSize, maxSize: maxSize() * ratio, range: range() * ratio }
    const sizes = dockItemSizes(pointerPosition, centers, falloff)
    const offsets = grows() ? sizes.map(() => 0) : dockItemOffsets(sizes, centers, gap)
    const moving = reordering()
    itemEls.forEach((el, i) => {
      if (!el) return
      const item = drawnOf(el)
      let [size, offset] = [sizes[i]!, offsets[i]!]
      if (moving) {
        // Moved aside for one being dragged, it grows where it shows, not in the place it had.
        const at = middleOf(el, vertical) - origin
        size = dockItemSize(pointerPosition - at, falloff)
        offset = dockOffsetAt(at, centers, offsets)
      }
      item.toScale = size / restSize
      item.toOffset = offset
    })
    return true
  }

  function onPointerLeave(event?: PointerEvent) {
    // A finger or pen lifting settles the dock; a mouse click under a still pointer doesn't.
    if (event?.type === 'pointerup' && event.pointerType === 'mouse') return
    touchStart = null
    touchSliding = false
    if (magnified || rafId != null) settleToRest()
  }

  onMounted(() => {
    nextTick(measure)
  })
  watchResize(rootEl, () => measure())
  watch(
    () => toValue(itemCount),
    () => nextTick(measure),
  )
  watch(grows, () => {
    resetSizes()
    nextTick(measure)
  })
  // Clear sizes on prefers-reduced-motion toggle.
  useEventListener(
    () => ssrWindow()?.matchMedia('(prefers-reduced-motion: reduce)'),
    'change',
    resetSizes,
  )
  onScopeDispose(() => {
    if (rafId != null) cancelAnimationFrame(rafId)
  })

  return {
    setItemEl,
    onPointerDown,
    onPointerMove,
    onPointerLeave,
    touchSlid: () => touchSliding,
    remeasure: measure,
  }
}
