// `animate()` playing on one element, loaded on first use: from where it is to your values (or
// through your keyframes), on the app's spring, and left there as inline style, as GSAP and
// motion do. A new call stops only the values it names, from wherever they are.
import { throughAuto } from './autoSize'
import { smooth, wipe } from './smooth'
import { holdPseudo, restPseudo } from './pseudoHold'
import { prefersReducedMotion } from '../composables/dom'
import { staggerAt } from './playable'
import { repeating } from './repeatPlan'
import { motionOffAt, motionSpringAt } from './styleHolder'
import { easingOf, resolveTiming, track } from './timing'
import type { SequenceAt, SequenceStep } from './animate'
import type { AnimateOptions, MotionTiming, MotionValues, Spring, TweenOptions } from './types'
import { motionWarn as warn } from './warn'
import {
  cssName,
  groupValues,
  plainValues,
  preparePath,
  repeatOf,
  toKeyframe,
  toKeyframes,
} from './values'
import { axesApart, splitAxis, translateOf } from './translate'

// What only fades under reduced motion; the rest goes straight to its end.
const FADES = /^(opacity|.*[cC]olor|fill|stroke)$/
const last = (raw: unknown) => (Array.isArray(raw) ? raw[raw.length - 1] : raw)
const playing = new WeakMap<Element, Animation[]>()

type Axis = 'x' | 'y'
/** What a run animates: CSS properties, or axes of `translate`. */
type Owns = { props: Set<string>; axes?: Axis[] }
const owns = new WeakMap<Animation, Owns>()
type Mine = { x?: string; y?: string; runs: Set<Animation>; spans: [number, number][] }
/** A sequence in the making, per element: where each axis ends so far, its runs and their spans. */
export type SequencePlan = Map<Element, Mine>

const AXIS = { x: 0, y: 1 } as const
/** One axis of the element's own `translate`, the other left as it is. */
function setAxis(el: HTMLElement, axis: Axis, value: string) {
  const parts = translateOf(el.style.translate || getComputedStyle(el).translate)
  parts[AXIS[axis]] = value
  el.style.translate = parts.join(' ')
}
// How far from `base` to `to`, as a length added on top of it.
function gap(to: string, base: string): string {
  const a = /^-?[\d.]+px$/.test(to) ? Number.parseFloat(to) : NaN
  const b = /^-?[\d.]+px$/.test(base) ? Number.parseFloat(base) : NaN
  return Number.isNaN(a) || Number.isNaN(b) ? `calc(${to} - ${base})` : `${a - b}px`
}

/** Moves only `keep`, added on top of `base`; off the compositor, so only overlaps use it. */
function onAxes(run: Animation, keep: Axis[], base: string[]) {
  const effect = run.effect as KeyframeEffect
  const added = effect.composite === 'add'
  effect.setKeyframes(
    effect.getKeyframes().map(({ computedOffset: _, composite: __, ...frame }) => {
      if (frame.translate == null) return frame
      const parts = translateOf(String(frame.translate))
      const moved = ['0px', '0px']
      for (const axis of keep)
        moved[AXIS[axis]] = added ? parts[AXIS[axis]]! : gap(parts[AXIS[axis]]!, base[AXIS[axis]]!)
      return { ...frame, translate: moved.join(' ') }
    }),
  )
  effect.composite = 'add'
  smooth(run)
  owns.get(run)!.axes = keep
}

/** What these values animate: their CSS properties, with x and y apart. */
function keysOf(values: MotionValues): Set<string> {
  const { x, y, ...rest } = plainValues(values) as Record<string, unknown>
  const keys = new Set(Object.keys(toKeyframe(rest as MotionValues)))
  if (x != null) keys.add('x')
  if (y != null) keys.add('y')
  // `translate` itself and x or y share one property.
  if (keys.has('translate')) keys.add('x').add('y')
  if (x != null || y != null) keys.add('translate')
  return keys
}

/** `commitStyles()`; it throws on an element that isn't rendered. */
function keep(run: Animation) {
  const delay = Number(run.effect!.getTiming().delay)
  try {
    // Safari can take a run right at its end for one not started: put it 1ms past it.
    if (run.playState === 'finished' && run.playbackRate > 0)
      run.effect!.updateTiming({ delay: delay - 1 })
    run.commitStyles()
  } catch {}
  run.effect!.updateTiming({ delay })
}

// The element's own style where a run that has ended began, so `reverse()` can take it back there.
const undo = new WeakMap<Animation, [string, string][]>()
const styleOf = (el: HTMLElement, own: Owns | undefined) =>
  (own?.axes ? ['translate'] : [...(own?.props ?? [])]).map((prop): [string, string] => [
    cssName(prop),
    el.style.getPropertyValue(cssName(prop)),
  ])

/** Settled once all of them have ended: seeked or turned round meanwhile, it waits for the new end. */
function whenOver(runs: Animation[], over: () => void) {
  void Promise.all(runs.map((run) => run.finished)).then(
    () =>
      runs.some((run) => run.playState === 'running' || run.playState === 'paused')
        ? whenOver(runs, over)
        : over(),
    () => {},
  )
}

/** Each run's end becomes its element's own style, later runs over earlier ones, and they let go. */
function rest(runs: Animation[]) {
  const now = new Map<Element, string[]>()
  for (const run of runs) {
    const { target } = run.effect as KeyframeEffect
    if (!now.has(target!)) now.set(target!, translateOf(getComputedStyle(target!).translate))
  }
  for (const run of runs) {
    const { target, pseudoElement } = run.effect as KeyframeEffect
    if (pseudoElement) continue
    undo.set(run, styleOf(target as HTMLElement, owns.get(run)))
    settle(run, now.get(target!))
  }
}

/** Keeps where a run is as the element's own style, then cancels it; `now`: translate read first. */
function settle(run: Animation, now?: string[]) {
  // A pseudo-element has no style of its own to keep the end in: its run holds it.
  if ((run.effect as KeyframeEffect | null)?.pseudoElement) return
  const own = owns.get(run)
  const el = (run.effect as KeyframeEffect | null)?.target as HTMLElement | null
  if (own?.axes && el) {
    const at = now ?? translateOf(getComputedStyle(el).translate)
    for (const axis of own.axes) setAxis(el, axis, at[AXIS[axis]]!)
  } else keep(run)
  run.cancel()
}

/**
 * Turns these runs round as one. Those that have ended let go of their elements: they're taken up
 * again, each starting back when the others reach where it ended.
 */
export function turnBack(runs: Animation[]): void {
  const live = runs.filter((run) => run.playState !== 'idle')
  const ended = runs.filter((run) => run.playState === 'idle')
  // Where they all are: with those still playing, else at the end they reached.
  const at = live.length
    ? Math.max(...live.map((run) => Number(run.currentTime ?? 0)))
    : ended[0] && ended[0].playbackRate < 0
      ? 0
      : Math.max(...ended.map((run) => Number(run.effect!.getComputedTiming().endTime)))
  for (const run of live) run.reverse()
  if (!ended.length) return
  const mine = new Set(runs)
  const byEl = new Map<HTMLElement, Animation[]>()
  for (const run of ended) {
    const { target, pseudoElement } = run.effect as KeyframeEffect
    if (pseudoElement) continue
    const el = target as HTMLElement
    byEl.set(el, [...(byEl.get(el) ?? []), run])
  }
  for (const [el, own] of byEl) {
    const keys = own.flatMap((run) => {
      const { axes, props } = owns.get(run)!
      return axes ? [...axes, 'translate'] : [...props]
    })
    giveWay(el, new Set(keys), mine)
    playing.set(el, [...(playing.get(el) ?? []), ...own])
  }
  // What each began over, the last first, so a step with no start of its own finds it again.
  for (const run of [...ended].reverse())
    for (const [prop, value] of undo.get(run) ?? [])
      ((run.effect as KeyframeEffect).target as HTMLElement).style.setProperty(prop, value)
  for (const run of ended) {
    const { target, pseudoElement } = run.effect as KeyframeEffect
    run.reverse()
    run.currentTime = at
    if (pseudoElement)
      whenOver([run], () =>
        restPseudo(target!, pseudoElement, onPseudo.get(target!)?.get(pseudoElement) ?? []),
      )
    void track(run.finished.catch(() => {}))
  }
  whenOver(ended, () => rest(ended))
}

/** Stopped for good where they are: what shows becomes the element's own style, and the runs go. */
export function stopRuns(runs: Animation[]): void {
  const live = runs.filter((run) => run.playState !== 'idle')
  // Read before any is let go: a later run may sit on an earlier one.
  const shown = live.map((run) => {
    const { target, pseudoElement } = run.effect as KeyframeEffect
    const style = getComputedStyle(target!, pseudoElement ?? undefined)
    if (!pseudoElement) return { at: translateOf(style.translate) }
    const look: Keyframe = {}
    for (const prop of owns.get(run)?.props ?? [])
      look[prop] = style.getPropertyValue(cssName(prop))
    return { pseudoElement, look }
  })
  live.forEach((run, i) => {
    const { at, pseudoElement, look } = shown[i]!
    if (!pseudoElement) return settle(run, at)
    holdPseudo((run.effect as KeyframeEffect).target!, pseudoElement, look!)
    run.cancel()
  })
}

/** What's still moving on `el` gives way where `keys` overlap it; the rest of it plays on. */
function giveWay(el: HTMLElement, keys: Set<string>, mine?: Set<Animation>) {
  const now = translateOf(getComputedStyle(el).translate)
  const left: Animation[] = []
  for (const run of playing.get(el) ?? []) {
    const own = owns.get(run)
    if (mine?.has(run) || run.playState === 'idle' || !own) {
      if (run.playState !== 'idle') left.push(run)
      continue
    }
    if (own.axes) {
      const kept = own.axes.filter((axis) => !keys.has(axis))
      if (kept.length === own.axes.length) left.push(run)
      else if (!kept.length) settle(run, now)
      else {
        // The named axis stops where it is; the other plays on, added on top.
        for (const axis of own.axes) if (!kept.includes(axis)) setAxis(el, axis, now[AXIS[axis]]!)
        onAxes(run, kept, translateOf(el.style.translate))
        left.push(run)
      }
      continue
    }
    const shared = [...own.props].filter((prop) => keys.has(prop))
    if (!shared.length) {
      left.push(run)
      continue
    }
    keep(run)
    if (shared.length === own.props.size) {
      run.cancel()
      continue
    }
    // Only the shared values stop: the run plays on without them.
    const effect = run.effect as KeyframeEffect
    effect.setKeyframes(
      effect.getKeyframes().map((frame) => {
        const kept: Keyframe = { ...frame }
        for (const prop of shared) delete kept[prop]
        return kept
      }),
    )
    for (const prop of shared) own.props.delete(prop)
    left.push(run)
  }
  playing.set(el, left)
}

/** Writes a look straight onto the element, as its own style. */
function place(el: HTMLElement, values: MotionValues) {
  const rtl = getComputedStyle(el).direction === 'rtl'
  const { x, y, ...rest } = Object.fromEntries(
    Object.entries(plainValues(values)).map(([k, raw]) => [k, last(raw)]),
  )
  for (const [prop, value] of Object.entries(toKeyframe(rest as MotionValues, rtl)))
    el.style.setProperty(cssName(prop), String(value))
  const moved = translateOf(String(toKeyframe({ x, y } as MotionValues, rtl).translate ?? ''))
  if (x != null) setAxis(el, 'x', moved[0]!)
  if (y != null) setAxis(el, 'y', moved[1]!)
}

// A group's values in two runs: x and y (on `translate`), and the rest.
function parts(values: MotionValues): { values: MotionValues; axes?: Axis[] }[] {
  const { x, y, ...rest } = values as Record<string, unknown>
  const out: { values: MotionValues; axes?: Axis[] }[] = []
  if (Object.keys(rest).length) out.push({ values: rest as MotionValues })
  const axes = (['x', 'y'] as const).filter((axis) => ({ x, y })[axis] !== undefined)
  if (axes.length)
    out.push({ values: Object.fromEntries(axes.map((axis) => [axis, values[axis]])), axes })
  return out
}

/**
 * Plays `values` on `el`, the `index`th of `count` (for `stagger`). Returns the runs it started.
 * What's already moving on `el` gives way only where these values overlap it. In a sequence
 * (`plan`), an element's steps stack: each starts from where the one before it ends, and the
 * sequence keeps the ends once it's over.
 */
export function playOn(
  el: HTMLElement,
  input: MotionValues,
  options: AnimateOptions,
  index: number,
  count: number,
  all?: readonly Element[],
  plan?: SequencePlan,
): Animation[] {
  if (options.pseudoElement)
    return playPseudo(el, options.pseudoElement, input, options, index, count, all, plan)
  preparePath(el, input)
  const mine: Mine = plan?.get(el) ?? { runs: new Set(), spans: [] }
  plan?.set(el, mine)
  giveWay(el, keysOf(input), mine.runs)
  let values = input
  if (motionOffAt(el)) {
    place(el, values)
    return []
  }
  if (prefersReducedMotion()) {
    const moves = Object.fromEntries(Object.entries(values).filter(([k]) => !FADES.test(k)))
    place(el, moves as MotionValues)
    values = Object.fromEntries(
      Object.entries(values).filter(([k]) => FADES.test(k)),
    ) as MotionValues
  }
  const rtl = getComputedStyle(el).direction === 'rtl'
  const style = getComputedStyle(el)
  const spring = motionSpringAt(el)
  const delay = ((options.delay ?? 0) + staggerAt(options.stagger, index, count, el, all)) * 1000
  const runs: Animation[] = []
  for (const group of groupValues(values).flatMap(axesApart))
    for (const part of parts(group.values)) {
      const own = { ...options, ...group.timing } as MotionTiming & AnimateOptions
      const { duration, easing } = resolveTiming(el, own, spring)
      // Keyframes as given; a plain value goes from what's on screen now.
      const arrays = Object.fromEntries(
        Object.entries(part.values).filter(([, v]) => Array.isArray(v)),
      )
      const plain = Object.fromEntries(
        Object.entries(part.values).filter(([, v]) => !Array.isArray(v)),
      )
      const to = toKeyframe(plain as MotionValues, rtl)
      // In a sequence it starts from whatever is under it then (an earlier step's end): no value.
      const from: Keyframe = {}
      if (!plan)
        for (const prop of Object.keys(to)) from[prop] = style.getPropertyValue(cssName(prop))
      const sequence = Object.keys(arrays).length
        ? toKeyframes(arrays as MotionValues, rtl, {
            easing: easingOf(el, own.easing),
            times: own.times,
          })
        : undefined
      let frames = sequence
        ? sequence.map((frame, i) =>
            i === 0
              ? { ...from, ...frame }
              : i === sequence.length - 1
                ? { ...frame, ...to }
                : frame,
          )
        : [from, to]
      // An axis it doesn't name stays where it is (or where the sequence leaves it).
      let base: string[] = []
      let ends: string[] = []
      if (part.axes) {
        if (!el.style.translate) el.style.translate = translateOf(style.translate).join(' ')
        const inline = translateOf(el.style.translate)
        base = [mine.x ?? inline[0]!, mine.y ?? inline[1]!]
        frames = frames.map((frame) => {
          if (frame.translate == null) return frame
          ends = translateOf(String(frame.translate))
          for (const axis of ['x', 'y'] as const)
            if (!part.axes!.includes(axis)) ends[AXIS[axis]] = base[AXIS[axis]]!
          return { ...frame, translate: ends.join(' ') }
        })
      }
      const pair = frames.length === 2 && !own.times
      const steps = pair ? frames.map(({ easing: _, ...step }) => ({ ...step, easing })) : frames
      const repeats = repeating(steps, duration, own)
      wipe([[el, frames[0]!]])
      const run = smooth(
        el.animate(
          repeats?.frames ??
            (pair
              ? throughAuto(
                  el,
                  frames.map(({ easing: _, ...s }) => s),
                )
              : frames),
          {
            duration: repeats?.duration ?? duration,
            easing: pair && !repeats ? easing : 'linear',
            delay: delay + group.delay * 1000,
            fill: 'both',
            ...(repeats ?? repeatOf(own)),
          },
        ),
      )
      // Else the browser drops a finished run that a later one covers, even an added one.
      run.persist()
      owns.set(run, {
        axes: part.axes,
        props: new Set(
          frames
            .flatMap((f) => Object.keys(f))
            .filter((k) => !part.axes && !/^(offset|easing|composite)$/.test(k)),
        ),
      })
      if (part.axes) {
        // Moving while another run moves translate: added on top, so neither resets the other.
        const timing = run.effect!.getComputedTiming()
        const span: [number, number] = [Number(timing.delay ?? 0), Number(timing.endTime)]
        const live = (playing.get(el) ?? []).some(
          (other) => owns.get(other)?.axes && other.playState !== 'idle' && !mine.runs.has(other),
        )
        // Timed apart in one call too: `fill` has each hold the other's axis from the start.
        const apart = runs.some((other) => owns.get(other)?.axes)
        if (live || apart || mine.spans.some(([a, b]) => a < span[1] && span[0] < b))
          onAxes(run, part.axes, base)
        if (plan) {
          mine.spans.push(span)
          for (const axis of part.axes) mine[axis] = ends[AXIS[axis]]
        }
      }
      const onRepeat = own.onRepeat
      if (onRepeat)
        void import('./repeat').then((kit) =>
          kit.onRepeats(run, onRepeat, repeats?.every ?? duration),
        )
      // Done: the end stays as its own style, and the run lets go (a sequence does it at its end).
      if (!plan) whenOver([run], () => rest([run]))
      // settled() waits for it, unless it loops forever.
      if (Number.isFinite(run.effect?.getTiming().iterations))
        void track(run.finished.catch(() => {}))
      mine.runs.add(run)
      runs.push(run)
    }
  playing.set(el, [...(playing.get(el) ?? []), ...runs])
  return runs
}

// Runs on each element's pseudo-elements, by pseudo-element.
const onPseudo = new WeakMap<Element, Map<string, Animation[]>>()

/**
 * `playOn` for one of `el`'s pseudo-elements. Its runs keep their ends until all of them are done,
 * then a rule of ours holds them; a later run that covers all a run's values replaces it. x and y
 * share one `translate`.
 */
function playPseudo(
  el: HTMLElement,
  pseudo: string,
  input: MotionValues,
  options: AnimateOptions,
  index: number,
  count: number,
  all?: readonly Element[],
  plan?: SequencePlan,
): Animation[] {
  const mine: Mine = plan?.get(el) ?? { runs: new Set(), spans: [] }
  plan?.set(el, mine)
  const style = getComputedStyle(el, pseudo)
  const rtl = getComputedStyle(el).direction === 'rtl'
  // x and y as one translate, an axis it doesn't name kept where it is.
  const frameOf = (values: Record<string, unknown>) => {
    const { x, y, ...rest } = values
    const frame: Keyframe = toKeyframe(rest as MotionValues, rtl)
    if (x != null || y != null) {
      const now = translateOf(style.translate)
      const to = translateOf(
        String(toKeyframe({ x: x ?? 0, y: y ?? 0 } as MotionValues, rtl).translate),
      )
      frame.translate = `${x != null ? to[0] : now[0]} ${y != null ? to[1] : now[1]}`
    }
    return frame
  }
  // Motion off: all of it lands at once; reduced motion: all but fades and colours.
  const plain = Object.entries(plainValues(input) as Record<string, unknown>)
  let values = input as Record<string, unknown>
  let instant: Record<string, unknown> = {}
  if (motionOffAt(el)) [instant, values] = [Object.fromEntries(plain), {}]
  else if (prefersReducedMotion()) {
    instant = Object.fromEntries(plain.filter(([k]) => !FADES.test(k)))
    values = Object.fromEntries(Object.entries(values).filter(([k]) => FADES.test(k)))
  }
  const spring = motionSpringAt(el)
  const delay = ((options.delay ?? 0) + staggerAt(options.stagger, index, count, el, all)) * 1000
  type Play = { frames: Keyframe[]; timing: KeyframeAnimationOptions; every?: number }
  const plays: (Play & { onRepeat?: (count: number) => void })[] = []
  if (Object.keys(instant).length) {
    const end = Object.fromEntries(Object.entries(instant).map(([k, v]) => [k, last(v)]))
    plays.push({ frames: [frameOf(end)], timing: { duration: 0 } })
  }
  const groups = groupValues(values as MotionValues)
    .flatMap(axesApart)
    .flatMap((group) => parts(group.values).map((part) => ({ ...group, values: part.values })))
  const moves = groups.filter(({ values: { x, y } }) => x != null || y != null)
  for (const group of groups) {
    if (!Object.keys(group.values).length) continue
    const own = { ...options, ...group.timing } as MotionTiming & AnimateOptions
    const { duration, easing } = resolveTiming(el, own, spring)
    const entries = Object.entries(group.values)
    const arrays = Object.fromEntries(entries.filter(([, v]) => Array.isArray(v)))
    const to = frameOf(Object.fromEntries(entries.filter(([, v]) => !Array.isArray(v))))
    // From what's on screen now; in a sequence, from whatever the step before leaves.
    const from: Keyframe = {}
    if (!plan)
      for (const prop of Object.keys(to)) from[prop] = style.getPropertyValue(cssName(prop))
    const sequence = Object.keys(arrays).length
      ? toKeyframes(arrays as MotionValues, rtl, {
          easing: easingOf(el, own.easing),
          times: own.times,
        })
      : undefined
    const frames = sequence
      ? sequence.map((frame, i) =>
          i === 0 ? { ...from, ...frame } : i === sequence.length - 1 ? { ...frame, ...to } : frame,
        )
      : [from, to]
    // Timed apart, the second adds its axis onto the first.
    const composite = moves.indexOf(group) > 0 ? ('add' as const) : undefined
    if (moves.length > 1 && moves.includes(group))
      for (const frame of frames) {
        if (frame.translate == null) continue
        const { held, added } = splitAxis(frame, group.values, translateOf(style.translate))
        frame.translate = composite ? added : held
      }
    const pair = frames.length === 2 && !own.times
    const steps = pair ? frames.map(({ easing: _, ...step }) => ({ ...step, easing })) : frames
    const repeats = repeating(steps, duration, own)
    plays.push({
      frames: repeats?.frames ?? (pair ? frames.map(({ easing: _, ...s }) => s) : frames),
      timing: {
        duration: repeats?.duration ?? duration,
        easing: pair && !repeats ? easing : 'linear',
        delay: delay + group.delay * 1000,
        composite,
        ...(repeats ?? repeatOf(own)),
      },
      every: repeats?.every ?? duration,
      onRepeat: own.onRepeat,
    })
  }
  const byPseudo = onPseudo.get(el) ?? new Map<string, Animation[]>()
  onPseudo.set(el, byPseudo)
  const keys = new Set(plays.flatMap((p) => p.frames.flatMap((f) => Object.keys(f))))
  keys.delete('offset')
  keys.delete('easing')
  // What these values cover entirely gives way; the rest plays on under them.
  const left = (byPseudo.get(pseudo) ?? []).filter((run) => {
    if (mine.runs.has(run) || run.playState === 'idle') return run.playState !== 'idle'
    const props = owns.get(run)?.props
    if (props && [...props].every((p) => keys.has(p))) {
      run.cancel()
      return false
    }
    return true
  })
  const runs = plays.map(({ frames, timing, every, onRepeat }) => {
    const run = smooth(el.animate(frames, { ...timing, fill: 'both', pseudoElement: pseudo }))
    // At rest, the ends go into a rule of ours (pseudoHold.ts) and the runs go.
    void run.finished.then(
      () => restPseudo(el, pseudo, byPseudo.get(pseudo) ?? []),
      () => {},
    )
    owns.set(run, {
      props: new Set(
        frames.flatMap((f) => Object.keys(f)).filter((k) => !/^(offset|easing|composite)$/.test(k)),
      ),
    })
    if (onRepeat) void import('./repeat').then((kit) => kit.onRepeats(run, onRepeat, every!))
    if (Number.isFinite(run.effect?.getTiming().iterations))
      void track(run.finished.catch(() => {}))
    mine.runs.add(run)
    return run
  })
  byPseudo.set(pseudo, [...left, ...runs])
  return runs
}

type Placed = { start: number; length: number }

/** Where a step starts, in seconds from the sequence's start. */
function placeOf(
  at: SequenceAt | undefined,
  before: Placed,
  named: Map<string, Placed>,
  steps: readonly SequenceStep[],
): number {
  const end = before.start + before.length
  if (at === undefined) return end
  if (typeof at === 'number') return Math.max(0, at)
  if (/^[+-]\d/.test(at)) return Math.max(0, end + Number.parseFloat(at))
  if (/^\d+(\.\d+)?%$/.test(at)) return before.start + (before.length * Number.parseFloat(at)) / 100
  const [name, share] = at.split(':')
  const step = named.get(name!)
  if (!step) {
    if (process.env.NODE_ENV !== 'production')
      warn(
        steps.some((each) => each[2]?.name === name)
          ? `animate(): the step named '${name}' comes later in the list; move it above the step that starts from it.`
          : `animate(): no step is named '${name}'; this step starts after the one before it.`,
      )
    return end
  }
  return step.start + (share ? (step.length * Number.parseFloat(share)) / 100 : 0)
}

const endless = (run: Animation) => !Number.isFinite(run.effect?.getTiming().iterations)

/**
 * A sequence: each step after the one before, or where its `at` puts it. Every run is held to the
 * sequence's length, so seeking, reversing and the end move them together.
 */
export function playSequence(
  steps: readonly SequenceStep[],
  elementsOf: (target: SequenceStep[0]) => HTMLElement[],
  delay = 0,
): Animation[] {
  const all: Animation[] = []
  const named = new Map<string, Placed>()
  const touched: SequencePlan = new Map()
  let before: Placed = { start: delay, length: 0 }
  for (const [target, values, options = {}] of steps) {
    const { at, name, ...own } = options
    const start = typeof at === 'number' ? at + delay : placeOf(at, before, named, steps)
    const els = elementsOf(target)
    const runs = els.flatMap((el, i) =>
      playOn(el, values, { ...own, delay: start + (own.delay ?? 0) }, i, els.length, els, touched),
    )
    // Its length: to its last element's end (one run, for one that loops).
    let end = start
    for (const run of runs) {
      const timing = run.effect!.getComputedTiming()
      const ms = endless(run)
        ? Number(timing.delay ?? 0) + Number(timing.duration ?? 0)
        : Number(timing.endTime ?? 0)
      end = Math.max(end, ms / 1000)
    }
    before = { start, length: end - start }
    if (name) named.set(name, before)
    all.push(...runs)
  }
  const finite = all.filter((run) => !endless(run))
  const total = Math.max(0, ...finite.map((run) => Number(run.effect!.getComputedTiming().endTime)))
  for (const run of finite)
    run.effect!.updateTiming({
      endDelay: total - Number(run.effect!.getComputedTiming().endTime),
    })
  // Over: each step's end stays as its own style, later steps over earlier ones.
  if (finite.length === all.length && all.length) whenOver(all, () => rest(all))
  return all
}

/**
 * A number from `from` to `to`: an animation with no element, so the browser eases it as it would
 * a style (any easing, a spring as `linear()`), and its progress is the value each frame. `spring`
 * is the app's, used when `options` sets no timing.
 */
export function tweenOn(
  from: number,
  to: number,
  options: TweenOptions,
  onUpdate: (value: number) => void,
  spring?: Spring,
): Animation | undefined {
  const { duration, easing } = resolveTiming(document.documentElement, options, spring)
  const effect = new KeyframeEffect(null, null, {
    duration,
    easing,
    delay: (options.delay ?? 0) * 1000,
    fill: 'both',
  })
  const run = new Animation(effect, document.timeline)
  const tick = () => {
    if (run.playState === 'idle') return
    // The sum rounds: 0.3 to 0.9 would end on 0.9000000000000001.
    if (run.playState === 'finished') return onUpdate(to)
    const progress = effect.getComputedTiming().progress ?? 1
    onUpdate(from + (to - from) * progress)
    requestAnimationFrame(tick)
  }
  run.play()
  requestAnimationFrame(tick)
  void run.finished.then(
    () => onUpdate(to),
    () => {},
  )
  return run
}
