// Safari only, loaded by smooth.ts: an animation eased by `linear()` gets the curve's own points as
// keyframes instead, evenly eased, which its compositor can play.
import { isTimed } from './playable'
import { SHOWN_IN } from './smooth'
import { stepSpring } from './springStep'
import type { SpringHandle, SpringOptions } from './useSpringValue'
import { springCurves } from './springEasing'
import { cssName } from './values'

type Stop = [at: number, value: number]
/** The points of a `linear()`: where each sits (0 to 1) and its value. */
export function stopsOf(easing: string): Stop[] {
  const stops: Stop[] = []
  for (const part of easing.slice(7, -1).split(',')) {
    const [value, ...ats] = part.trim().split(/\s+/)
    // `0.5 20% 40%` stays there for a while: two points.
    for (const at of ats.length ? ats : ['']) stops.push([Number.parseFloat(at) / 100, +value!])
  }
  if (Number.isNaN(stops[0]![0])) stops[0]![0] = 0
  const last = stops.length - 1
  if (Number.isNaN(stops[last]![0])) stops[last]![0] = 1
  // One with no place of its own sits evenly between those that have.
  for (let i = 1; i < last; i++) {
    if (!Number.isNaN(stops[i]![0])) continue
    let next = i
    while (Number.isNaN(stops[next]![0])) next++
    stops[i]![0] = stops[i - 1]![0] + (stops[next]![0] - stops[i - 1]![0]) / (next - i + 1)
  }
  return stops
}

const known = new Map<string, Stop[]>()
/** Our spring behind `easing`: Safari tells a curve's points to two places, too coarse to play. */
function springBehind(easing: string): Stop[] | undefined {
  const hit = known.get(easing)
  if (hit) return hit
  const told = stopsOf(easing)
  const exact = springCurves()
    .map(stopsOf)
    .find(
      (stops) =>
        stops.length === told.length &&
        stops.every(([at, value], i) => {
          const [t, v] = told[i]!
          return Math.abs(v - value) < 0.0051 && Math.abs(t - at) < 0.001
        }),
    )
  if (!exact) return undefined
  if (known.size > 64) known.clear()
  known.set(easing, exact)
  return exact
}

const NUMBER = /(-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)([a-z%]*)/gi
// Worth it only when all it moves can be composited.
const COMPOSITED = new Set(['translate', 'scale', 'rotate', 'transform', 'opacity', 'filter'])
const META = new Set(['offset', 'easing', 'composite', 'computedOffset'])

// `none`, written as the other end is: every function at rest.
const restOf = (like: string): string =>
  like.replace(/([a-z0-9]+)\(([^)]*)\)/gi, (_, fn: string, args: string) =>
    /^scale/i.test(fn)
      ? `${fn}(${args.replace(NUMBER, '1')})`
      : `${fn}(${args.replace(NUMBER, '0$2')})`,
  )
function written(prop: string, value: string, other: string): string {
  if (prop === 'transform' || prop === 'filter') return value === 'none' ? restOf(other) : value
  if (value === 'none') value = prop === 'scale' ? '1' : prop === 'rotate' ? '0deg' : '0px'
  if (value.includes('(')) return value
  // One value is both axes of a scale, and the first of a translate.
  if (value.includes(' ')) return value
  return prop === 'scale' ? `${value} ${value}` : prop === 'translate' ? `${value} 0px` : value
}

/** @internal `a` to `b` as a function of how far, or nothing when they aren't written alike. */
export function mixer(prop: string, a: string, b: string): ((p: number) => string) | undefined {
  const from = written(prop, a, b)
  const to = written(prop, b, a)
  if (from === to) return () => to
  if (/matrix|var\(/.test(from + to)) return undefined
  // A filter's functions don't all rest at 0.
  if (prop === 'filter' && !/^(blur\([^)]*\)\s*)+$/.test(to)) return undefined
  const ends = [...from.matchAll(NUMBER)]
  const others = [...to.matchAll(NUMBER)]
  const bones = (text: string) => text.replace(NUMBER, '#')
  if (ends.length !== others.length || bones(from) !== bones(to)) return undefined
  const units: string[] = []
  for (let i = 0; i < ends.length; i++) {
    const [, x, u] = ends[i]!
    const [, y, v] = others[i]!
    if (u !== v && +x! !== 0 && +y! !== 0) return undefined
    units.push(+x! === 0 ? v! : u!)
  }
  return (p) => {
    let i = 0
    return to.replace(NUMBER, () => {
      const x = +ends[i]![1]!
      let now = x + (+others[i]![1]! - x) * p
      if (prop === 'opacity') now = Math.min(1, Math.max(0, now))
      if (prop === 'filter') now = Math.max(0, now)
      return `${+now.toFixed(4)}${units[i++]}`
    })
  }
}

// How far along it is, eased: its own timing says only the time once its points are keyframes.
const easings = new WeakMap<Animation, Stop[]>()
export function eased(run: Animation, progress: number): number | undefined {
  const stops = easings.get(run)
  if (!stops) return undefined
  const next = stops.findIndex(([at]) => at >= progress)
  if (next <= 0) return stops[next < 0 ? stops.length - 1 : 0]![1]
  const [t0, v0] = stops[next - 1]!
  const [t1, v1] = stops[next]!
  return t1 === t0 ? v1 : v0 + ((v1 - v0) * (progress - t0)) / (t1 - t0)
}

const isSpring = (easing: unknown): easing is string =>
  typeof easing === 'string' && easing.startsWith('linear(')

type Frame = Record<string, string | number | null | undefined>
function rewrite(run: Animation, frames: Frame[], whole: string) {
  const effect = run.effect as KeyframeEffect
  const props = Object.keys(frames[0]!).filter((key) => !META.has(key))
  const out: Keyframe[] = []
  const pair = isSpring(whole)
  const spring = pair ? springBehind(whole) : undefined
  for (let i = 0; i < frames.length - 1; i++) {
    const [a, b] = [frames[i]!, frames[i + 1]!]
    const start = Number(a.computedOffset ?? 0)
    const length = Number(b.computedOffset ?? 1) - start
    const easing = pair ? whole : a.easing
    const stops = spring ?? (isSpring(easing) ? springBehind(easing) : undefined)
    const kept = Object.fromEntries(props.map((prop) => [prop, a[prop]]))
    if (!isSpring(easing)) {
      out.push({ ...kept, offset: start, easing: String(easing ?? 'linear') } as Keyframe)
      continue
    }
    const mix = props.map((prop) => [prop, mixer(prop, String(a[prop]), String(b[prop]))] as const)
    // Not a spring of ours, or ends not written alike: the browser plays it as it is.
    if (!stops || mix.some(([, at]) => !at)) return
    for (const [at, value] of stops) {
      // Its last point is the next step's own first.
      if (at >= 1 && i < frames.length - 2) break
      out.push({
        ...Object.fromEntries(mix.map(([prop, to]) => [prop, to!(value)])),
        offset: Math.min(1, start + at * length),
        easing: 'linear',
      })
    }
  }
  if (Number(out[out.length - 1]?.offset) < 1) {
    const last = frames[frames.length - 1]!
    out.push({
      ...Object.fromEntries(props.map((prop) => [prop, last[prop]])),
      offset: 1,
    } as Keyframe)
  }
  effect.setKeyframes(out)
  if (spring) {
    easings.set(run, spring)
    effect.updateTiming({ easing: 'linear' })
  }
}

// Safari draws a move added onto a `translate: none` at twice its distance; onto `0px 0px` it's right.
const ADDED = 'data-ui-added'
let ruled = false
const added = new WeakMap<Element, Set<Animation>>()
const live = (run: Animation) => run.playState === 'running' || run.playState === 'paused'
const addsMove = (run: Animation) => {
  const effect = run.effect as KeyframeEffect | null
  return (
    !!effect?.target &&
    !effect.pseudoElement &&
    effect.composite !== 'replace' &&
    effect.getKeyframes().some((frame) => 'translate' in frame)
  )
}
/** CSS transitions moving `el`: a new base under one would start it over. */
const movesUnder = (el: Element) =>
  el
    .getAnimations()
    .filter(
      (run) =>
        (run as CSSTransition).transitionProperty === 'translate' && run.playState === 'running',
    )
const over = (runs: Animation[]) => Promise.allSettled(runs.map((run) => run.finished))

/** Gives what `runs` add onto a base, in the weakest layer: any offset of the element's own wins. */
function giveBase(runs: Animation[]) {
  const bare: Element[] = []
  for (const run of runs) {
    const el = (run.effect as KeyframeEffect).target!
    const mine = added.get(el)
    if (mine) {
      mine.add(run)
      continue
    }
    // Once the transition has ended: the added move is drawn right on top of one.
    const under = movesUnder(el)
    if (under.length) void over(under).then(() => live(run) && addsMove(run) && giveBase([run]))
    else {
      added.set(el, new Set([run]))
      bare.push(el)
    }
  }
  if (!bare.length) return
  if (!ruled) {
    ruled = true
    const sheet = new CSSStyleSheet()
    sheet.replaceSync(`@layer ui-components { :where([${ADDED}]) { translate: 0px 0px } }`)
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]
  }
  for (const el of bare) {
    el.setAttribute(ADDED, '')
    dropBase(el)
  }
}
function dropBase(el: Element) {
  const runs = [...added.get(el)!].filter(live)
  const busy = runs.length ? runs : movesUnder(el)
  if (busy.length) return void over(busy).then(() => dropBase(el))
  added.delete(el)
  el.removeAttribute(ADDED)
}

// Safari paints a move that ended and is held (`fill`) at its start again for as long as another
// part of the same element still moves. One more run, adding nothing, keeps it where it ended.
const PARTS = { translate: '0px 0px', scale: '1', rotate: '0deg', transform: 'none' }
type Part = keyof typeof PARTS
const moves = new WeakMap<Element, { runs: Map<Animation, Part[]>; keep?: Animation }>()
function partsOf(run: Animation): Part[] {
  const effect = run.effect as KeyframeEffect | null
  if (!effect?.target || effect.pseudoElement || run.playState === 'idle') return []
  const eased = (run as CSSTransition).transitionProperty
  const frames = eased ? [{ [eased]: 0 }] : effect.getKeyframes()
  return (Object.keys(PARTS) as Part[]).filter((part) => frames.some((frame) => part in frame))
}
/** Cancelled, replaced, or over with nothing held. */
const isGone = (run: Animation) =>
  run.playState === 'idle' ||
  run.replaceState === 'removed' ||
  (run.playState === 'finished' && !/forwards|both/.test(run.effect?.getTiming().fill ?? ''))
function prune(runs: Map<Animation, Part[]>) {
  for (const run of runs.keys()) if (isGone(run)) runs.delete(run)
}
const endOf = (run: Animation) =>
  `${run.startTime ?? ''} ${run.effect?.getComputedTiming().endTime}`
function keepHeld(run: Animation) {
  const parts = partsOf(run)
  if (!parts.length) return
  const el = (run.effect as KeyframeEffect).target!
  const mine = moves.get(el) ?? { runs: new Map<Animation, Part[]>() }
  moves.set(el, mine)
  if (mine.runs.has(run)) return
  prune(mine.runs)
  mine.runs.set(run, parts)
  // Under way before the first of them ends: Safari takes a frame or two to show a new run.
  if (new Set([...mine.runs.keys()].map(endOf)).size > 1) keepUp(el)
  const ended = () => {
    prune(mine.runs)
    const left = [...mine.runs.keys()]
    if (left.length > 1 && left.some((other) => other.playState === 'running')) return
    mine.keep?.cancel()
    mine.keep = undefined
  }
  run.finished.then(ended, ended)
}
function keepUp(el: Element) {
  const mine = moves.get(el)!
  const old = mine.keep
  const still = Object.fromEntries(
    [...mine.runs.values()].flat().map((part) => [part, PARTS[part]]),
  )
  // Made anew for each run that joins: it keeps only what's under it.
  mine.keep = el.animate([still, still], {
    id: 'ui-kept',
    duration: 1000,
    iterations: Infinity,
    composite: 'add',
  })
  const swap = () => old?.cancel()
  mine.keep.ready.then(swap, swap)
}

let waiting: Set<Animation> | undefined
/** `run`'s springs as keyframes, with the others started in the same tick. */
export function smoothRun(run: Animation) {
  if (!waiting) {
    waiting = new Set()
    queueMicrotask(flush)
  }
  waiting.add(run)
}

function flush() {
  waiting!.forEach(keepHeld)
  giveBase([...waiting!].filter((run) => live(run) && addsMove(run)))
  const found: { run: Animation; frames: Frame[]; whole: string; open: boolean }[] = []
  for (const run of waiting!) {
    const effect = run.effect as KeyframeEffect | null
    if (!effect?.target || run.playState === 'idle' || run.playState === 'finished') continue
    const whole = effect.getTiming().easing ?? 'linear'
    const frames = effect.getKeyframes() as Frame[]
    if (!isSpring(whole) && !frames.some((frame) => isSpring(frame.easing))) continue
    // A `linear()` over more than two steps bends across them all: left as it is.
    if (!frames.length) continue
    if (Number(frames[0]!.computedOffset) > 0) frames.unshift({ computedOffset: 0 })
    if (Number(frames[frames.length - 1]!.computedOffset) < 1) frames.push({ computedOffset: 1 })
    if (isSpring(whole) && frames.length > 2) continue
    const props = new Set(frames.flatMap((frame) => Object.keys(frame).filter((k) => !META.has(k))))
    if (![...props].some((prop) => COMPOSITED.has(prop))) continue
    if ([...props].some((prop) => !COMPOSITED.has(prop) && prop !== 'transformOrigin')) continue
    const open = frames.some((frame) => [...props].some((prop) => frame[prop] == null))
    // A step of a sequence starts from what's under it when its turn comes: not known until then.
    const wait = Number(effect.getTiming().delay) - Number(run.currentTime ?? 0)
    if (wait > 0 && [...props].some((prop) => frames[0]![prop] == null)) {
      setTimeout(() => smoothRun(run), wait)
      continue
    }
    for (const frame of frames) for (const prop of props) frame[prop] ??= undefined
    found.push({ run, frames, whole, open })
  }
  waiting = undefined
  // An end it leaves out is the element's own look: read with these runs off it, all at once.
  // Added onto another run, what it leaves out adds nothing.
  for (const { run, frames } of found)
    if ((run.effect as KeyframeEffect).composite !== 'replace')
      for (const frame of frames)
        for (const prop of Object.keys(frame)) if (!META.has(prop)) frame[prop] ??= 'none'
  const unsaid = found.filter(
    ({ run, open }) => open && (run.effect as KeyframeEffect).composite === 'replace',
  )
  const targets = unsaid.map(({ run }) => {
    const effect = run.effect as KeyframeEffect
    const at = [effect.target!, effect.pseudoElement] as const
    effect.target = null
    return at
  })
  unsaid.forEach(({ frames }, i) => {
    const style = getComputedStyle(...targets[i]!)
    for (const frame of frames)
      for (const prop of Object.keys(frame))
        if (!META.has(prop)) frame[prop] ??= style.getPropertyValue(cssName(prop))
  })
  unsaid.forEach(({ run }, i) => ((run.effect as KeyframeEffect).target = targets[i]![0]))
  for (const { run, frames, whole } of found) rewrite(run, frames, whole)
}

// CSS transitions on a spring (the engine's, a drawer's, a toast's): once a frame, all that started.
let looked: CSSNumberish | null | undefined
function look() {
  const now = document.timeline.currentTime
  if (now === looked) return
  looked = now
  for (const run of document.getAnimations()) if ('transitionProperty' in run) smoothRun(run)
}
// Those already under way as this loads, too.
look()
document.addEventListener('transitionrun', look, { capture: true, passive: true })

// Still enough to end on: createSpring's own.
const STILL = 0.05
const STEP = 1000 / 120
/**
 * `createSpring` for an element's `translate`, played by the compositor: a row making room for a
 * drag. `css` writes a value as a translate. Where it is and how fast come from the same physics.
 */
export function createMoveSpring(
  el: HTMLElement,
  { damping, response }: SpringOptions,
  css: (value: number) => string,
): SpringHandle {
  let from = { value: 0, velocity: 0 }
  let target = 0
  let began = 0
  let ends = 0
  let flight = [damping, response] as const
  let run: Animation | undefined
  const now = () => Number(document.timeline.currentTime ?? 0)
  const at = (time: number) =>
    run && time < ends
      ? stepSpring(from, target, Math.max(0, time - began) / 1000, ...flight)
      : { value: target, velocity: 0 }
  function rest(value: number) {
    run?.cancel()
    run = undefined
    target = value
    el.style.translate = css(value)
  }
  return {
    get value() {
      return at(now()).value
    },
    get velocity() {
      return at(now()).velocity
    },
    get target() {
      return target
    },
    get isAnimating() {
      return !!run && now() < ends
    },
    set(next, options) {
      if (!Number.isFinite(next)) return
      const velocity = options?.velocity
      if (next === target && velocity === undefined) return
      // From where it will be on screen by the time this shows; until then it goes on as it was.
      const begin = now()
      const start = begin + SHOWN_IN
      const state = at(start)
      if (Number.isFinite(velocity)) state.velocity = velocity!
      const translate: string[] = []
      for (let time = begin; time < start - 1; time += STEP)
        translate.push(css(at(time).value) || '0px 0px')
      const lead = translate.length
      flight = [options?.damping ?? damping, options?.response ?? response]
      let ms = 0
      let step = state
      while (
        ms < 5000 &&
        (Math.abs(step.value - next) >= STILL || Math.abs(step.velocity) >= STILL * 20)
      ) {
        translate.push(css(step.value) || '0px 0px')
        ms += STEP
        step = stepSpring(state, next, ms / 1000, ...flight)
      }
      rest(next)
      if (translate.length === lead) return
      translate.push(css(next) || '0px 0px')
      from = state
      began = start
      ends = start + ms
      run = el.animate({ translate }, { duration: lead * STEP + ms })
      run.startTime = begin
    },
    jump(value) {
      if (Number.isFinite(value)) rest(value)
    },
    stop() {
      rest(at(now()).value)
    },
    // Whoever ends it takes the element over: nothing is written.
    destroy() {
      run?.cancel()
      run = undefined
    },
  }
}

const MOVED = ['x', 'y', 'translate', 'scale', 'rotate', 'transform']
const hidden = (values: Record<string, unknown>) => {
  const raw = values.opacity
  const first = isTimed(raw) ? raw.value : raw
  return Number((Array.isArray(first) ? first[0] : first) ?? 1) === 0
}
/**
 * Safari leaves an element's old paint behind when it's hidden and moved in one go: hidden on its
 * own first, it's cleaned up. Those `values` don't both hide and move are left alone.
 */
export function wipe(all: [el: HTMLElement | SVGElement, values: object][]) {
  const els = all
    .filter(
      ([, values]) => hidden(values as Record<string, unknown>) && MOVED.some((k) => k in values),
    )
    .map(([el]) => el)
  const own = els.map(({ style }) =>
    ['opacity', 'transition'].map(
      (prop) => [prop, style.getPropertyValue(prop), style.getPropertyPriority(prop)] as const,
    ),
  )
  for (const { style } of els) {
    style.setProperty('transition', 'none', 'important')
    style.setProperty('opacity', '0', 'important')
  }
  for (const el of els) void getComputedStyle(el).opacity
  els.forEach(({ style }, i) => {
    for (const [prop, value, priority] of own[i]!)
      if (value) style.setProperty(prop, value, priority)
      else style.removeProperty(prop)
  })
}
