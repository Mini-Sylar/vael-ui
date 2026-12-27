import '../components/shared/scroll-fade.css'
import '../components/shared/tokens.css'
import '../motion/timing.css'
import { watchEffect } from 'vue'
import type { Directive, DirectiveBinding } from 'vue'
import { scrollMasked } from '../composables/dom'
// After the render, as vdom's `updated`: a `v-if` above stops this before a stale value is read.
const POST = { flush: 'post' } as const

export type ScrollMaskAxis = 'x' | 'y' | 'both'
export type ScrollMaskValue = boolean | ScrollMaskAxis | undefined

interface ScrollMaskState {
  observer: ResizeObserver
  /** Content can outgrow a fixed-size box without resizing it. */
  mutations: MutationObserver
  frame: number
  axis: ScrollMaskAxis
  onScroll?: () => void
}

const state = new WeakMap<HTMLElement, ScrollMaskState>()

const FADE_PROPERTIES = [
  '--fade-top-end',
  '--fade-bottom-start',
  '--fade-left-end',
  '--fade-right-start',
]

function supportsScrollTimeline() {
  // Scroll timelines without percentage ranges would leave the end fade stuck: go manual.
  return (
    typeof CSS !== 'undefined' &&
    CSS.supports('animation-timeline: scroll()') &&
    CSS.supports('animation-range: 0% 100%')
  )
}

function clamp01(value: number) {
  return Math.min(1, Math.max(0, value))
}

// Mirrors scroll-fade.css's keyframes: each fade goes over the first and last 40px of the scroll.
function applyManualFade(el: HTMLElement, axis: ScrollMaskAxis) {
  const fade = (start: string, end: string, scrolled: number, max: number) => {
    el.style.setProperty(start, `calc(var(--fade-size) * ${clamp01(scrolled / 40)})`)
    el.style.setProperty(end, `calc(100% - var(--fade-size) * ${clamp01((max - scrolled) / 40)})`)
  }
  if (axis !== 'x')
    fade('--fade-top-end', '--fade-bottom-start', el.scrollTop, el.scrollHeight - el.clientHeight)
  if (axis !== 'y')
    fade(
      '--fade-left-end',
      '--fade-right-start',
      Math.abs(el.scrollLeft),
      el.scrollWidth - el.clientWidth,
    )
}

type Modifiers = Partial<Record<string, boolean>> | undefined
// The value names the axis; failing that, a modifier (`v-scroll-mask.x`); failing that, `y`.
function resolveAxis(value: ScrollMaskValue, modifiers?: Modifiers): ScrollMaskAxis {
  if (value === 'x' || value === 'y' || value === 'both') return value
  return modifiers?.both ? 'both' : modifiers?.x ? 'x' : 'y'
}

// Content to scroll to is laid out: a child moved by a transform (a sliding highlight, a tab dragged
// out and settling back) doesn't make the box scroll or fade its edges mid-move, so each child is
// measured by its layout box and its own content, which its transform leaves alone. A positioned,
// aria-hidden decoration isn't content at all. Bare text, or a child with no box: the scroll width decides.
function overflowsX(el: HTMLElement): boolean {
  if (el.scrollWidth <= el.clientWidth) return false
  let start = Infinity
  let end = -Infinity
  for (const child of el.children as HTMLCollectionOf<HTMLElement>) {
    const width = child.offsetWidth
    // An SVG has no layout box to read, a display: contents child neither.
    if (width === undefined || (!width && getComputedStyle(child).display === 'contents'))
      return true
    if (!width || (child.ariaHidden === 'true' && getComputedStyle(child).position === 'absolute'))
      continue
    start = Math.min(start, child.offsetLeft)
    end = Math.max(end, child.offsetLeft + Math.max(width, child.scrollWidth))
  }
  if (start === Infinity) return !el.childElementCount
  const style = getComputedStyle(el)
  const padding = Number.parseFloat(style.paddingLeft) + Number.parseFloat(style.paddingRight)
  return end - start + padding > el.clientWidth + 0.5
}

// Only a box people can scroll hints at more. One that clips (`overflow: hidden`, say, for its
// rounded corners) is a scroll container too, so a pixel of overflow gave it a live fade over its
// last tenth: the bottom 1,500px of a tall list faded out, and every hover repainted that mask.
const scrolls = (value: string) => value === 'auto' || value === 'scroll'

function check(el: HTMLElement, axis: ScrollMaskAxis) {
  const style = getComputedStyle(el)
  if (axis !== 'x')
    el.classList.toggle(
      'scroll-fade',
      scrolls(style.overflowY) && el.scrollHeight > el.clientHeight,
    )
  // A row that shows its overflow until it has to scroll (Tabs, `data-scroll-fit`): visible counts.
  const scrollsX =
    scrolls(style.overflowX) ||
    (style.overflowX === 'visible' && el.hasAttribute('data-scroll-fit'))
  if (axis !== 'y') el.classList.toggle('scroll-fade-x', scrollsX && overflowsX(el))
  if (state.get(el)?.onScroll) {
    el.classList.toggle('scroll-fade-manual', true)
    applyManualFade(el, axis)
  }
}

// `.fixed`: every edge faded for good, whatever scrolls, for a box whose content you move yourself
// (a marquee, a wheel). CSS alone, so nothing is watched or measured.
function startFixed(el: HTMLElement, axis: ScrollMaskAxis) {
  if (state.has(el)) stop(el)
  el.classList.toggle('scroll-fade-fixed', true)
  el.classList.toggle('scroll-fade', axis !== 'x')
  el.classList.toggle('scroll-fade-x', axis !== 'y')
}

function apply(el: HTMLElement, value: ScrollMaskValue, modifiers?: Modifiers) {
  if (value === false) return stop(el)
  const axis = resolveAxis(value, modifiers)
  if (modifiers?.fixed) startFixed(el, axis)
  else start(el, axis)
}

function start(el: HTMLElement, axis: ScrollMaskAxis) {
  const existing = state.get(el)
  if (existing) {
    // Re-rendered with the same axis: the observers already follow its size and content.
    if (existing.axis === axis) return
    existing.axis = axis
    if (axis === 'x') scrollMasked.delete(el)
    else scrollMasked.add(el)
    check(el, axis)
    return
  }
  const observer = new ResizeObserver(() => check(el, entry.axis))
  // One check per frame, so a list that re-renders while scrolling adds no extra layout.
  const mutations = new MutationObserver((records) => {
    // New children are watched for size too.
    if (records.some((r) => r.type === 'childList' && r.target === el)) watchChildren()
    // vael-ui's sliding highlight (an aria-hidden, positioned decoration) moving changes nothing
    // that scrolls.
    // A held or settling Sortable writes its rows' translate every frame: transforms, not size.
    // One look per list per batch, however many rows moved.
    let held: Map<Element, boolean> | undefined
    const inHeldList = (target: Element) => {
      const list = target.closest?.('.ui-sortable')
      if (!list) return false
      let value = (held ??= new Map()).get(list)
      if (value === undefined) {
        value = list.hasAttribute('data-settling') || !!list.querySelector('[data-grabbed]')
        held.set(list, value)
      }
      return value
    }
    if (
      records.every(
        (r) =>
          (r.target as Element).classList?.contains('ui-indicator') ||
          (r.attributeName === 'style' && inHeldList(r.target as Element)),
      )
    )
      return
    if (entry.frame) return
    entry.frame = requestAnimationFrame(() => {
      entry.frame = 0
      check(el, entry.axis)
    })
  })
  const entry: ScrollMaskState = { observer, mutations, frame: 0, axis }
  if (!supportsScrollTimeline()) {
    entry.onScroll = () => applyManualFade(el, entry.axis)
    el.classList.add('scroll-fade-manual')
    el.addEventListener('scroll', entry.onScroll, { passive: true })
  }
  state.set(el, entry)
  if (axis !== 'x') scrollMasked.add(el)
  // No check here: the observer's first report runs it after layout, before paint, so a page of
  // masks costs no forced layout at mount.
  // Its children too: content that grows inside a box of a fixed size (a tree easing open) never
  // resizes the box itself, and this reports it before the frame paints.
  const watchChildren = () => {
    observer.disconnect()
    observer.observe(el)
    for (const child of el.children) observer.observe(child)
  }
  watchChildren()
  // Size changes come from new nodes, text, or a child's style, class or hidden.
  mutations.observe(el, {
    childList: true,
    subtree: true,
    characterData: true,
    attributeFilter: ['style', 'class', 'hidden'],
  })
}

// `keepLook`: the element is being unmounted, not unmasked. A leaving panel stays on screen for its
// exit, so its fade stays as it was until the element goes.
function stop(el: HTMLElement, keepLook = false) {
  const entry = state.get(el)
  if (entry) {
    entry.observer.disconnect()
    entry.mutations.disconnect()
    cancelAnimationFrame(entry.frame)
    if (entry.onScroll) {
      el.removeEventListener('scroll', entry.onScroll)
      if (!keepLook) for (const property of FADE_PROPERTIES) el.style.removeProperty(property)
    }
  }
  state.delete(el)
  scrollMasked.delete(el)
  if (keepLook) return
  el.classList.remove('scroll-fade', 'scroll-fade-x', 'scroll-fade-manual', 'scroll-fade-fixed')
}

export const vScrollMask: Directive<HTMLElement, ScrollMaskValue> = {
  mounted(el, binding) {
    if (binding.value !== false) apply(el, binding.value, binding.modifiers)
  },
  updated(el, binding) {
    apply(el, binding.value, binding.modifiers)
  },
  unmounted(el) {
    stop(el, true)
  },
}

export function vScrollMaskVapor(el: HTMLElement, binding: DirectiveBinding<ScrollMaskValue>): void
export function vScrollMaskVapor(
  el: HTMLElement,
  value?: () => ScrollMaskValue,
  argument?: string | (() => string),
  modifiers?: Modifiers,
): () => void
export function vScrollMaskVapor(
  el: HTMLElement,
  value?: (() => ScrollMaskValue) | DirectiveBinding<ScrollMaskValue>,
  _argument?: string | (() => string),
  modifiers?: Modifiers,
): (() => void) | void {
  // No value (`v-x.mod`): Vapor passes `undefined` and the modifiers apart.
  const picked = typeof value === 'object' && value ? value.modifiers : modifiers
  let current: ScrollMaskValue
  watchEffect(() => {
    current = typeof value === 'function' ? value() : value?.value
    apply(el, current, picked)
  }, POST)
  if (!picked?.fixed) return () => stop(el, true)
  // Vue writes the whole class anew when a class of yours changes. vdom's `updated` puts ours back.
  const classes = new MutationObserver(() => current !== false && apply(el, current, picked))
  classes.observe(el, { attributeFilter: ['class'] })
  return () => {
    classes.disconnect()
    stop(el, true)
  }
}
