// Scroll progress as a ref, from 0 to 1: the page's, or an element's way through the viewport (or a
// scrolling container). Feed it to `v-animate`'s `progress` as a getter and the scroll never
// re-renders your component.
import { customRef, onScopeDispose, shallowRef, toValue, watch, watchPostEffect } from 'vue'
import type { MaybeRefOrGetter, Ref } from 'vue'
import { noteRead } from './scrollSource'
import type { ScrollSource } from './scrollSource'
import { createVelocityTracker } from './velocity'

type Target = MaybeRefOrGetter<Element | null | undefined>

export interface ScrollProgressOptions {
  /** A scrolling element to measure in, instead of the page. */
  container?: Target
  /** @default 'y' */
  axis?: 'x' | 'y'
  /**
   * Where it starts and ends, each a `'<target edge> <container edge>'` pair: `start`, `center`,
   * `end`, a share (`0.25`), px or %. `'start end'` is the target's start meeting the container's
   * end. With a target, default `['start end', 'end start']`: from entering to having left.
   */
  offset?: [string, string]
}

const EDGES: Record<string, number> = { start: 0, center: 0.5, end: 1 }

// One edge, in px from the start of something `size` long.
function edge(word: string, size: number): number {
  if (word in EDGES) return EDGES[word]! * size
  if (word.endsWith('px')) return Number.parseFloat(word)
  if (word.endsWith('%')) return (Number.parseFloat(word) / 100) * size
  return Number.parseFloat(word) * size || 0
}

// Content that grows or shrinks moves the ends without a scroll, as rows loading in do. Rows added
// to a box that keeps its size don't resize anything, so new children are watched too.
function watchContent(root: Element, extra: Element | null | undefined, schedule: () => void) {
  const sizes = new ResizeObserver(schedule)
  const observe = () => {
    for (const node of [root, ...root.children, extra]) if (node) sizes.observe(node)
    schedule()
  }
  const children = new MutationObserver(observe)
  children.observe(root, { childList: true })
  observe()
  return () => {
    sizes.disconnect()
    children.disconnect()
  }
}

const scrollerOf = (box: Element | null) =>
  box ?? document.scrollingElement ?? document.documentElement
const isRtl = (scroller: Element) => getComputedStyle(scroller).direction === 'rtl'
/** How far it has scrolled from its start: right to left, `scrollLeft` counts down from 0. */
const scrolledFrom = (scroller: Element, vertical: boolean) =>
  vertical ? scroller.scrollTop : isRtl(scroller) ? -scroller.scrollLeft : scroller.scrollLeft

/** `run` with `source`'s value, from once it's on the page. Any sooner there's no element to measure,
 * and the first render would differ from the server's. */
function onceShown<T>(source: () => T, run: (now: T) => void) {
  const shown = shallowRef(false)
  watchPostEffect(() => void (shown.value = true))
  watch(
    () => [shown.value, source()] as const,
    ([on, now]) => on && run(now),
    { flush: 'post' },
  )
}

// One frame for every instance: all of them measure before any of them writes, so the page lays
// out once however many elements follow the scroll.
const pending = new Set<() => () => void>()
let frame = 0
function flush() {
  frame = 0
  // Emptied first: one queued while this frame runs waits for the next.
  const measures = [...pending]
  pending.clear()
  const writes = measures.map((measure) => measure())
  for (const write of writes) write()
}
function queue(measure: () => () => void) {
  pending.add(measure)
  frame ||= requestAnimationFrame(flush)
}

/**
 * The scroll position, from 0 to 1. With no target: the page (or `container`) from top to bottom.
 * With a target: its way through the viewport, by `offset`.
 */
export function useScrollProgress(
  target?: Target,
  options: ScrollProgressOptions = {},
): Readonly<Ref<number>> {
  let at = 0
  let range: ReturnType<ScrollSource['range']>
  const followers = new Set<() => void>()
  const source: ScrollSource = {
    value: () => at,
    range: () => range,
    onRange(run) {
      followers.add(run)
      return () => followers.delete(run)
    },
  }
  let changed!: () => void
  const progress = customRef<number>((track, trigger) => {
    changed = trigger
    return {
      get() {
        track()
        noteRead(source)
        return at
      },
      set() {},
    }
  })
  if (typeof window === 'undefined') return progress
  const vertical = options.axis !== 'x'

  function measure() {
    const box = toValue(options.container) ?? null
    const scroller = scrollerOf(box)
    const scroll = scrolledFrom(scroller, vertical)
    const view = box
      ? vertical
        ? box.clientHeight
        : box.clientWidth
      : vertical
        ? window.innerHeight
        : window.innerWidth
    const el = toValue(target)
    let from: number
    let to: number
    if (!el) {
      from = 0
      to = (vertical ? scroller.scrollHeight : scroller.scrollWidth) - view
    } else {
      const rect = el.getBoundingClientRect()
      const origin = box?.getBoundingClientRect()
      // Where the target starts, from the scroller's start edge (inside its border).
      const left = (origin?.left ?? 0) + (box?.clientLeft ?? 0)
      const start =
        scroll +
        (vertical
          ? rect.top - (origin?.top ?? 0) - (box?.clientTop ?? 0)
          : isRtl(scroller)
            ? left + view - rect.right
            : rect.left - left)
      const size = vertical ? rect.height : rect.width
      const [first, last] = options.offset ?? ['start end', 'end start']
      const at = (pair: string) => {
        const [mine = 'start', theirs = 'start'] = pair.trim().split(/\s+/)
        return start + edge(mine, size) - edge(theirs, view)
      }
      from = at(first)
      to = at(last)
    }
    const span = to - from
    const next = span ? Math.min(1, Math.max(0, (scroll - from) / span)) : scroll >= to ? 1 : 0
    const scrolls = vertical
      ? scroller.scrollHeight > scroller.clientHeight
      : scroller.scrollWidth > scroller.clientWidth
    return () => {
      const before = range
      range = scrolls && span > 0 ? { scroller, axis: vertical ? 'y' : 'x', from, to } : undefined
      const moved = (key: 'from' | 'to') => Math.abs((before?.[key] ?? 1e9) - (range?.[key] ?? 1e9))
      if (before?.scroller !== range?.scroller || moved('from') > 0.1 || moved('to') > 0.1)
        for (const run of followers) run()
      else range = before
      if (Object.is(at, next)) return
      at = next
      changed()
    }
  }
  const schedule = () => queue(measure)

  let stop: (() => void) | undefined
  onceShown(
    () => [toValue(target), toValue(options.container)] as const,
    ([el, box]) => {
      stop?.()
      const source: EventTarget = box ?? window
      source.addEventListener('scroll', schedule, { passive: true })
      window.addEventListener('resize', schedule, { passive: true })
      const unwatch = watchContent(box ?? document.body, el, schedule)
      stop = () => {
        source.removeEventListener('scroll', schedule)
        window.removeEventListener('resize', schedule)
        unwatch()
      }
      measure()()
    },
  )
  onScopeDispose(() => {
    stop?.()
    pending.delete(measure)
  })
  return progress
}

/**
 * How far it can scroll, in px: the page, or a scrolling `container`, along `axis`. It follows the
 * content growing or shrinking, as rows loading in.
 */
export function useScrollLength(
  container?: Target,
  options: { axis?: 'x' | 'y' } = {},
): Readonly<Ref<number>> {
  const length = shallowRef(0)
  if (typeof window === 'undefined') return length
  const vertical = options.axis !== 'x'
  let frame = 0
  function measure() {
    frame = 0
    const box = toValue(container) ?? null
    const scroller = scrollerOf(box)
    length.value = Math.max(
      0,
      vertical
        ? scroller.scrollHeight - (box ? box.clientHeight : window.innerHeight)
        : scroller.scrollWidth - (box ? box.clientWidth : window.innerWidth),
    )
  }
  const schedule = () => (frame ||= requestAnimationFrame(measure))
  let stop: (() => void) | undefined
  onceShown(
    () => toValue(container),
    (box) => {
      stop?.()
      window.addEventListener('resize', schedule, { passive: true })
      const unwatch = watchContent(box ?? document.body, undefined, schedule)
      stop = () => {
        window.removeEventListener('resize', schedule)
        unwatch()
      }
      measure()
    },
  )
  onScopeDispose(() => {
    stop?.()
    if (frame) cancelAnimationFrame(frame)
  })
  return length
}

/**
 * How fast it scrolls, in px per second: the page, or a scrolling `container`, along `axis`.
 * Positive toward the end, negative back; it settles to 0 once the scroll stops.
 */
export function useScrollVelocity(
  container?: Target,
  options: { axis?: 'x' | 'y' } = {},
): Readonly<Ref<number>> {
  const velocity = shallowRef(0)
  if (typeof window === 'undefined') return velocity
  const vertical = options.axis !== 'x'
  const tracker = createVelocityTracker()
  let frame = 0
  const position = () => scrolledFrom(scrollerOf(toValue(container) ?? null), vertical)
  // Read once a frame while it moves; with no new scroll the tracker's line goes flat, so it ends at 0.
  function read() {
    const next = Math.round(tracker.velocity() * 1000)
    velocity.value = next
    frame = next ? requestAnimationFrame(read) : 0
  }
  function onScroll() {
    tracker.add(position())
    frame ||= requestAnimationFrame(read)
  }
  let stop: (() => void) | undefined
  watch(
    () => toValue(container),
    (box) => {
      stop?.()
      const source: EventTarget = box ?? window
      tracker.reset(position())
      source.addEventListener('scroll', onScroll, { passive: true })
      stop = () => source.removeEventListener('scroll', onScroll)
    },
    { immediate: true, flush: 'post' },
  )
  onScopeDispose(() => {
    stop?.()
    if (frame) cancelAnimationFrame(frame)
  })
  return velocity
}
