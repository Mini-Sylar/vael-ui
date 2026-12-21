import '../components/shared/truncate.css'
import { watchEffect } from 'vue'
import type { Directive, DirectiveBinding } from 'vue'
import { prefersReducedMotion } from '../composables/dom'
import { focusIsFromKeyboard } from '../composables/useFocusVisible'
import { motionOffAt } from '../motion/styleHolder'
import { TOOLTIP_ATTR, tooltipTargetListeners, tooltipTargets } from './vTooltip'
// After the render, as vdom's `updated`: a `v-if` above stops this before a stale value is read.
const POST = { flush: 'post' } as const

export interface TruncateOptions {
  /** `.middle`: how many characters stay after the ellipsis. Default: a file's extension and the 4
   * characters before it, or the last 8. */
  tail?: number
  /** `.marquee`: px per second (default 60; `--ui-truncate-speed`). It never goes faster: text
   * that would take more than 4 seconds shows in the tooltip instead. */
  speed?: number
  /** `.marquee`: seconds before the slide starts (default 0.8; `--ui-truncate-delay`). */
  delay?: number
  /** `.marquee`: how far an edge fades where text is cut off: a CSS length (default `1em`;
   * `--ui-truncate-fade`). */
  fade?: string
}

/** Options, `tail` as a number, or `false` to turn it off. */
export type TruncateValue = TruncateOptions | number | boolean | null | undefined

interface Slide {
  frame: number
  /** How far the text has moved from home, in px. */
  at: number
  distance: number
  /** The travel over which the ellipsis gives way to the text. */
  blend: number
  /** Where the tail sits at rest, from the end edge. */
  rest: number
  /** The widths of the ellipsis and of the tail. */
  dots: number
  tail: number
  fade: number
  /** -1 in right-to-left, where scrolling toward the end counts down. */
  sign: number
  back: boolean
  /** What the last frame wrote, by name. */
  drawn: Record<string, string>
}

type Modifiers = Partial<Record<string, boolean>> | undefined

interface State {
  host: HTMLElement
  text: HTMLElement
  middle: boolean
  marquee: boolean
  tooltip: boolean
  options: TruncateOptions
  resize: ResizeObserver
  mutations: MutationObserver
  selection?: MutationObserver
  control: HTMLElement
  timer: ReturnType<typeof setTimeout> | undefined
  /** The slide to the end and the glide home. */
  slide?: Slide
  /** The box and text the slide was measured against. */
  measured?: { width: number; text: string }
  hover: boolean
  focus: boolean
  /** The box's size when its tail was last placed. */
  size?: { width: number; height: number }
  /** The tail and its width as last set, to put back if a style binding wipes them. */
  tail?: { text: string; width: string; shift: string }
  off: () => void
}

const states = new WeakMap<HTMLElement, State>()
let segmenter: Intl.Segmenter | undefined

const graphemes = (text: string) =>
  [...(segmenter ??= new Intl.Segmenter()).segment(text)].map((part) => part.segment)

/** The tail kept for `.middle`: an extension and 4 characters before it, or the last 8. */
export function truncateTail(text: string, keep?: number): string {
  const chars = graphemes(text)
  if (keep !== undefined) return chars.slice(-Math.max(1, keep)).join('')
  const dot = text.lastIndexOf('.')
  const extension = dot > 0 ? text.slice(dot) : ''
  const named = extension.length >= 2 && extension.length <= 6 && !/\s/.test(extension)
  return chars.slice(-(named ? graphemes(extension).length + 4 : 8)).join('')
}

function options(value: TruncateValue): TruncateOptions {
  if (typeof value === 'number') return { tail: value }
  return value && typeof value === 'object' ? value : {}
}

// The element whose text truncates. On a Button, its label: the button keeps its icons and padding.
// On an AnimatedText, its current value (the last, while the old one leaves): that box clips.
const textOf = (host: HTMLElement) =>
  host.querySelector<HTMLElement>(':scope .ui-button-label') ??
  [...host.querySelectorAll<HTMLElement>(':scope > .ui-animated-text-value')].pop() ??
  host

// The text node and offset at UTF-16 offset `at` of the element's text. Vue's empty anchors and
// any split text nodes are counted through.
function pointAt(el: HTMLElement, at: number): [Text, number] | null {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  let seen = 0
  let last: Text | null = null
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    if (node.length && seen + node.length >= at) return [node, at - seen]
    seen += node.length
    if (node.length) last = node
  }
  return last ? [last, last.length] : null
}

// The box of the element's text between UTF-16 offsets. One Range is reused, and let go of after:
// WebKit updates every live Range on each DOM change, which made each probe write 100x slower.
let shared: Range | undefined
function textRect(el: HTMLElement, from: number, to: number): DOMRect | null {
  // The start belongs to the node it opens: just past one node's end is the next one's 0.
  const start = pointAt(el, from + 1)
  const end = pointAt(el, to)
  if (!start || !end) return null
  const range = (shared ??= document.createRange())
  range.setStart(start[0], Math.max(0, start[1] - 1))
  range.setEnd(end[0], end[1])
  const rect = range.getBoundingClientRect()
  range.setStart(document, 0)
  range.collapse(true)
  return rect
}

// Measured in the page, not on a canvas: a canvas resolves `system-ui` to another font. One hidden,
// contained box takes every text at once, so a list lays out once a round, not once a row.
interface Probe {
  font: string
  texts: string[]
}
let probeHost: HTMLElement | undefined
function measure(probes: Probe[]): number[][] {
  if (!probeHost?.isConnected) {
    probeHost = document.createElement('div')
    probeHost.setAttribute('aria-hidden', 'true')
    probeHost.style.cssText =
      'position:fixed;inset:0 auto auto 0;inline-size:0;block-size:0;overflow:hidden;visibility:hidden;contain:strict;white-space:pre;pointer-events:none'
    document.body.append(probeHost)
  }
  // Elements in one font share a group.
  const groups = new Map<string, HTMLElement>()
  const spans = probes.map(({ font, texts }) => {
    let group = groups.get(font)
    if (!group) {
      groups.set(font, (group = document.createElement('div')))
      group.style.cssText = font
    }
    return texts.map((text) => {
      const span = document.createElement('span')
      span.style.position = 'absolute'
      span.textContent = text
      group.append(span)
      return span
    })
  })
  probeHost.replaceChildren(...groups.values())
  const widths = spans.map((list) => list.map((span) => span.getBoundingClientRect().width))
  probeHost.replaceChildren()
  return widths
}

// The probe's font, as CSS: elements that share one share a group in the probe.
function fontOf(style: CSSStyleDeclaration): string {
  return `font:${style.font};letter-spacing:${style.letterSpacing};font-feature-settings:${style.fontFeatureSettings};text-transform:${style.textTransform}`
}

const ellipsisWidths = new Map<string, number>()
function ellipsisWidth(font: string): number {
  let width = ellipsisWidths.get(font)
  if (width === undefined)
    ellipsisWidths.set(font, (width = measure([{ font, texts: ['…'] }])[0]![0]!))
  return width
}

// WebKit cuts a Range's box off at an ellipsis, and rounds it to whole pixels. Asked once, of a box
// in the page's own font; there, text is measured with the ellipsis off, or in a probe.
let clips: boolean | undefined
function rangesClip(): boolean {
  if (clips === undefined) {
    const el = document.createElement('div')
    el.style.cssText =
      'position:fixed;visibility:hidden;inline-size:2em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis'
    el.textContent = 'mmmmmmmm'
    document.body.append(el)
    // The last letters, all past the ellipsis: WebKit measures them as nothing.
    const range = document.createRange()
    range.setStart(el.firstChild!, 6)
    range.setEnd(el.firstChild!, 8)
    clips = range.getBoundingClientRect().width < 1
    el.remove()
  }
  return clips
}

function unclipped<T>(el: HTMLElement, measure: () => T): T {
  if (!rangesClip()) return measure()
  const was = el.style.textOverflow
  el.style.textOverflow = 'clip'
  try {
    return measure()
  } finally {
    el.style.textOverflow = was
  }
}

// Whether the text is wider than its box, measured without the tail's room.
function overflows(state: State): boolean {
  const el = state.text
  const tail = el.getAttribute(TAIL)
  if (tail !== null) el.removeAttribute(TAIL)
  const over = el.scrollWidth > el.clientWidth + 0.5
  if (tail !== null) el.setAttribute(TAIL, tail)
  return over
}

const TAIL = 'data-ui-truncate-tail'
function clearTail(state: State) {
  const el = state.text
  state.tail = undefined
  el.removeAttribute(TAIL)
  el.style.removeProperty('--ui-truncate-tail-width')
  el.style.removeProperty('--ui-truncate-shift')
}

// What placing a tail reads. It returns what writes the tail (or clears it), or, where ranges clip,
// texts for the probe and what to do with their widths, which can ask the probe again.
type Read = (() => void) | (Probe & { finish: (widths: number[]) => Read })
function readTail(state: State): Read {
  const el = state.text
  const text = el.textContent ?? ''
  if (!state.middle || !text || !overflows(state)) return () => clearTail(state)
  const tail = truncateTail(text, state.options.tail)
  const style = getComputedStyle(el)
  const rtl = style.direction === 'rtl'
  const box = el.getBoundingClientRect()
  const look: Look = {
    box,
    rtl,
    font: fontOf(style),
    padStart: Number.parseFloat(rtl ? style.paddingRight : style.paddingLeft),
    inner: el.clientWidth,
  }
  // One font and no collapsed spaces: the probe draws plain text as the element does.
  if (rangesClip() && !el.firstElementChild && !/\s\s|[\n\t]/.test(text))
    return {
      font: look.font,
      texts: [tail],
      finish: ([width]) => readHead(state, look, tail, width!, true),
    }
  const width = unclipped(
    el,
    () => textRect(el, text.length - tail.length, text.length)?.width ?? 0,
  )
  return readHead(state, look, tail, width)
}

interface Look {
  box: DOMRect
  rtl: boolean
  font: string
  padStart: number
  inner: number
}

function readHead(state: State, look: Look, tail: string, width: number, plain = false): Read {
  const el = state.text
  const text = el.textContent ?? ''
  const { box, rtl, padStart } = look
  // A tail that takes most of the box leaves too little head to read: the plain end ellipsis.
  if (!width || width > box.width * 0.6) return () => clearTail(state)
  // The browser drops whole characters before its ellipsis, leaving up to one character's room.
  const contentStart = rtl ? box.right - padStart : box.left + padStart
  const room = look.inner - padStart - width - ellipsisWidth(look.font)
  const write = (head: number) => {
    const placed = { text: tail, width: `${width}px`, shift: `${Math.max(0, room - head)}px` }
    return () => {
      state.tail = placed
      el.style.setProperty('--ui-truncate-tail-width', placed.width)
      el.style.setProperty('--ui-truncate-shift', placed.shift)
      el.setAttribute(TAIL, tail)
    }
  }
  if (!plain) return write(unclipped(el, () => headEnd(el, text, contentStart, room, rtl).width))
  const found = headEnd(el, text, contentStart, room, rtl)
  // WebKit rounds ranges to whole pixels: the probe settles the last character either way.
  const counts = [found.count - 1, found.count, found.count + 1, found.count + 2].filter(
    (count) => count >= 0 && count <= found.bounds.length,
  )
  return {
    font: look.font,
    texts: counts.map((count) => text.slice(0, found.bounds[count - 1] ?? 0)),
    finish: (reach) => {
      const fits = reach.filter((value) => value <= room)
      // The head is among them when the first fits and the last doesn't, or is the whole text.
      const among =
        fits.length > 0 && (fits.length < reach.length || counts.at(-1) === found.bounds.length)
      return write(
        among
          ? fits.at(-1)!
          : unclipped(el, () => headEnd(el, text, contentStart, room, rtl).width),
      )
    },
  }
}

// Places the tails of several elements: every read first, then every write. One at a time, each
// read laid out the page again after the last one's write, on every row of a long list.
function placeTails(list: Iterable<State>) {
  const live = [...list].filter((state) => !state.slide && state.text.isConnected)
  // Measured without the tails' room: taken off all at once, then each write puts its own back.
  for (const state of live) state.text.removeAttribute(TAIL)
  for (const state of live) {
    const { width, height } = state.text.getBoundingClientRect()
    state.size = { width, height }
  }
  let reads = live.map(readTail)
  // Every element's texts go to the probe together: one layout a round, however many there are.
  while (reads.some((read) => typeof read !== 'function')) {
    const widths = measure(reads.filter((read) => typeof read !== 'function'))
    let next = 0
    reads = reads.map((read) => (typeof read === 'function' ? read : read.finish(widths[next++]!)))
  }
  for (const write of reads) if (typeof write === 'function') write()
}
const placeTail = (state: State) => placeTails([state])

// How far the visible head reaches from the content's start: the end of the last whole character
// that fits in `room`, as the browser keeps them. Binary search over character boundaries.
function headEnd(el: HTMLElement, text: string, start: number, room: number, rtl: boolean) {
  const bounds: number[] = []
  let at = 0
  for (const char of graphemes(text)) bounds.push((at += char.length))
  const reach = (end: number) => {
    const rect = textRect(el, 0, end)
    if (!rect) return Infinity
    return rtl ? start - rect.left : rect.right - start
  }
  let low = 0
  let high = bounds.length - 1
  let width = 0
  let count = 0
  while (low <= high) {
    const mid = (low + high) >> 1
    const reached = reach(bounds[mid]!)
    if (reached <= room) {
      width = reached
      count = mid + 1
      low = mid + 1
    } else high = mid - 1
  }
  return { width, count, bounds }
}

function readNumber(style: CSSStyleDeclaration, name: string, fallback: number) {
  const value = Number.parseFloat(style.getPropertyValue(name))
  return Number.isFinite(value) ? value : fallback
}

const FADE_START = '--ui-truncate-fade-start'
const FADE_END = '--ui-truncate-fade-end'
const PUSH = '--ui-truncate-push'
const CUT = '--ui-truncate-cut'
const SHOWN = '--ui-truncate-shown'
const DOTS = '--ui-truncate-dots'
const COLOR = '--ui-truncate-color'
const RUN = 'data-ui-truncate-run'
const RUN_MODE = 'mode'
const BACK_MS = 300
// The ellipsis fading into the text behind it, before the text moves.
const BLEND_MS = 180
// The same stretch as a length of the path, so the way home eases through it too.
const BLEND_PX = 12

const held = (state: State) => state.hover || state.focus
const delayOf = (state: State) =>
  (state.options.delay ?? readNumber(getComputedStyle(state.text), '--ui-truncate-delay', 0.8)) *
  1000
const easeOut = (t: number) => 1 - (1 - t) ** 3
// Whole device pixels: a half pixel redraws every letter in another shape, which reads as jitter.
const snap = (px: number) => Math.round(px * devicePixelRatio) / devicePixelRatio

// A slide never hurries: one that can't cross at its own speed within this shows the tooltip.
const SLIDE_MAX_S = 4
const speedOf = (state: State) =>
  state.options.speed ?? readNumber(getComputedStyle(state.text), '--ui-truncate-speed', 60)
// How much of the text is cut off, in px, measured without the tail's room.
function hiddenWidth(state: State): number {
  const el = state.text
  const tail = el.getAttribute(TAIL)
  if (tail !== null) el.removeAttribute(TAIL)
  const hidden = el.scrollWidth - el.clientWidth
  if (tail !== null) el.setAttribute(TAIL, tail)
  return hidden > 0.5 ? hidden : 0
}
const slidable = (state: State, hidden: number) =>
  !prefersReducedMotion() && !motionOffAt(state.text) && hidden <= speedOf(state) * SLIDE_MAX_S

// Whether a slide may play now: it doesn't fit, motion is on, it can go at its own speed, and
// it's on screen.
function canRun(state: State): boolean {
  const el = state.text
  if (state.slide || !el.isConnected) return false
  const hidden = hiddenWidth(state)
  if (!hidden || !slidable(state, hidden)) return false
  const rect = el.getBoundingClientRect()
  return rect.bottom > 0 && rect.top < innerHeight && rect.width > 0
}

// Writes only what changed since the last frame, without reading the DOM back.
function set(el: HTMLElement, slide: Slide, name: string, value: string) {
  if (slide.drawn[name] === value) return
  slide.drawn[name] = value
  if (name === RUN_MODE) el.setAttribute(RUN, value)
  else el.style.setProperty(name, value)
}

// Draws the path at `at`. Up to `blend` the text holds still while the ellipsis and tail fade out
// and the text they covered fades in; past it the text slides, clipped, its edges faded.
function draw(state: State, slide: Slide, at: number) {
  const el = state.text
  slide.at = at
  const blend = Math.min(1, at / slide.blend)
  const moved = snap(Math.max(0, at - slide.blend))
  // The fading text is painted through a gradient, which a scrolled box doesn't repaint.
  set(el, slide, RUN_MODE, blend < 1 ? 'blend' : 'slide')
  if (slide.drawn.scroll !== String(moved)) {
    slide.drawn.scroll = String(moved)
    el.scrollLeft = moved * slide.sign
  }
  set(el, slide, SHOWN, `${blend * 100}%`)
  set(el, slide, DOTS, String(1 - blend))
  set(el, slide, FADE_START, `${Math.min(slide.fade, moved)}px`)
  set(el, slide, FADE_END, `${Math.min(slide.fade, slide.distance - moved) * blend}px`)
}

// Starts the slide: the text moves until its end meets the box's end, and rests there.
function runPass(state: State) {
  if (!canRun(state)) return
  const el = state.text
  if (state.options.fade) el.style.setProperty('--ui-truncate-fade', state.options.fade)
  // Measured at rest: where the browser put its ellipsis, so the first frame draws the same.
  const style = getComputedStyle(el)
  const rtl = style.direction === 'rtl'
  const dots = ellipsisWidth(fontOf(style))
  const tail = state.tail ? Number.parseFloat(state.tail.width) : 0
  let rest = state.tail ? Number.parseFloat(state.tail.shift) : 0
  if (!state.tail) {
    const box = el.getBoundingClientRect()
    const padStart = Number.parseFloat(rtl ? style.paddingRight : style.paddingLeft)
    const padEnd = Number.parseFloat(rtl ? style.paddingLeft : style.paddingRight)
    const start = rtl ? box.right - padStart : box.left + padStart
    const room = el.clientWidth - padStart - padEnd - dots
    const head = unclipped(el, () => headEnd(el, el.textContent ?? '', start, room, rtl).width)
    rest = el.clientWidth - padStart - head - dots
  }
  // The fade as px: a registered length resolves `1em` against this element's font.
  el.style.setProperty(FADE_START, style.getPropertyValue('--ui-truncate-fade').trim() || '1em')
  const fade = readNumber(getComputedStyle(el), FADE_START, 0)
  const slide: Slide = {
    frame: 0,
    at: 0,
    distance: 0,
    blend: BLEND_PX,
    rest,
    dots,
    tail,
    fade,
    sign: rtl ? -1 : 1,
    back: false,
    drawn: {},
  }
  state.slide = slide
  // The crossfade paints the text in one colour: the shown text's own, such as a dimmed inner span.
  const ink = textColor(el)
  if (ink && ink !== style.color) el.style.setProperty(COLOR, ink)
  // Where the ellipsis begins: the text is drawn whole up to it, and fades in past it.
  set(el, slide, CUT, `${el.clientWidth - rest - tail - dots}px`)
  set(el, slide, PUSH, `${rest}px`)
  draw(state, slide, 0)
  // Measured running: the end padding for the tail is gone, so the text has the whole box.
  slide.distance = el.scrollWidth - el.clientWidth
  if (slide.distance < 1) return settle(state)
  state.measured = { width: el.getBoundingClientRect().width, text: el.textContent ?? '' }
  const speed = speedOf(state)
  // Never longer than 4 seconds: hover counts as starting it, and WCAG allows 5 without a pause.
  const ms = Math.min(slide.distance / Math.max(1, speed), SLIDE_MAX_S) * 1000
  let began: number | undefined
  const step = (now: number) => {
    const time = now - (began ??= now)
    const t = Math.min(1, Math.max(0, time - BLEND_MS) / ms)
    draw(state, slide, slide.blend * Math.min(1, time / BLEND_MS) + slide.distance * t)
    if (t < 1) return void (slide.frame = requestAnimationFrame(step))
    slide.frame = 0
    if (held(state)) return
    // Nothing holds it there (a tap selected it): it rests as long as it waited, then goes home.
    state.timer = setTimeout(() => {
      state.timer = undefined
      if (!held(state)) goBack(state)
    }, delayOf(state))
  }
  slide.frame = requestAnimationFrame(step)
}

// The colour of the first text the element shows, which may sit in a child with its own colour.
function textColor(el: HTMLElement): string | undefined {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode())
    if (node.textContent?.trim()) {
      const parent = node.parentElement
      return parent && parent !== el ? getComputedStyle(parent).color : undefined
    }
  return undefined
}

// The same path backwards, from wherever it is: the text slides home and the ellipsis fades back.
function goBack(state: State) {
  const slide = state.slide
  if (!slide || slide.back) return
  cancelAnimationFrame(slide.frame)
  slide.back = true
  const from = slide.at
  let began: number | undefined
  const step = (now: number) => {
    const t = Math.min(1, (now - (began ??= now)) / BACK_MS)
    draw(state, slide, from * (1 - easeOut(t)))
    if (t < 1) slide.frame = requestAnimationFrame(step)
    else settle(state)
  }
  slide.frame = requestAnimationFrame(step)
}

// Ends any slide now and puts the ellipsis back.
function settle(state: State) {
  const el = state.text
  if (state.slide) cancelAnimationFrame(state.slide.frame)
  if (state.slide) el.scrollLeft = 0
  state.slide = state.measured = undefined
  for (const name of [FADE_START, FADE_END, PUSH, CUT, SHOWN, DOTS, COLOR])
    el.style.removeProperty(name)
  el.removeAttribute(RUN)
  placeTail(state)
}

function schedule(state: State) {
  if ((state.slide && !state.slide.back) || state.timer !== undefined) return
  state.timer = setTimeout(() => {
    state.timer = undefined
    runPass(state)
  }, delayOf(state))
}

function cancel(state: State) {
  clearTimeout(state.timer)
  state.timer = undefined
}

// Whoever held it let go: a slide that hasn't started doesn't, and one that has goes home.
function release(state: State) {
  if (held(state)) return
  cancel(state)
  goBack(state)
}

// What a person points at, focuses or selects: the control around the text, or the text itself.
const CONTROL =
  'button, a[href], [role="tab"], [role="option"], [role="menuitem"], [role="treeitem"], [tabindex]'
const SELECTED = ['aria-selected', 'aria-current', 'aria-pressed']
const isOn = (el: Element) =>
  SELECTED.some((name) => {
    const value = el.getAttribute(name)
    return value !== null && value !== 'false'
  })

function listen(state: State): () => void {
  const control = state.control
  const enter = (event: PointerEvent) => {
    if (event.pointerType === 'touch') return
    state.hover = true
    schedule(state)
  }
  const leave = () => {
    state.hover = false
    release(state)
  }
  const focus = () => {
    if (!focusIsFromKeyboard()) return
    state.focus = true
    schedule(state)
  }
  const blur = () => {
    state.focus = false
    release(state)
  }
  control.addEventListener('pointerenter', enter)
  control.addEventListener('pointerleave', leave)
  control.addEventListener('focusin', focus)
  control.addEventListener('focusout', blur)
  // A control that becomes selected, current or pressed shows its end once: how a tap reveals it
  // on a phone.
  let wasOn = isOn(control)
  state.selection = new MutationObserver(() => {
    const on = isOn(control)
    if (on && !wasOn) schedule(state)
    wasOn = on
  })
  state.selection.observe(control, { attributes: true, attributeFilter: SELECTED })
  return () => {
    control.removeEventListener('pointerenter', enter)
    control.removeEventListener('pointerleave', leave)
    control.removeEventListener('focusin', focus)
    control.removeEventListener('focusout', blur)
    state.selection?.disconnect()
  }
}

// Cut text shows whole in the shared tooltip, on hover or keyboard focus: with `.tooltip`, and for
// a marquee that can't slide at its own speed. Decided as it's reached,
// from one listener for the page, so nothing is measured until someone points at it.
const shown = new WeakSet<HTMLElement>()
let warnedHost = false
let revealing = false
function wantsTooltip(state: State): boolean {
  const hidden = hiddenWidth(state)
  return !!hidden && (state.marquee ? !slidable(state, hidden) : state.tooltip)
}
function unshow(target: HTMLElement) {
  if (!shown.delete(target)) return
  target.removeAttribute(TOOLTIP_ATTR)
  tooltipTargets.delete(target)
  for (const listener of tooltipTargetListeners) listener(target)
}
// The truncated text under the pointer: the innermost one, as a Button's label belongs to it.
function pointed(node: Element): State | undefined {
  for (let el = node.closest('[data-ui-truncate]'); el;) {
    const state = states.get(el as HTMLElement)
    if (state) return state
    el = el.parentElement?.closest('[data-ui-truncate]') ?? null
  }
  return undefined
}
// The truncated texts inside a focused control. A scroller that takes focus isn't one.
function focused(el: HTMLElement): State[] {
  const style = getComputedStyle(el)
  if (/auto|scroll/.test(style.overflowY + style.overflowX)) return []
  const found = new Set<State>()
  const own = states.get(el)
  if (own) found.add(own)
  for (const each of el.querySelectorAll<HTMLElement>('[data-ui-truncate]')) {
    const state = states.get(each)
    if (state) found.add(state)
  }
  return [...found]
}
function reveal(event: Event) {
  const node = event.target
  if (!(node instanceof HTMLElement)) return
  const pointer = event.type === 'pointerover' ? (event as PointerEvent) : undefined
  if (!pointer && !focusIsFromKeyboard()) return
  const hit = pointer ? pointed(node) : undefined
  const list = pointer ? (hit ? [hit] : []) : focused(node)
  if (!list.length) return
  const target = pointer ? hit!.host : node
  // Moving within what it already decided decides nothing new.
  if (pointer?.relatedTarget instanceof Node && target.contains(pointer.relatedTarget)) return
  // Yours wins: inside an element with its own tooltip or title, nothing is added.
  const theirs = target.closest<HTMLElement>(`[${TOOLTIP_ATTR}]`)
  if ((theirs && !shown.has(theirs)) || node.closest('[title]')) return
  // A tap or long press is a selection, a drag or a context menu, never a tooltip.
  if (pointer?.pointerType === 'touch') return unshow(target)
  const cut = list.filter(wantsTooltip)
  if (!cut.length) return unshow(target)
  if (!tooltipTargetListeners.size) {
    if (process.env.NODE_ENV !== 'production' && !warnedHost) {
      warnedHost = true
      // oxlint-disable-next-line no-console -- dev-only, stripped in production
      console.warn(
        '[vael-ui] v-truncate: cut text shows whole in a tooltip, and no <TooltipHost /> is mounted. Add one at the root of the app.',
      )
    }
    return
  }
  const content = cut.map((state) => (state.text.textContent ?? '').trim()).join(' · ')
  shown.add(target)
  target.setAttribute(TOOLTIP_ATTR, '')
  tooltipTargets.set(target, { content })
  for (const listener of tooltipTargetListeners) listener(target)
}
// Capture: decided before the tooltip host, listening on the document too, sees the event.
function watchReveals() {
  if (revealing) return
  revealing = true
  document.addEventListener('pointerover', reveal, true)
  document.addEventListener('focusin', reveal, true)
}

// Whether an element is inline is read for every one mounted in an update at once, then written:
// read one by one, each read after the last one's write restyled the page (every row of a
// virtualized list, on every frame of a scroll).
const unchecked = new Set<HTMLElement>()
const afterCheck: (() => void)[] = []
function flushMarks() {
  const els = [...unchecked].filter((el) => el.isConnected)
  const then = afterCheck.splice(0)
  unchecked.clear()
  const inline = els.filter((el) => getComputedStyle(el).display === 'inline')
  for (const el of inline) el.setAttribute('data-ui-truncate-inline', '')
  for (const run of then) run()
  placeTails(mounted.splice(0))
}
// Elements whose tails are placed once the marks are read, together.
const mounted: State[] = []
function mark(els: HTMLElement[], mode: string, then: () => void) {
  for (const el of els) el.setAttribute('data-ui-truncate', mode)
  if (!unchecked.size && !afterCheck.length) queueMicrotask(flushMarks)
  for (const el of els) unchecked.add(el)
  afterCheck.push(then)
}

function start(host: HTMLElement, value: TruncateValue, modifiers: Modifiers) {
  const middle = !!modifiers?.middle
  const marquee = !!modifiers?.marquee
  const tooltip = !!modifiers?.tooltip
  if (tooltip || marquee) watchReveals()
  const existing = states.get(host)
  if (existing) {
    if (existing.middle === middle && existing.marquee === marquee) {
      if (existing.tooltip && !tooltip) {
        unshow(host)
        unshow(existing.control)
      }
      existing.tooltip = tooltip
      existing.options = options(value)
      queue(existing)
      return
    }
    stop(host)
  }
  const text = textOf(host)
  const mode = middle ? 'middle' : marquee ? 'marquee' : 'end'
  const marking = text === host ? [host] : [host, text]
  const control = (text.closest(CONTROL) as HTMLElement | null) ?? host
  const state: State = {
    host,
    text,
    middle,
    marquee,
    tooltip,
    options: options(value),
    control: host.contains(control) || control.contains(host) ? control : host,
    timer: undefined,
    hover: false,
    focus: false,
    resize: new ResizeObserver(([entry]) => {
      // The first report, right after mount, is the size the tail was just placed for.
      const box = entry?.borderBoxSize?.[0]
      const size = state.size
      if (box && size && box.inlineSize === size.width && box.blockSize === size.height) return
      queue(state)
    }),
    mutations: new MutationObserver((records) => {
      // A new value in an AnimatedText: start over on it.
      if (text !== host && textOf(host) !== text) {
        stop(host)
        return start(host, state.options, { middle, marquee, tooltip })
      }
      // A style binding that rewrote `style` took the tail's width with it: put it back.
      const tail = state.tail
      if (tail && !text.style.getPropertyValue('--ui-truncate-tail-width')) {
        text.style.setProperty('--ui-truncate-tail-width', tail.width)
        text.style.setProperty('--ui-truncate-shift', tail.shift)
      }
      if (records.some((record) => record.type !== 'attributes')) queue(state)
    }),
    off: () => {},
  }
  states.set(host, state)
  state.resize.observe(text)
  state.mutations.observe(text, {
    characterData: true,
    childList: true,
    subtree: true,
    attributeFilter: ['style'],
  })
  // An AnimatedText swaps its value for a new element.
  if (text.parentElement === host) state.mutations.observe(host, { childList: true })
  if (marquee) state.off = listen(state)
  // Its tail is measured once it is an inline block, if it is inline.
  mark(marking, mode, () => states.get(host) === state && mounted.push(state))
}

// One measure per frame, however many changes arrive, for every element at once.
const queued = new Set<State>()
let queuedFrame = 0
function queue(state: State) {
  queued.add(state)
  queuedFrame ||= requestAnimationFrame(() => {
    queuedFrame = 0
    const list = [...queued].filter((each) => states.get(each.host) === each)
    queued.clear()
    // A slide measured for another box or text goes back to the ellipsis.
    const stale = list.filter((each) => {
      const was = each.measured
      const el = each.text
      return (
        !!was &&
        (Math.abs(was.width - el.getBoundingClientRect().width) > 0.5 ||
          was.text !== el.textContent)
      )
    })
    for (const each of stale) settle(each)
    placeTails(list.filter((each) => !stale.includes(each)))
  })
}

function stop(host: HTMLElement) {
  const state = states.get(host)
  states.delete(host)
  if (!state) return
  state.resize.disconnect()
  state.mutations.disconnect()
  queued.delete(state)
  cancel(state)
  state.off()
  unshow(state.host)
  if (state.control !== state.host) unshow(state.control)
  if (state.slide) cancelAnimationFrame(state.slide.frame)
  // Only a slide moves it: a write lays the page out, on every row a virtualized list lets go.
  if (state.slide) state.text.scrollLeft = 0
  for (const el of new Set([host, state.text])) {
    for (const name of ['', '-inline', '-tail', '-run'])
      el.removeAttribute(`data-ui-truncate${name}`)
    for (const name of [
      'tail-width',
      'shift',
      'fade',
      'fade-start',
      'fade-end',
      'push',
      'cut',
      'shown',
      'dots',
    ])
      el.style.removeProperty(`--ui-truncate-${name}`)
  }
}

const modeOf = (modifiers: Modifiers) =>
  modifiers?.middle ? 'middle' : modifiers?.marquee ? 'marquee' : 'end'

export const vTruncate: Directive<HTMLElement, TruncateValue> = {
  mounted(el, binding) {
    if (binding.value !== false) start(el, binding.value, binding.modifiers)
  },
  updated(el, binding) {
    if (binding.value === false) stop(el)
    else start(el, binding.value, binding.modifiers)
  },
  unmounted(el) {
    stop(el)
  },
  // The server render already truncates: the end ellipsis, until the client places the tail.
  getSSRProps(binding) {
    return binding.value === false ? {} : { 'data-ui-truncate': modeOf(binding.modifiers) }
  },
}

export function vTruncateVapor(el: HTMLElement, binding: DirectiveBinding<TruncateValue>): void
export function vTruncateVapor(
  el: HTMLElement,
  value?: () => TruncateValue,
  argument?: string | (() => string),
  modifiers?: Modifiers,
): () => void
export function vTruncateVapor(
  el: HTMLElement,
  value?: (() => TruncateValue) | DirectiveBinding<TruncateValue>,
  _argument?: string | (() => string),
  modifiers?: Modifiers,
): (() => void) | void {
  // No value (`v-x.mod`): Vapor passes `undefined` and the modifiers apart.
  const picked = typeof value === 'object' && value ? value.modifiers : modifiers
  watchEffect(() => {
    const current = typeof value === 'function' ? value() : value?.value
    if (current === false) stop(el)
    // Placed after Vapor inserts the element, as `mounted` is in the vdom build.
    else queueMicrotask(() => start(el, current, picked))
  }, POST)
  return () => stop(el)
}
