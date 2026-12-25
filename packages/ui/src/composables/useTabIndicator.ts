import '../components/shared/indicator.css'
import '../components/shared/tokens.css'
import '../motion/timing.css'
import type { IndicatorStretch, Spring } from '../motion/types'
import {
  getCurrentInstance,
  nextTick,
  onBeforeUnmount,
  onBeforeUpdate,
  onMounted,
  onScopeDispose,
  shallowRef,
  toValue,
  watch,
} from 'vue'
import type { MaybeRefOrGetter, Ref, ShallowRef, WatchSource } from 'vue'
import type { ElRef } from './dom'
import type { IndicatorGlide } from './indicatorGlide'
import { injectDefaults, isOutside } from '../config'
import type { SpringHandle } from '../motion/useSpringValue'
import { DEFAULT_DAMPING, DEFAULT_RESPONSE } from '../motion/springStep'

// The spring engine loads only for an indicator set to a spring, fetched as soon as one is.
let springs$: typeof import('../motion/useSpringValue') | undefined
let loadingSprings: Promise<unknown> | undefined
const loadSprings = () =>
  (loadingSprings ??= import('../motion/useSpringValue').then((m) => (springs$ = m)))
// A stretch or squash's own springs, for the indicators that set one.
let stretch$: typeof import('./indicatorStretch') | undefined
let loadingStretch: Promise<unknown> | undefined
const loadStretch = () =>
  (loadingStretch ??= import('./indicatorStretch').then((m) => (stretch$ = m)))
import { isRtl, prefersReducedMotion } from './dom'
import { watchResize } from './watchResize'
import { followShared } from '../motion/followShared'
import { watchRendered } from './watchRendered'

// How far an ancestor scales `list` now. offsetWidth is rounded to whole px: only a real (>1px)
// mismatch is a scale, worked out from the exact size.
function scaleOf(shown: number, rounded: number, list: HTMLElement, side: 'width' | 'height') {
  if (!rounded || Math.abs(shown - rounded) <= 1) return 1
  const exact = Number.parseFloat(getComputedStyle(list)[side])
  return shown / (Math.abs(exact - rounded) < 1 ? exact : rounded)
}

// Undoing a scale leaves a stray 0.00001px, which would start a glide to nowhere.
const settle = (px: number) => Math.round(px * 1000) / 1000

// Indicators that measure in the same tick or frame read first and write after, all together:
// one at a time, each read forced the layout of the write before it.
let deferring = false
let writes: (() => void)[] = []
function runBatch(measures: Set<() => void>) {
  const run = [...measures]
  measures.clear()
  deferring = true
  try {
    for (const measure of run) measure()
  } finally {
    deferring = false
    const queued = writes
    writes = []
    for (const write of queued) write()
  }
}
const inTick = new Set<() => void>()
const inFrame = new Set<() => void>()
let tickQueued = false
let frameQueued = 0
function measureInTick(measure: () => void) {
  inTick.add(measure)
  if (tickQueued) return
  tickQueued = true
  queueMicrotask(() => {
    tickQueued = false
    runBatch(inTick)
  })
}
function measureInFrame(measure: () => void) {
  inFrame.add(measure)
  frameQueued ||= requestAnimationFrame(() => {
    frameQueued = 0
    runBatch(inFrame)
  })
}

/**
 * How a sliding indicator moves: `'glide'` (a CSS transition, the default), `'instant'`, or a
 * spring, given as `{ damping, response }` (see `createSpring`). Below 1, damping overshoots.
 */
export type IndicatorMode = 'glide' | 'instant' | IndicatorSpring
/** A spring by its numbers, as the motion system's `Spring`. */
export type IndicatorSpring = Spring
export type { IndicatorStretch }

export interface UseTabIndicatorOptions {
  listEl: ElRef<HTMLElement | null>
  /** @internal Refs to write into instead of its own: a highlight that starts late keeps the ones handed out. */
  into?: { style: ShallowRef<Record<string, string | undefined>>; placed: ShallowRef<boolean> }
  /** @internal Runs once when `placed` first turns true, with the batch's writes. */
  onPlaced?: () => void
  /** @internal Already shown hidden once: its first measure fades it in, as a later appearance does. */
  measured?: boolean
  /** Must match the `Tabs` instance's own `orientation` — same axis, same keys. */
  orientation?: MaybeRefOrGetter<'horizontal' | 'vertical'>
  /** The active element to measure inside `listEl`. Defaults to Tabs' own shape; SelectButton passes `'[data-checked]'` to reuse the same sliding technique for its single-select indicator. */
  selector?: MaybeRefOrGetter<string>
  /** Default `'bounds'`: sets real `insetInlineStart`/`inlineSize` (or the block equivalents) in px — a small layout cost on measure, but border-radius computes against the indicator's true size and it renders identically regardless of the display's pixel ratio. `'transform'` instead does compositor-only `translate`+`scale` off a 1px CSS baseline — cheaper, but a border-radius on the SCALED axis is computed against that pre-transform 1px box (clamped to ~0.5px per the spec's own corner-radius-vs-edge-length rule) and only THEN stretched, so any indicator needing a real two-axis rounded pill renders a flattened/sharp corner on that axis instead of a proper curve, and on a fractional device-pixel-ratio display (common on Windows) the scale can round unevenly enough to look visibly misaligned. Only reach for `'transform'` when the indicator has no rounded corners on the scaled axis and the extra compositor-only cheapness genuinely matters. */
  sizing?: MaybeRefOrGetter<'transform' | 'bounds'>
  /** @internal The caller's template renders `active`: a regular-build component follows it as it updates, with no watcher. */
  rendered?: boolean
  /** `listEl` scrolls and the indicator scrolls inside it (a listbox): positions are measured in its scrolled coordinates. `'bounds'` sizing only. */
  scroller?: boolean
  /** Also match the active element on the cross axis (a list row inset by the list's padding). `'bounds'` sizing only. */
  matchCross?: boolean
  /** @internal A custom property on the list for its cross-axis padding, for CSS that keeps the indicator inside it. */
  crossInset?: string
  /** A move longer than this many of the active element's own lengths jumps instead of gliding (typeahead, Home/End, a filtered list). `'bounds'` sizing only. */
  maxGlide?: MaybeRefOrGetter<number | undefined>
  /** `false` moves the indicator at once, every time, for an animation of your own. */
  motion?: MaybeRefOrGetter<boolean | undefined>
  /** How it moves. Unset, it follows the nearest ConfigProvider's `indicator`, else `'glide'`. A spring needs `indicatorEl`. `'bounds'` sizing only. */
  indicator?: MaybeRefOrGetter<IndicatorMode | undefined>
  /** The indicator element, which a spring writes to directly each frame instead of re-rendering. */
  indicatorEl?: ElRef<HTMLElement | null>
  /** `'translate'` moves the indicator with `translate` from the list's top-left corner, which the
   * compositor animates without layout; its CSS must pin `top: 0; left: 0` and transition
   * `translate`. `'bounds'` sizing only. @default 'inset' */
  position?: 'inset' | 'translate'
  /** @internal Its glide, for a `'translate'` position with `indicatorEl` (see indicatorGlide). */
  glide?: () => IndicatorGlide | undefined
  /** Its two edges move on their own springs, so it stretches in flight: the edge facing the move
   * leads and the other trails. Moves on a spring even when `indicator` is `'glide'`. `'inset'` position only. */
  stretch?: MaybeRefOrGetter<boolean | IndicatorStretch | undefined>
  /** The cross-axis scale it starts each move from (`0.82`), springing back to 1. Needs `indicatorEl`. */
  squash?: MaybeRefOrGetter<number | undefined>
}

export interface UseTabIndicatorReturn {
  /** Inline style for a sibling indicator element. Default (`sizing: 'bounds'`): sets real `insetInlineStart`/`inlineSize` (or block equivalents) in px. With `sizing: 'transform'`, `translate` positions it at the active tab's edge and `scale` resizes it to match instead — both compositor-only, never `inlineSize`/`blockSize`; pairs with the `.ui-tabs-indicator` CSS, which pins the element to a 1px baseline on the scaled axis — see the option's own doc. Bind directly: `:style="style"`. */
  style: Ref<Record<string, string | undefined>>
  /** Re-measures before the next paint; several calls in one go measure once. */
  update: () => void
  /**
   * Holds the indicator where a drag puts it, for a thumb you slide between items. `from` and
   * `size` are viewport px along the list's axis, such as a pointer's `clientX` minus half the
   * width. While held, a resize or a selection change waits. `null` lets go, and the indicator
   * glides or springs from where it is to the selection. `'bounds'` sizing and `'inset'`
   * position only; elsewhere it does nothing.
   */
  follow: (at: { from: number; size: number } | null) => void
  /**
   * True once it has been placed on a selection. Server-rendered, nothing has measured it yet:
   * until then the selected item draws the same look itself (`data-indicator-placed` CSS).
   */
  placed: Readonly<Ref<boolean>>
}

const camelCase = (name: string) => name.replace(/-(\w)/g, (_, char: string) => char.toUpperCase())

export function useTabIndicator(
  active: WatchSource<unknown>,
  options: UseTabIndicatorOptions,
): UseTabIndicatorReturn {
  const style = options.into?.style ?? shallowRef<Record<string, string | undefined>>({})
  const placed = options.into?.placed ?? shallowRef(false)
  const provided = injectDefaults()
  const mode = (): IndicatorMode =>
    toValue(options.indicator) ?? provided?.value.indicator ?? 'glide'
  // Unset, a ConfigProvider's `motion: false` turns it off too, springs included.
  const motionOff = () =>
    (toValue(options.motion) ?? provided?.value.motion) === false || mode() === 'instant'
  // The spring it moves on: its own, or for a stretch or squash the engine's default.
  const lead = (): IndicatorSpring | undefined => {
    const now = mode()
    if (typeof now === 'object') return now
    return toValue(options.stretch) || toValue(options.squash) !== undefined ? {} : undefined
  }
  // A spring set: its engine is fetched once mounted, long before anything moves (until then it
  // glides). Not in setup: a component may set this up before its own props exist.
  // Outside a component (a directive), its element is already in the page.
  const whenMounted = (fn: () => void) => (isOutside() ? fn() : onMounted(fn))
  const springSet = () => lead() && [lead(), toValue(options.stretch)]
  // Arrived: measured once more, so its springs start where it rests and the next move glides.
  const loadFor = (now: unknown) =>
    !!now &&
    void Promise.all([
      loadSprings(),
      (toValue(options.stretch) || toValue(options.squash) !== undefined) && loadStretch(),
    ]).then(() => update())
  // A vdom component re-renders when its props change, so it checks then and at mount, and follows
  // its provider through one shared watcher: no watcher of its own. Vapor and directives keep one.
  if (!isOutside() && getCurrentInstance()) {
    let seen: string | undefined
    const check = () => {
      const now = springSet()
      const key = now ? JSON.stringify(now) : undefined
      if (key === seen) return
      seen = key
      loadFor(now)
    }
    onMounted(check)
    onBeforeUpdate(check)
    if (provided) followShared(provided, check)
  } else whenMounted(() => watch(springSet, loadFor, { immediate: true }))
  let glides: IndicatorGlide | undefined
  // One spring per measured property, writing it straight to the element.
  const springs = new Map<string, SpringHandle>()
  let springKey = ''
  // A new indicator element (a menu reopened) starts with no springs: checked where they're read.
  let springEl: HTMLElement | null | undefined
  function springsOn(el = options.indicatorEl?.value) {
    if (el !== springEl) {
      springEl = el
      dropSprings()
      springKey = ''
    }
    return springs
  }
  let measuredOnce = options.measured ?? false
  let fontsLoaded: Promise<void> | undefined
  // Tracks whether a real match has ever been positioned, separately from
  // measuredOnce — lets the first real selection (from "nothing selected")
  // skip only the position/size transition, not the opacity fade.
  let hasAppeared = false
  // The frame it last appeared in.
  let appearedIn: CSSNumberish | null | undefined
  let lastStart: number | undefined
  // The item it last stood on, to tell a row that's gone from one that's only no longer active.
  let lastTab: HTMLElement | null = null

  // Where it was last sent, and whether this measure is only its panel having finished opening.
  let lastBox: number[] | undefined
  let arrived = false
  const isMoving = () =>
    !!options.indicatorEl?.value?.getAnimations?.().length ||
    [...springs.values()].some((spring) => spring.isAnimating)

  // Held by a drag: a resize or a selection change waits for it to let go.
  let following = false

  function measure() {
    if (following) return
    const list = options.listEl.value
    const selector = toValue(options.selector) ?? '[role="tab"][aria-selected="true"]'
    if (!list) return
    // The first match with a box: a leaving row keeps its old active mark while it's hidden.
    let tab: HTMLElement | undefined
    for (const match of list.querySelectorAll<HTMLElement>(selector))
      if (match.getClientRects().length) {
        tab = match
        break
      }
    // Hidden (v-show, a force-mounted drawer closed): nothing to measure, and a zero-size read would
    // collapse it, to grow back in on reopening. It keeps its place until the list shows again.
    if (!list.getClientRects().length) {
      // A hover highlight nobody saw move is in place when its list shows, not sliding from before.
      if (toValue(options.maxGlide) !== undefined) {
        lastStart = undefined
        hasAppeared = false
      }
      return
    }
    // Asked once a list exists: each read of fonts.ready forces a style and layout pass.
    // Already loaded (the usual case after the first paint): nothing will change the widths.
    fontsLoaded ??=
      document.fonts?.status === 'loaded'
        ? Promise.resolve()
        : document.fonts?.ready.then(() => {
            measuredOnce = false
            measure()
          })
    // Only an indicator about to appear can be inside an ancestor that is still animating in.
    if (!hasAppeared) remeasureAfterAncestorTransitions(list)
    if (!tab) {
      // A list that loses its highlight shows the next one where it lands, not sliding in.
      if (toValue(options.maxGlide) !== undefined) {
        lastStart = undefined
        hasAppeared = false
      }
      if (lastTab && !lastTab.isConnected) {
        // Its item is gone (the list's content changed): it goes at once, back at the start. Left
        // fading where the item was, its translate would still stretch the list's scroll area, and
        // a list emptied while scrolled stayed scrolled past what's left.
        lastTab = null
        lastStart = undefined
        hasAppeared = false
        dropSprings()
        glides?.stop()
        write({ opacity: '0', transition: 'none' })
      } else write({ ...current(), opacity: '0' })
      measuredOnce = true
      return
    }
    lastTab = tab
    const listRect = list.getBoundingClientRect()
    const tabRect = tab.getBoundingClientRect()
    // Undo any ancestor scale (e.g. a Dialog still animating in) so px values match layout size.
    const scaleX = scaleOf(listRect.width, list.offsetWidth, list, 'width')
    const scaleY = scaleOf(listRect.height, list.offsetHeight, list, 'height')
    // Where the row rests: a translate on it or between it and the list (rising in, a FLIP slide, a
    // GSAP tween) is left out, so the highlight is in place from the start and never moves after.
    const moved = restOffset(tab, list)
    // Only a moved row can be mid-slide; getAnimations scans the whole page's animations.
    if (moved.moving) remeasureAfterOwnAnimations(tab, list)
    const left = settle(
      (tabRect.left - listRect.left) / scaleX - moved.x + (options.scroller ? list.scrollLeft : 0),
    )
    const top = settle(
      (tabRect.top - listRect.top) / scaleY - moved.y + (options.scroller ? list.scrollTop : 0),
    )
    const width = settle(tabRect.width / scaleX)
    const height = settle(tabRect.height / scaleY)
    // The panel around it finished opening mid-glide: right where it was heading, it glides on.
    const box = [left, top, width, height]
    const same = lastBox?.every((value, i) => Math.abs(value - box[i]!) < 0.5)
    lastBox = box
    if (arrived && same && isMoving()) return
    const vertical = toValue(options.orientation) === 'vertical'
    // No transition on first paint; no position/size transition on first
    // appearance either (its resting size is 0, so it would visibly grow
    // in from the edge instead of fading in already at the right spot).
    const firstPaint = !measuredOnce
    // Moved again before that was ever drawn (a Select reopening on its option): still appearing.
    const frame = document.timeline?.currentTime
    if (!hasAppeared) appearedIn = frame
    const firstAppearance =
      !hasAppeared || (toValue(options.maxGlide) !== undefined && frame === appearedIn)
    measuredOnce = true
    hasAppeared = true
    if (!placed.value) {
      placed.value = true
      // With the batch's writes: after every indicator in it has read the layout.
      const onPlaced = options.onPlaced
      if (onPlaced && deferring) writes.push(onPlaced)
      else onPlaced?.()
    }
    if (toValue(options.sizing) === 'transform') {
      const transitionDuration = firstPaint ? '0ms' : firstAppearance ? '0ms, 0ms' : undefined
      apply(
        vertical
          ? { translate: `0 ${top}px`, scale: `1 ${height}`, transitionDuration }
          : { translate: `${left}px 0`, scale: `${width} 1`, transitionDuration },
      )
      return
    }
    // getBoundingClientRect measures the border box, but an absolutely
    // positioned child's inset-* resolves against the containing block's
    // PADDING box — a container with its own border (SelectButton's track)
    // needs that border subtracted or the indicator lands one border-width
    // further along than the option it's supposed to match exactly.
    const { borderInlineStart, borderBlockStart } = bordersOf(list)
    // inset-inline-start counts from the right in a right-to-left list. Read fresh: a page can
    // switch direction without a resize.
    const inlineStart = isRtl(list)
      ? (listRect.right - tabRect.right) / scaleX - (options.scroller ? list.scrollLeft : 0)
      : left
    const start = vertical ? top - borderBlockStart : inlineStart - borderInlineStart
    const length = vertical ? height : width
    const maxGlide = toValue(options.maxGlide)
    const tooFar =
      maxGlide !== undefined &&
      lastStart !== undefined &&
      Math.abs(start - lastStart) > length * maxGlide
    lastStart = start
    const currentMode = lead()
    const el = options.indicatorEl?.value
    const springing = !!currentMode && !!el && !motionOff() && !!springs$
    const transitionDuration =
      firstPaint || motionOff()
        ? '0ms'
        : firstAppearance || tooFar
          ? `0ms, 0ms, var(--ui-duration-press)`
          : undefined
    if (options.position === 'translate') {
      const { borderLeft, borderTop } = bordersOf(list)
      const x = vertical && !options.matchCross ? 0 : left - borderLeft
      const y = !vertical && !options.matchCross ? 0 : top - borderTop
      const sizes: Record<string, number> = vertical
        ? { 'block-size': height }
        : { 'inline-size': width }
      if (options.matchCross)
        sizes[vertical ? 'inline-size' : 'block-size'] = vertical ? width : height
      if (springing) {
        const jump = firstPaint || firstAppearance || tooFar || reducedMotion()
        spring(
          el!,
          currentMode as IndicatorSpring,
          { 'translate-x': x, 'translate-y': y, ...sizes },
          jump,
        )
        return
      }
      const target = `${x}px ${y}px`
      // A glide's start goes after the move's own writes, in the same batch.
      const gliding =
        el &&
        current().translate !== target &&
        (glides ??= options.glide?.())?.to(el, target, transitionDuration === undefined)
      const next: Record<string, string | undefined> = {
        translate: target,
        transitionDuration,
      }
      for (const [property, value] of Object.entries(sizes))
        next[camelCase(property)] = `${value}px`
      apply(next)
      if (gliding && deferring) writes.push(gliding)
      else if (gliding) gliding()
      return
    }
    const geometry: Record<string, number> = vertical
      ? { 'inset-block-start': start, 'block-size': height }
      : { 'inset-inline-start': start, 'inline-size': width }
    if (options.matchCross) {
      if (vertical) {
        geometry['inset-inline-start'] = inlineStart - borderInlineStart
        geometry['inline-size'] = width
      } else {
        geometry['inset-block-start'] = top - borderBlockStart
        geometry['block-size'] = height
      }
    }
    if (springing) {
      spring(
        el!,
        currentMode as IndicatorSpring,
        geometry,
        firstPaint || firstAppearance || tooFar || reducedMotion(),
      )
      return
    }
    // transitionDuration's order matches the transition-property list; a partial
    // override still needs a value per slot, so opacity's restates the CSS.
    const cross = options.matchCross
      ? vertical
        ? { insetInlineStart: `${inlineStart - borderInlineStart}px`, inlineSize: `${width}px` }
        : { insetBlockStart: `${top - borderBlockStart}px`, blockSize: `${height}px` }
      : {}
    apply(
      vertical
        ? {
            insetBlockStart: `${start}px`,
            blockSize: `${height}px`,
            ...cross,
            transitionDuration,
          }
        : {
            insetInlineStart: `${start}px`,
            inlineSize: `${width}px`,
            ...cross,
            transitionDuration,
          },
    )
  }

  function spring(
    el: HTMLElement,
    config: IndicatorSpring,
    geometry: Record<string, number>,
    jump: boolean,
  ) {
    const stretch = options.position === 'translate' ? undefined : toValue(options.stretch)
    // Unset, the trailing edge is a little softer and bouncier than the leading one.
    const trail = stretch
      ? (stretch !== true && stretch.trail) || {
          damping: (config.damping ?? DEFAULT_DAMPING) * 0.75,
          response: (config.response ?? DEFAULT_RESPONSE) * 1.25,
        }
      : undefined
    if (stretch$) stretcher ??= stretch$.createIndicatorStretch()
    // The stretch's own springs arriving starts the set afresh, so no plain edge spring lingers.
    const key =
      `${config.damping ?? ''}/${config.response ?? ''}` +
      (trail ? `/${trail.damping ?? ''}/${trail.response ?? ''}` : '') +
      (stretcher ? '/s' : '')
    springsOn(el)
    const fresh = key !== springKey
    if (fresh) {
      dropSprings()
      springKey = key
    }
    const shape = Object.values(geometry).join()
    const moved = !fresh && !jump && shape !== lastShape
    lastShape = shape
    const vertical = toValue(options.orientation) === 'vertical'
    const owned = Object.keys(geometry).map((key) =>
      key.startsWith('translate-') ? 'translate' : camelCase(key),
    )
    if (trail && stretcher) {
      const startKey = vertical ? 'inset-block-start' : 'inset-inline-start'
      const sizeKey = vertical ? 'block-size' : 'inline-size'
      const { [startKey]: start, [sizeKey]: size, ...rest } = geometry
      const delay = typeof stretch === 'object' ? (stretch.delay ?? 0.05) : 0.05
      stretcher.stretchTo(el, config, trail, delay, {
        startKey,
        sizeKey,
        to: [start!, start! + size!],
        jump,
      })
      geometry = rest
    }
    stretcher?.squash(el, toValue(options.squash), trail ?? config, { moved, jump, vertical })
    // translate-x and translate-y share one `translate`, written from both springs' current values.
    const writeTranslate = () =>
      (el.style.translate = `${springs.get('translate-x')?.value ?? 0}px ${springs.get('translate-y')?.value ?? 0}px`)
    for (const [property, value] of Object.entries(geometry)) {
      let handle = springs.get(property)
      if (!handle) {
        handle = springs$!.createSpring(value, config, (next) =>
          property.startsWith('translate-')
            ? writeTranslate()
            : el.style.setProperty(property, `${next}px`),
        )
        springs.set(property, handle)
        handle.jump(value)
        continue
      }
      if (jump) handle.jump(value)
      else handle.set(value)
    }
    // The springs own position and size; the style keeps only the opacity fade.
    write({ transitionProperty: 'opacity' }, owned)
  }

  function follow(at: { from: number; size: number } | null) {
    const list = options.listEl.value
    const el = options.indicatorEl?.value
    if (!at) {
      if (!following) return
      following = false
      // Transitions back on before it moves: it glides from where the drag left it.
      if (!springsOn().size) write({ ...current(), transitionDuration: undefined })
      update()
      return
    }
    if (!list || toValue(options.sizing) === 'transform' || options.position === 'translate') return
    following = true
    const vertical = toValue(options.orientation) === 'vertical'
    const listRect = list.getBoundingClientRect()
    const scale = vertical
      ? list.offsetHeight && listRect.height / list.offsetHeight
      : list.offsetWidth && listRect.width / list.offsetWidth
    const s = scale || 1
    const { borderInlineStart, borderBlockStart } = bordersOf(list)
    const start = vertical
      ? (at.from - listRect.top) / s - borderBlockStart
      : (isRtl(list) ? listRect.right - (at.from + at.size) : at.from - listRect.left) / s -
        borderInlineStart
    const geometry: Record<string, number> = vertical
      ? { 'inset-block-start': start, 'block-size': at.size / s }
      : { 'inset-inline-start': start, 'inline-size': at.size / s }
    const mode = lead()
    if (springsOn(el).size && mode && el) return spring(el, mode, geometry, true)
    const next: Record<string, string | undefined> = {
      // Opacity and the press scale keep their own timing.
      transitionDuration: '0ms, 0ms, var(--ui-duration-press), var(--ui-duration-press)',
    }
    for (const [property, value] of Object.entries(geometry))
      next[camelCase(property)] = `${value}px`
    write(next)
  }

  // A stretch or squash, once its springs have loaded.
  let stretcher: ReturnType<NonNullable<typeof stretch$>['createIndicatorStretch']> | undefined
  let lastShape = ''
  function dropSprings() {
    springs.forEach((handle) => handle.destroy())
    springs.clear()
    stretcher?.drop()
  }

  // Same geometry keeps a pending `0ms`: the ResizeObserver's first callback lands in the
  // mount frame, and dropping it there slides the indicator in from its CSS default.
  function apply(next: Record<string, string | undefined>) {
    const prev = current()
    const unchanged =
      prev.opacity === undefined &&
      Object.keys(next).every((key) => key === 'transitionDuration' || prev[key] === next[key])
    if (!unchanged) write(next)
  }

  // With the indicator element in hand, styles go straight onto it, like motion-v does: a hover
  // never re-renders the component that owns the list. Without it, the bound `style` carries them.
  let written: Record<string, string | undefined> = {}
  // The element `written` was written to: a new one (a menu opened again) starts bare.
  let writtenTo: HTMLElement | undefined
  let wroteOnce = false
  function current(): Record<string, string | undefined> {
    const el = options.indicatorEl?.value
    return el ? (el === writtenTo ? written : {}) : style.value
  }
  function write(next: Record<string, string | undefined>, keep: string[] = []) {
    const el = options.indicatorEl?.value
    if (!el) {
      style.value = next
      return
    }
    if (el !== writtenTo) {
      // An element hidden before it starts (v-hover-indicator's) shows with the first placement.
      written = el.style.opacity === '0' ? { opacity: '0' } : {}
      writtenTo = el
      // Started late, on a hover: it shows hidden for a style pass first, so its placement fades in.
      if (options.measured && !wroteOnce) {
        el.style.transitionDuration = '0s'
        el.style.opacity = '0'
        void getComputedStyle(el).opacity
        written = { opacity: '0', transitionDuration: '0s' }
      }
      wroteOnce = true
    }
    if (Object.keys(style.value).length) style.value = {}
    const css = el.style as unknown as Record<string, string>
    const changes: [string, string][] = []
    for (const key of new Set([...Object.keys(written), ...Object.keys(next)])) {
      if (keep.includes(key)) continue
      const value = next[key] ?? ''
      if ((written[key] ?? '') !== value) changes.push([key, value])
    }
    written = { ...next }
    const flush = () => {
      for (const [key, value] of changes) css[key] = value
    }
    if (deferring) writes.push(flush)
    else flush()
  }

  // Border widths change only with a resize, which the ResizeObserver below reports.
  type Borders = Record<
    'borderInlineStart' | 'borderBlockStart' | 'borderLeft' | 'borderTop',
    number
  >
  const borders = new WeakMap<HTMLElement, Borders>()
  let crossInset = '0px 0px'
  function bordersOf(list: HTMLElement): Borders {
    let cached = borders.get(list)
    if (!cached) {
      const listStyle = getComputedStyle(list)
      cached = {
        borderInlineStart: parseFloat(listStyle.borderInlineStartWidth) || 0,
        borderBlockStart: parseFloat(listStyle.borderBlockStartWidth) || 0,
        borderLeft: parseFloat(listStyle.borderLeftWidth) || 0,
        borderTop: parseFloat(listStyle.borderTopWidth) || 0,
      }
      borders.set(list, cached)
      if (options.crossInset) {
        const inset =
          toValue(options.orientation) === 'vertical'
            ? `${listStyle.paddingInlineStart} ${listStyle.paddingInlineEnd}`
            : `${listStyle.paddingBlockStart} ${listStyle.paddingBlockEnd}`
        if (inset !== crossInset) {
          const set = () => list.style.setProperty(options.crossInset!, inset)
          if (deferring) writes.push(set)
          else set()
        }
        crossInset = inset
      }
    }
    return cached
  }

  // In a frame callback the measure rides the browser's own style pass instead of forcing one in
  // the pointer event. A hidden page gets no frames, so there a microtask runs it.
  function update() {
    if (typeof requestAnimationFrame === 'undefined' || document.hidden) measureInTick(measure)
    else measureInFrame(measure)
  }

  const remeasure = () => nextTick(() => measureInTick(measure))
  if (options.rendered)
    watchRendered(() => toValue(active as MaybeRefOrGetter<unknown>), remeasure, {
      immediate: true,
      flush: 'post',
    })
  else watch(active, remeasure, { immediate: true, flush: 'post' })

  // An ancestor still animating in can make measure() run mid-transition, so re-measure when it ends.
  const awaited = new WeakSet<Animation>()
  function remeasureAfterAncestorTransitions(list: HTMLElement) {
    if (typeof list.getAnimations !== 'function') return
    // Only the list's ancestors: asking the whole document for its animations, once per list, grows with the page.
    for (let node = list.parentElement; node; node = node.parentElement)
      for (const animation of node.getAnimations()) {
        if (!(animation instanceof CSSTransition) || awaited.has(animation)) continue
        awaited.add(animation)
        animation.finished.then(
          () => {
            const before = measuredOnce
            measuredOnce = false
            arrived = true
            measure()
            arrived = false
            measuredOnce ||= before
          },
          // Cancelled before it finished: nothing to settle.
          () => {},
        )
      }
  }

  // How far translates between the row and the list move it now, in the list's pixels.
  function restOffset(tab: HTMLElement, list: HTMLElement) {
    let x = 0
    let y = 0
    let moving = false
    for (let el: Element | null = tab; el && el !== list; el = el.parentElement) {
      const style = getComputedStyle(el)
      if (style.translate !== 'none' || style.transform !== 'none' || style.scale !== 'none')
        moving = true
      if (style.translate !== 'none') {
        const [tx = '0', ty = '0'] = style.translate.split(' ')
        x += Number.parseFloat(tx) || 0
        y += Number.parseFloat(ty) || 0
      }
      if (style.transform !== 'none') {
        const matrix = new DOMMatrix(style.transform)
        x += matrix.m41
        y += matrix.m42
      }
    }
    return { x, y, moving }
  }

  // A row measured mid-slide (a FLIP after a delete) is measured again where it comes to rest.
  function remeasureAfterOwnAnimations(tab: HTMLElement, list: HTMLElement) {
    if (typeof tab.getAnimations !== 'function') return
    for (let el: Element | null = tab; el && el !== list; el = el.parentElement)
      for (const animation of el.getAnimations()) {
        if (awaited.has(animation) || animation.playState === 'finished') continue
        awaited.add(animation)
        animation.finished.then(update, () => {})
      }
  }

  watchResize(options.listEl, (entries) => {
    for (const entry of entries) borders.delete(entry.target as HTMLElement)
    measure()
  })

  const teardown = () => {
    inTick.delete(measure)
    inFrame.delete(measure)
    dropSprings()
    glides?.stop()
  }
  if (isOutside()) onScopeDispose(teardown)
  else onBeforeUnmount(teardown)

  return { style, update, placed, follow }
}

function reducedMotion(): boolean {
  return prefersReducedMotion()
}
