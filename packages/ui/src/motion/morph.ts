// morph: a component grows from another element's box and back into it. Loaded only by
// components that set `morph`: translate plus clip-path, played by the CSS engine.
import { LAYOUT_ID } from './ids'
import { WEBKIT } from '../composables/dom'
import { springOf } from './springNames'
import { resolveTiming } from './timing'
import type { MotionTiming, MotionValues, Spring } from './types'

// The clip rests outside the box, past the panel's shadow (inset() can't interpolate to `none`, so
// the engine removes it only once the morph has settled: shadow it still cut would pop in then).
const OUTSET = 40
function outsets(el: Element): number[] {
  const reach = [OUTSET, OUTSET, OUTSET, OUTSET]
  for (const shadow of getComputedStyle(el).boxShadow.split(/,(?![^(]*\))/)) {
    if (shadow.includes('inset')) continue
    const [x = 0, y = 0, blur = 0, spread = 0] = (shadow.match(/-?[\d.]+px/g) ?? []).map(parseFloat)
    // A blur's outer quarter is too faint to see.
    const past = blur * 0.75 + spread
    ;[past - y, past + x, past + y, past - x].forEach(
      (far, side) => (reach[side] = Math.max(reach[side]!, Math.ceil(far))),
    )
  }
  return reach
}
export const MORPH_IN: MotionTiming = {
  duration: 'var(--ui-duration-drawer)',
  easing: 'var(--ui-ease-drawer)',
}
/** A close never bounces and is quicker: your spring, critically damped, at 0.65 of its response. */
export const closing = (t: MotionTiming): MotionTiming =>
  t.spring
    ? { spring: { damping: 1, response: (springOf(t.spring as Spring).response ?? 0.32) * 0.65 } }
    : t

export const MORPH_OUT: MotionTiming = {
  duration: 'var(--ui-duration-drawer-exit)',
  easing: 'var(--ui-ease-drawer)',
}

const radius = (el: Element) => getComputedStyle(el).borderTopLeftRadius || '0px'
// The corner it draws: a pill's 9999px or a 50% is at most half its shorter side.
function drawnRadius(el: Element, box: DOMRect): string {
  const raw = radius(el)
  const n = Number.parseFloat(raw) || 0
  const px = raw.endsWith('%') ? (n / 100) * Math.min(box.width, box.height) : n
  return `${Math.min(px, box.width / 2, box.height / 2)}px`
}

/** How far the source is inside the main part: top and bottom, left and right. */
const insets = (from: DOMRect, to: DOMRect): [number, number] => [
  Math.max(0, (to.height - from.height) / 2),
  Math.max(0, (to.width - from.width) / 2),
]
/** The clip at rest, and the share of its way that lies past the box: the same on every side. */
export function resting(main: Element, inside: [number, number]): { share: number; clip: string } {
  const reach = outsets(main)
  // A side that hardly moves can't drift: it keeps its own reach.
  const moves = (side: number) => inside[side % 2]! > 4
  const share = Math.max(0, ...reach.map((far, i) => (moves(i) ? far / inside[i % 2]! : 0)))
  const sides = reach.map((far, i) => `-${moves(i) ? share * inside[i % 2]! : far}px`)
  return { share, clip: `inset(${sides.join(' ')} round ${radius(main)})` }
}

const STEPS = 40
/** How much of the way to the box's edge a clip has left: 1 on the source, 0 there or past it. */
function wayLeft(clip: string, inside: [number, number]): number {
  const [top = 0, right = top] = (/^inset\(([^r)]+)/.exec(clip)?.[1] ?? '')
    .split(' ')
    .map(parseFloat)
  const left = inside[0] > inside[1] ? top / inside[0] : right / inside[1]
  return Math.min(1, Math.max(0, left || 0))
}
// Its engine, so Samsung Internet and Edge too. Safari drops a transition whose timing is touched as
// it starts: it goes by `follow`.
const CHROME = typeof navigator !== 'undefined' && /Chrome\//.test(navigator.userAgent)
/**
 * The move and the clip on one clock. No browser clips off the main thread, and Chrome moves there:
 * on a busy phone the edge fell behind the box, and the panel looked as if it kept resizing. An end
 * delay keeps the move beside the clip. `caught` mid-way, the clip takes as long as the move too: a
 * browser shortens a transition that turns back by how far it had got, and the two, on curves of
 * their own, had got to different places.
 */
function inStep(el: Element, caught: boolean): void {
  const run = (prop: string) =>
    el.getAnimations().find((a) => (a as CSSTransition).transitionProperty === prop)?.effect
  const move = run('translate')
  if (CHROME) move?.updateTiming({ endDelay: 1 })
  if (!caught) return
  const duration = move?.getTiming().duration
  if (typeof duration === 'number') run('clip-path')?.updateTiming({ duration })
}
const MOVES = new Set(['translate', 'scale'])
const movesOf = (el: Element) =>
  el.getAnimations().filter((a) => MOVES.has((a as CSSTransition).transitionProperty))
/**
 * Safari: `runs` go by `main`'s clip, frame by frame. It plays a move on its compositor and can't be
 * told not to, up to 16px from the clip it draws on the page: the corner two share slid about.
 */
function follow(runs: Animation[], main: Element): void {
  const clip = main
    .getAnimations()
    .find((a) => (a as CSSTransition).transitionProperty === 'clip-path')
  if (!clip) return
  const mine = runs.filter((run) => run.playState === 'running')
  for (const run of mine) run.pause()
  const step = () => {
    if (clip.playState !== 'running') return
    for (const run of mine) if (run.playState === 'paused') run.currentTime = clip.currentTime
    requestAnimationFrame(step)
  }
  step()
  // Over, or taken over by a close that doesn't move them: what's left of theirs plays on.
  const go = () => {
    for (const run of mine) if (run.playState === 'paused') run.play()
  }
  clip.finished.then(go, go)
}
/** Every element a morph moves, on its clip's clock. */
export function keepTogether(els: Element[], main: Element, caught: boolean): void {
  for (const el of els) inStep(el, caught)
  if (WEBKIT) follow(els.flatMap(movesOf), main)
}
/**
 * The clip's curve: `t`'s own to the box's edge, and the room for its shadow apart from that, once
 * it's there. All on one curve, the clip was past the edge while the box still moved, so an edge the
 * two share went past the source and drifted back.
 */
function clipTiming(
  el: Element,
  t: MotionTiming,
  share: number,
): MotionTiming & { duration: number; edge: number } {
  const { duration, easing } = resolveTiming(el, t)
  // An animation of nothing, for the browser to work the curve out.
  const curve = new KeyframeEffect(null, null, { duration: STEPS, easing, fill: 'both' })
  const run = new Animation(curve)
  const way = Array.from({ length: STEPS + 1 }, (_, i) => {
    run.currentTime = i
    return curve.getComputedTiming().progress ?? 1
  })
  const from = way.findIndex((at) => at >= 0.97)
  const points = way.map((at, i) => {
    const room = Math.min(1, Math.max(0, (i - from) / (STEPS - from)))
    return +((at + share * room * room) / (1 + share)).toFixed(4)
  })
  return { duration, easing: `linear(${points.join(', ')})`, edge: from / STEPS }
}

// Shadows coming in, let go if the panel leaves first.
const shadows = new WeakMap<Element, Animation>()
/** The shadow fades in once the box has got to its edge. Only let out by the clip, it came last, as a
 * hard edge wiping outwards from a panel already open. */
function shadowIn(main: HTMLElement, { duration, edge }: { duration: number; edge: number }): void {
  const { boxShadow } = getComputedStyle(main)
  // What's drawn inside the box shows from the start, as the box does.
  const unseen = boxShadow
    .split(/,(?![^(]*\))/)
    .map((each) =>
      each.includes('inset') ? each : each.replace(/[a-z-]+\([^)]*\)|#\w+/, 'transparent'),
    )
    .join(',')
  if (unseen === boxShadow) return
  shadows.set(
    main,
    main.animate([{ boxShadow: unseen }, { boxShadow }], {
      delay: duration * edge,
      duration: duration * (1 - edge),
      easing: 'ease-in-out',
      fill: 'backwards',
    }),
  )
}

const originOf = (style: CSSStyleDeclaration) =>
  style.transformOrigin.split(' ').map(Number.parseFloat) as [number, number]

/** Where layout put it: its box without the translate and scale it may be carrying mid-morph. */
function layoutBox(el: Element): DOMRect {
  const box = el.getBoundingClientRect()
  const style = getComputedStyle(el)
  const [x = '0', y = '0'] = style.translate.split(' ')
  const size = Number.parseFloat(style.scale) || 1
  const [ox, oy] = originOf(style)
  return new DOMRect(
    box.left - (Number.parseFloat(x) || 0) - ox * (1 - size),
    box.top - (Number.parseFloat(y) || 0) - oy * (1 - size),
    box.width / size,
    box.height / size,
  )
}

/** The move and the scale that put `el`, laid out at `at`, on `box`. Scaled only when the two are
 * the same shape (a face, an icon): a line of text in a wider box would be stretched. */
function placing(el: Element, at: DOMRect, box: DOMRect): { x: number; y: number; size: number } {
  const wide = box.width / at.width
  const same = Math.abs(wide / (box.height / at.height) - 1) < 0.05
  const size = same && Math.abs(wide - 1) > 0.02 ? wide : 1
  const [ox, oy] = originOf(getComputedStyle(el))
  return {
    x: box.left - at.left - ox * (1 - size),
    y: box.top - at.top - oy * (1 - size),
    size,
  }
}

// Zero alpha only: `rgb(255, 0, 0)` ends in `, 0)` too.
const clear = (colour: string) =>
  colour === 'transparent' || /^rgba\(.*,\s*0\)$|\/\s*0\)$/.test(colour)
// Its fill: its own background, or its box layer's (a vael-ui Button paints on ::before).
function fill(el: Element): string {
  const own = getComputedStyle(el).backgroundColor
  return clear(own) ? getComputedStyle(el, '::before').backgroundColor : own
}

/**
 * The main part sitting on `source`'s box: moved to its centre, clipped to its size and corners,
 * in its colour (both filled), so it reads as the button becoming the panel, not a box on top.
 */
export function onto(
  source: Element,
  main: Element,
  t: MotionTiming,
  clip: MotionTiming = t,
): MotionValues {
  const from = source.getBoundingClientRect()
  const to = layoutBox(main)
  const [iy, ix] = insets(from, to)
  const timed = <V>(value: V) => ({ value, ...t }) as never
  // In px, not a number: a number for `x` mirrors in right-to-left layouts, and this is measured.
  const by = (distance: number) => timed(`${Math.round(distance)}px`)
  const colour = fill(source)
  const own = getComputedStyle(main).backgroundColor
  return {
    x: by(from.left + from.width / 2 - (to.left + to.width / 2)),
    y: by(from.top + from.height / 2 - (to.top + to.height / 2)),
    clipPath: {
      value: `inset(${iy}px ${ix}px round ${drawnRadius(source, from)})`,
      ...clip,
    } as never,
    ...(clear(colour) || clear(own) || colour === own ? {} : { backgroundColor: timed(colour) }),
  }
}

const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)'
const pxOf = (raw: unknown) => Number.parseFloat((raw as { value: string }).value)

/** Elements of the panel with a match in the source under the same `layoutId`. */
export function pairs(source: Element, main: Element): [HTMLElement, Element][] {
  const out: [HTMLElement, Element][] = []
  for (const el of main.querySelectorAll<HTMLElement>('[data-layout-id]')) {
    const match = source.querySelector(`[data-layout-id="${CSS.escape(el.dataset.layoutId!)}"]`)
    if (match) out.push([el, match])
  }
  return out
}

/**
 * Where a matched element sits while the panel is on the source: on its match and at its size, less
 * the panel's own offset, so on the same curve it travels straight between the two.
 */
function carried(
  el: HTMLElement,
  match: Element,
  main: Element,
  panel: MotionValues,
  t: MotionTiming,
): MotionValues {
  // Its place with the panel at rest too: either may be on its way.
  const at = layoutBox(el)
  const shown = main.getBoundingClientRect()
  const rest = layoutBox(main)
  at.x += rest.left - shown.left
  at.y += rest.top - shown.top
  const { x, y, size } = placing(el, at, match.getBoundingClientRect())
  const timed = (value: string) => ({ value, ...t }) as never
  return {
    x: timed(`${Math.round(x - pxOf(panel.x))}px`),
    y: timed(`${Math.round(y - pxOf(panel.y))}px`),
    ...(size !== 1 || getComputedStyle(el).scale !== 'none' ? { scale: timed(`${size}`) } : {}),
  }
}

/**
 * Matched elements still on a `layoutId` trip of their own (two faces changing places), with how
 * each looks right now. The trip is over: left to play, it held them off the way home.
 */
export function midTrip(
  source: Element,
  main: Element,
): [HTMLElement, { translate: string; scale: string }][] {
  return pairs(source, main).flatMap(([el]) => {
    const trips = el.getAnimations().filter((run) => run.id === LAYOUT_ID)
    if (!trips.length) return []
    const shown = el.getBoundingClientRect()
    for (const trip of trips) trip.cancel()
    const { x, y, size } = placing(el, layoutBox(el), shown)
    return [[el, { translate: `${x}px ${y}px`, scale: `${size}` }]]
  })
}

/**
 * The content's place while the panel is on the source: moved by what the clip takes from its start
 * and top, so it stays in the corner of the box you see. Riding on the panel's centre, a heading
 * went out over the top edge, and every row lost its first letters.
 */
function cornered(inside: [number, number], t: MotionTiming, left = 1): MotionValues {
  const timed = (value: number) => ({ value: Math.round(value * left), ...t }) as never
  return { x: timed(inside[1]), y: timed(inside[0]) }
}

const HOLD_ID = 'ui-morph-hold'
let bars: boolean | undefined
/** Scrollbars that take up room, as on Windows. Over the content (a phone, most Macs) they shift nothing. */
function takeRoom(): boolean {
  if (bars !== undefined) return bars
  const probe = document.createElement('div')
  probe.style.cssText = 'position:fixed;visibility:hidden;width:50px;height:50px;overflow:scroll'
  document.body.append(probe)
  bars = probe.offsetWidth > probe.clientWidth
  probe.remove()
  return bars
}
/**
 * The panel's content to fade: everything but the matched elements, and around them, not over.
 * Their box has its content moved, for `ms`: one that fits shows no scrollbars meanwhile.
 */
function around(root: Element, keep: Element[], ms: number): HTMLElement[] {
  const out: HTMLElement[] = []
  // One closed as it opens is held already, and what's in it is out of place.
  if (
    ms &&
    takeRoom() &&
    (root.getAnimations().some((run) => run.id === HOLD_ID) ||
      (getComputedStyle(root).overflowY === 'auto' &&
        root.scrollHeight <= root.clientHeight &&
        root.scrollWidth <= root.clientWidth))
  )
    // A little past its end: a closed panel is still there for a frame or two.
    root.animate({ overflow: ['hidden', 'hidden'] }, { duration: ms + 100, id: HOLD_ID })
  for (const child of root.children) {
    if (keep.includes(child)) continue
    if (keep.some((k) => child.contains(k))) out.push(...around(child, keep, ms))
    else out.push(child as HTMLElement)
  }
  return out
}

type Timed = MotionTiming & { value: string }
/** `panel`'s values, from where the one it replaces had got to, its colour part of the way too. */
function goingOn(
  from: MotionValues,
  panel: MotionValues,
  main: Element,
  left: number,
): MotionValues {
  const { x, clipPath, backgroundColor } = panel as Record<string, Timed | undefined>
  const own = getComputedStyle(main).backgroundColor
  const at = (value: unknown, like = x) => ({ ...like, value }) as never
  return {
    translate: at(from.translate ?? '0px 0px'),
    opacity: at(from.opacity ?? 1),
    clipPath: at(from.clipPath ?? `inset(0px round ${radius(main)})`, clipPath),
    ...(backgroundColor && {
      backgroundColor: at(
        `color-mix(in srgb, ${backgroundColor.value} ${Math.round(left * 100)}%, ${own})`,
      ),
    }),
  }
}

/**
 * Opening: the main part starts as the source itself, on its box and in its colour, and its
 * content fades in once under way. `start` is the engine's (it returns the arrival in ms).
 * Returns the resting clip, read now: a style read after the release would make the clip snap.
 */
export function morphEnter(
  source: HTMLElement,
  main: HTMLElement,
  t: MotionTiming,
  start: (node: HTMLElement, values: MotionValues, t: MotionTiming) => number,
  /** Where the one it replaces was, still closing: it goes on from there. */
  from?: MotionValues,
): string {
  const inside = insets(source.getBoundingClientRect(), layoutBox(main))
  const rest = resting(main, inside)
  // Caught mid-close there's less of the way left to the box's edge.
  const now = String(from ? from.clipPath : getComputedStyle(main).clipPath)
  // 0 on a fresh open, not clipped yet: its content stays put and fades in once under way. Moved
  // out past the edge, WebKit scrolled the panel to what it focused.
  const left = wayLeft(now, inside)
  const { edge, ...clip } = clipTiming(main, t, left > 0.01 ? rest.share / left : rest.share)
  const panel = onto(source, main, t, clip)
  const matched = pairs(source, main)
  // Measured before the panel takes its starting offset.
  const carries = matched.map(([el, match]) => [el, carried(el, match, main, panel, t)] as const)
  shadowIn(main, { duration: clip.duration, edge })
  const landed = start(main, from ? goingOn(from, panel, main, left) : panel, t)
  const share = from ? left : 1
  // Read before anything inside has moved.
  const rested = around(
    main,
    matched.map(([el]) => el),
    landed,
  )
  for (const [el, { x, y, scale }] of carries)
    start(
      el,
      {
        x: { ...(x as Timed), value: `${pxOf(x) * share}px` },
        y: { ...(y as Timed), value: `${pxOf(y) * share}px` },
        ...(scale
          ? { scale: { ...(scale as Timed), value: `${1 + (pxOf(scale) - 1) * share}` } }
          : {}),
      },
      t,
    )
  for (const child of rested)
    start(
      child,
      {
        ...cornered(inside, t, left),
        opacity: { value: 0, duration: 220, easing: EASE_OUT, delay: (landed * 0.25) / 1000 },
      },
      t,
    )
  return rest.clip
}

/**
 * Closing: where the main part and its content go, back onto the source where it is now. A
 * `mirror` (a surface's blob) starts from the same clip.
 */
// The close's cross-fade with its source: its second half, so it lands as one motion.
const LAND_SHARE = 0.5

export function morphLeave(
  source: Element,
  main: HTMLElement,
  t: MotionTiming,
  mirror?: HTMLElement | null,
  /** The close's arrival (ms): the panel fades off the source in its last share, as it lands. */
  arrival = 0,
): [HTMLElement, MotionValues][] {
  shadows.get(main)?.cancel()
  // From its own edge (clip-path can't interpolate from `none`), with transitions off. Caught
  // mid-open, it's already clipped: it carries on from there.
  const clip = `inset(0px round ${radius(main)})`
  for (const el of [main, mirror])
    if (el && getComputedStyle(el).clipPath === 'none') {
      const transition = el.style.getPropertyValue('transition')
      el.style.setProperty('transition', 'none')
      el.style.setProperty('clip-path', clip)
      void el.offsetWidth
      el.style.setProperty('transition', transition)
    }
  const fade = {
    opacity: {
      value: 0,
      duration: arrival * LAND_SHARE,
      delay: (arrival * (1 - LAND_SHARE)) / 1000,
      easing: EASE_OUT,
    },
  }
  const panel = onto(source, main, t)
  const matched = pairs(source, main)
  const corner = cornered(insets(source.getBoundingClientRect(), layoutBox(main)), t)
  return [
    [main, { ...panel, ...fade }],
    ...matched.map(([el, match]): [HTMLElement, MotionValues] => [
      el,
      carried(el, match, main, panel, t),
    ]),
    ...around(
      main,
      matched.map(([el]) => el),
      arrival,
    ).map((child): [HTMLElement, MotionValues] => [
      child,
      { ...corner, opacity: { value: 0, duration: 120, easing: EASE_OUT } },
    ]),
  ]
}

/** The same values, each on the duration `t` sets, eased out (a fade alongside a morph). */
export function along(values: MotionValues, t: MotionTiming): MotionValues {
  const out: Record<string, unknown> = {}
  for (const [key, raw] of Object.entries(values))
    // A timed value (`{ value, … }`) keeps its value; its own timing gives way to `t`.
    out[key] = {
      value: raw && typeof raw === 'object' && 'value' in raw ? raw.value : raw,
      duration: t.duration,
      easing: EASE_OUT,
    }
  return out as MotionValues
}

/**
 * One component's morphs: the element it grew from is hidden while it has "become" the panel.
 * Faded to 0, not visibility: hidden, so focus can return to it when the panel closes.
 */
export function createSession() {
  let hidden: HTMLElement | null = null
  const own = { opacity: '', cursor: '', transition: '' }
  // Its return on the panel's own timeline: a timer runs late when the page is busy.
  let back: Animation | undefined
  // Its matched elements, on their way back into it beside the panel's.
  let riding: Animation[] = []
  // Its own styles back, unchanged ones left alone (an empty longhand would cut a shorthand).
  const put = (el: HTMLElement, prop: string, value: string) =>
    el.style.getPropertyValue(prop) === value ||
    (value ? el.style.setProperty(prop, value) : el.style.removeProperty(prop))
  const hide = (el: HTMLElement) => {
    if (hidden !== el) {
      show()
      for (const prop in own) own[prop as keyof typeof own] = el.style.getPropertyValue(prop)
    }
    back?.cancel()
    hidden = el
    el.style.setProperty('transition', 'none')
    el.style.setProperty('opacity', '0')
    // Still there to the pointer, so a hover card stays open, but nothing to point a hand at.
    el.style.setProperty('cursor', 'default')
  }
  const show = () => {
    const el = hidden
    if (!el) return
    hidden = null
    // Back at once; its own transition returns only after that.
    put(el, 'opacity', own.opacity)
    put(el, 'cursor', own.cursor)
    void getComputedStyle(el).opacity
    put(el, 'transition', own.transition)
    back?.cancel()
  }
  return {
    hidden: () => hidden,
    show,
    /** Opening: the panel takes the source's place at once, and grows out of it. */
    open(
      source: HTMLElement,
      main: HTMLElement,
      t: MotionTiming,
      start: (node: HTMLElement, values: MotionValues, t: MotionTiming) => number,
      hideIt: boolean,
      from?: MotionValues,
    ) {
      // Measured where they rest.
      for (const ride of riding.splice(0)) ride.cancel()
      const rest = morphEnter(source, main, t, start, from)
      if (hideIt) hide(source)
      return rest
    },
    /** Closing: nearly there, the source shows again under the panel, which fades off it as it lands. */
    close(
      source: Element,
      main: HTMLElement,
      t: MotionTiming,
      mirror: HTMLElement | null | undefined,
      arrival: number,
      live: () => boolean,
    ) {
      const morphed = morphLeave(source, main, t, mirror, arrival)
      // Back a frame before the panel starts fading off it: under the panel, early never shows.
      if (morphed.length && hidden && live())
        back = hidden.animate([{ opacity: own.opacity || 1 }], {
          delay: Math.max(0, arrival * (1 - LAND_SHARE) - 16),
          duration: 1,
          fill: 'forwards',
        })
      return morphed
    },
    /** The close has started: what the source and the panel share goes home as one. The source shows
     * again before the panel's has arrived, and the two were seen side by side. */
    ride(source: Element, main: HTMLElement) {
      if (hidden !== source) return
      const shared = pairs(source, main).map(([el, match]) => {
        const from = placing(match, match.getBoundingClientRect(), el.getBoundingClientRect())
        const run = el
          .getAnimations()
          .find((a) => (a as CSSTransition).transitionProperty === 'translate')
        const { duration, easing } = run?.effect?.getTiming() ?? {}
        return [match, from, { duration, easing }] as const
      })
      riding = shared
        .filter(([, , { duration }]) => duration)
        .map(([match, { x, y, size }, t]) =>
          match.animate(
            [
              { translate: `${x}px ${y}px`, scale: `${size}` },
              { translate: '0px 0px', scale: '1' },
            ],
            { ...t, composite: 'add' },
          ),
        )
      if (WEBKIT) follow(riding, main)
    },
  }
}
export type MorphSession = ReturnType<typeof createSession>
