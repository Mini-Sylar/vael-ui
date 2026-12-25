// Plays MotionValues on elements with WAAPI. What's running, for settled(), is tracked in timing.ts.
import { smooth } from './smooth'
import { prefersReducedMotion } from '../composables/dom'
import { PRESENCE_ID, SLIDE_ID } from './ids'
import { cssTime, easingOf, resolveTiming, token, track } from './timing'
import type { ResolvedTiming } from './timing'
import type { ValueGroup } from './values'
import type { MotionEngine, MotionValues } from './types'
import { runHook } from './hook'
import {
  cssName,
  groupValues,
  plainValues,
  reducePresence,
  reduceValues,
  splitFrame,
  repeatOf,
  toKeyframe,
  toKeyframes,
} from './values'
import { additive, splitAxis, translateOf } from './translate'
import { repeating } from './repeatPlan'

export { resolveTiming, track } from './timing'
export type { ResolvedTiming } from './timing'

export { PRESENCE_ID }

const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)'
/** Closes get out of the way whatever the spring. */
const EXIT_CAP = 200
const FADE_CAP = 250

// ─── Playing a state ─────────────────────────────────────────────────────────

const canAnimate = (el: Element): el is HTMLElement =>
  typeof (el as HTMLElement).animate === 'function'

/** Stops the enter/leave animations we started on an element (not slides, which add on top). */
export function stopPresence(el: Element): void {
  through.get(el)?.abort()
  through.delete(el)
  if (!canAnimate(el)) return
  for (const animation of el.getAnimations()) if (animation.id === PRESENCE_ID) animation.cancel()
}

export interface PlayOptions {
  direction: 'in' | 'out'
  timing: ResolvedTiming
  /** Seconds before it starts. */
  delay?: number
  reduced?: boolean
  /** A style's engine: your library plays it instead of WAAPI. */
  engine?: MotionEngine
  /** With an engine: where it starts, in vael-ui's names (a replaced part, turning around). */
  from?: Record<string, string | number>
}

// What an engine is playing on each element, stopped like our own when it's interrupted.
const through = new WeakMap<Element, AbortController>()
// What it started there and hasn't finished: a new play meanwhile is a reversal mid-way. Kept a
// frame past a stop, since the leave stops the enter just before it plays.
const moving = new WeakMap<Element, AbortController>()
const rest = (key: string, style: CSSStyleDeclaration): string | number =>
  key === 'x' || key === 'y' ? 0 : key === 'scale' ? 1 : style.getPropertyValue(cssName(key))

/** Where an engine left it on screen, in vael-ui's names: x, y and scale from its transform. */
export function painted(el: Element, values: MotionValues): Record<string, string | number> {
  const style = getComputedStyle(el)
  const m = new DOMMatrix(style.transform === 'none' ? '' : style.transform)
  // `none` parses as NaN: no own translate or scale.
  const [tx, ty] = style.translate.split(' ').map(Number.parseFloat)
  const out: Record<string, string | number> = {}
  for (const [key, raw] of Object.entries(plainValues(values)))
    if (!Array.isArray(raw))
      out[key === 'blur' ? 'filter' : key] =
        key === 'x'
          ? m.m41 + (tx || 0)
          : key === 'y'
            ? m.m42 + (ty || 0)
            : key === 'scale'
              ? Math.hypot(m.a, m.b) * (Number.parseFloat(style.scale) || 1)
              : key === 'blur'
                ? style.filter.replace('none', 'blur(0px)')
                : key === 'opacity'
                  ? Number(style.opacity)
                  : style.getPropertyValue(cssName(key))
  return out
}

/** Plays `values` through your engine, in vael-ui's names, and waits for what it returns. */
function playThrough(
  engine: MotionEngine,
  el: HTMLElement,
  values: MotionValues,
  options: PlayOptions,
  live?: Record<string, string | number>,
) {
  const style = getComputedStyle(el)
  const rtl = style.direction === 'rtl'
  const at: Record<string, string | number> = {}
  const home: Record<string, string | number> = {}
  for (const [key, raw] of Object.entries(plainValues(values))) {
    // Keyframe arrays aren't a from and a to: they stay ours.
    if (Array.isArray(raw) || raw === undefined) continue
    const value = raw as string | number
    if (key === 'blur') {
      at.filter = `blur(${typeof value === 'number' ? `${value}px` : value})`
      home.filter = 'blur(0px)'
    } else {
      at[key] = key === 'x' && rtl && typeof value === 'number' ? -value : value
      home[key] = rest(key, style)
    }
  }
  through.get(el)?.abort()
  const controller = new AbortController()
  through.set(el, controller)
  const { duration, easing, spring } = options.timing
  const [start, to] = options.direction === 'out' ? [home, at] : [at, home]
  const from = live ? { ...start, ...live } : start
  const run = runHook(
    'engine',
    options.direction === 'out' ? 'leave' : 'enter',
    () =>
      engine(el, from, to, {
        duration: duration / 1000,
        delay: options.delay ?? 0,
        easing,
        spring,
      }),
    controller.signal,
    [el],
  )
  moving.set(el, controller)
  // Finished: a later play starts from its own values, not from where this one left it.
  const forget = () => void (moving.get(el) === controller && moving.delete(el))
  const done = () => (controller.signal.aborted ? requestAnimationFrame(forget) : forget())
  void run.then(done, done)
  return track(run)
}

// The clip at rest: `none` can't interpolate to or from an inset.
const NO_CLIP = 'inset(0px)'
const unclipped = (value: string, key: string) =>
  key === 'clipPath' && value === 'none' ? NO_CLIP : value

// One axis through keyframes and the other straight there are two runs, so two groups.
function axesApart(group: ValueGroup): ValueGroup[] {
  const { x, y } = group.values
  if (x == null || y == null || Array.isArray(x) === Array.isArray(y)) return [group]
  const key = Array.isArray(x) ? 'x' : 'y'
  const { [key]: listed, ...values } = group.values
  return [
    { ...group, values },
    { ...group, values: { [key]: listed } },
  ]
}

/**
 * Plays from `values` to the element's own style (in), or from its style to `values` (out).
 * Movement rides the spring; fades ease. Out is quick and quiet. Resolves when done or cancelled.
 */
export function playValues(el: Element, values: MotionValues, options: PlayOptions): Promise<void> {
  if (!canAnimate(el)) return Promise.resolve()
  const reduced = options.reduced ?? prefersReducedMotion()
  const state = reduced ? reducePresence(values) : values
  if (!Object.keys(state).length) {
    stopPresence(el)
    return Promise.resolve()
  }
  if (options.engine) {
    // Caught mid-way: it carries on from what's on screen, read before the old run is stopped.
    const live = options.from ?? (moving.has(el) ? painted(el, state) : undefined)
    stopPresence(el)
    return playThrough(options.engine, el, state, options, live)
  }
  const style = getComputedStyle(el)
  const rtl = style.direction === 'rtl'
  const out = options.direction === 'out'
  // x and y share `translate`; a group timing one of them on its own adds onto it, so no scale
  // or rotate of the element's turns it (`transform`, where adding is unsupported).
  let translateTaken = false
  const groups = groupValues(state)
    .flatMap(axesApart)
    .map((group) => {
      const moves = 'x' in group.values || 'y' in group.values
      const added = moves && translateTaken && additive
      const axis: 'translate' | 'transform' =
        moves && translateTaken && !additive ? 'transform' : 'translate'
      if (moves) translateTaken = true
      // Keyframe arrays play through on their own; the rest go to or from the element's style.
      const listed = Object.entries(group.values).filter(([, v]) => Array.isArray(v))
      const plain = Object.fromEntries(
        Object.entries(group.values).filter(([, v]) => !Array.isArray(v)),
      )
      return {
        ...group,
        added,
        // How far it moves, so a long one's spring settles to the pixel.
        far: Math.max(
          Math.abs(Number.parseFloat(String(plain.x)) || 0),
          Math.abs(Number.parseFloat(String(plain.y)) || 0),
        ),
        frame: toKeyframe(plain as MotionValues, rtl, axis),
        sequence: listed.length
          ? toKeyframes(Object.fromEntries(listed) as MotionValues, rtl, {
              easing: easingOf(el, group.timing?.easing),
              times: (group.timing as { times?: number[] } | undefined)?.times,
            })
          : undefined,
      }
    })
  // Interrupted mid-way, or leaving: start from what's on screen (a height of `auto` measured).
  const interrupted = el.getAnimations().some((a) => a.id === PRESENCE_ID)
  const current = groups.map(({ frame }) => {
    const live: Keyframe = {}
    if (interrupted || out)
      for (const key of Object.keys(frame))
        live[key] = unclipped(style.getPropertyValue(cssName(key)), key)
    return live
  })
  // Timed apart, each axis moves on its own timing only: the first run holds the other axis at
  // `at`, and the added one covers the way from there. Leaving, that's where it is; coming in,
  // where it will rest, read once the look it waited in is off.
  const apart = groups.some((group) => group.added)
  const now = apart && out ? translateOf(style.translate) : undefined
  stopPresence(el)
  if (apart) {
    const at = now ?? translateOf(style.translate)
    groups.forEach((group, i) => {
      for (const frame of [group.frame, current[i]!, ...(group.sequence ?? [])]) {
        if (frame.translate == null) continue
        const { held, added } = splitAxis(frame, group.values, at)
        frame.translate = group.added ? added : held
      }
    })
  }
  const fill: FillMode = out ? 'forwards' : 'backwards'
  // A browser drops a finished run once a later one covers its values, even one only added onto
  // it, and the element would jump back. Two for one place both stay until it has left.
  const keep = (run: Animation) => {
    if (apart && out) run.persist()
    return run
  }
  // vael-ui's exit token: built-in and custom exits agree, and themes can change it.
  const exitMs = cssTime(token(el, 'var(--ui-duration-exit)')) || EXIT_CAP
  const runs: Promise<unknown>[] = []
  groups.forEach((group, i) => {
    const { easing, duration } = group.timing
      ? resolveTiming(el, group.timing, undefined)
      : options.timing
    const delay = Math.max(0, ((options.delay ?? 0) + group.delay) * 1000)
    // Keyframe arrays play through, start to end, each segment eased; repeating forever, they
    // loop until it leaves, and the entrance doesn't wait for them.
    if (group.sequence) {
      const own = group.timing as Parameters<typeof repeatOf>[0] & {
        onRepeat?: (count: number) => void
      }
      const length = out && !group.timing ? exitMs : duration
      const plan = repeating(group.sequence, length, own)
      const repeat = plan ?? repeatOf(own)
      const run = keep(
        smooth(
          el.animate(plan?.frames ?? group.sequence, {
            id: PRESENCE_ID,
            duration: plan?.duration ?? length,
            easing: 'linear',
            delay,
            fill,
            composite: group.added ? 'add' : 'replace',
            ...repeat,
          }),
        ),
      )
      const onRepeat = own?.onRepeat
      if (onRepeat)
        void import('./repeat').then((kit) => kit.onRepeats(run, onRepeat, plan?.every ?? length))
      if (repeat.iterations !== Infinity) runs.push(run.finished)
    }
    const { moves, fades } = splitFrame(group.frame)
    const live = splitFrame(current[i]!)
    // Back to its own style; a clip it doesn't have rests at no inset, as `none` can't be reached.
    const rest = (frame: Keyframe): Keyframe =>
      'clipPath' in frame && style.clipPath === 'none' ? { clipPath: NO_CLIP } : {}
    const frames = (frame: Keyframe, from: Keyframe) => {
      const start = interrupted || out ? from : frame
      return out ? [start, frame] : [start, rest(frame)]
    }
    // Added onto the first: from or to nothing of its own.
    const ZERO = { translate: '0px 0px' }
    const addedFrames = (frame: Keyframe, from: Keyframe) =>
      out ? [ZERO, frame] : [interrupted ? from : frame, ZERO]
    // A value timed on its own keeps its curve; shared values split: moves spring, fades ease.
    const own = !!group.timing
    if (Object.keys(moves).length) {
      const sprung =
        !own && !out && options.timing.spring && group.far > 100
          ? resolveTiming(el, { spring: options.timing.spring }, undefined, group.far)
          : undefined
      runs.push(
        keep(
          smooth(
            el.animate(group.added ? addedFrames(moves, live.moves) : frames(moves, live.moves), {
              id: PRESENCE_ID,
              duration: out && !own ? exitMs : (sprung?.duration ?? duration),
              easing: out && !own ? EASE_OUT : (sprung?.easing ?? easing),
              delay,
              fill,
              composite: group.added ? 'add' : 'replace',
            }),
          ),
        ).finished,
      )
    }
    // Fades: their own timing; leaving, the exit token; on a spring, eased and capped; else yours.
    const sprung = !own && !out && !!options.timing.spring
    if (Object.keys(fades).length)
      runs.push(
        el.animate(frames(fades, live.fades), {
          id: PRESENCE_ID,
          duration: out && !own ? exitMs : sprung ? Math.min(duration, FADE_CAP) : duration,
          easing: (out && !own) || sprung ? EASE_OUT : easing,
          delay,
          fill,
        }).finished,
      )
  })
  return track(
    Promise.all(runs).then(
      () => undefined,
      () => undefined,
    ),
  )
}

/** Plays keyframe arrays once (a shake), on the element's current style. */
export function playKeyframes(
  el: Element,
  values: MotionValues,
  timing: ResolvedTiming,
): Promise<void> {
  if (!canAnimate(el)) return Promise.resolve()
  const reduced = prefersReducedMotion()
  const frames = toKeyframes(
    reduced ? reduceValues(values) : values,
    getComputedStyle(el).direction === 'rtl',
  )
  if (!frames) return Promise.resolve()
  const run = el.animate(frames, {
    id: PRESENCE_ID,
    duration: Math.min(timing.duration, 400),
    easing: 'linear',
  })
  return track(
    run.finished.then(
      () => undefined,
      () => undefined,
    ),
  )
}

// ─── Slides (lists) ──────────────────────────────────────────────────────────

/**
 * Moves an element from where it was (`dx`, `dy` from its new place) to where it now is. Offsets add, so rapid
 * changes stack instead of snapping; without additive support it starts from where it visibly is.
 */
export function slideFrom(
  el: Element,
  dx: number,
  dy: number,
  timing: ResolvedTiming,
): Promise<void> {
  if (!canAnimate(el) || (!dx && !dy) || prefersReducedMotion()) return Promise.resolve()
  const run = smooth(
    el.animate([{ translate: `${dx}px ${dy}px` }, { translate: '0px 0px' }], {
      id: SLIDE_ID,
      duration: timing.duration,
      easing: timing.easing,
      composite: additive ? 'add' : 'replace',
    }),
  )
  return track(
    run.finished.then(
      () => undefined,
      () => undefined,
    ),
  )
}

/** From one state to another, holding the end (a step that waits). `to` undefined means the element's own style. */
export function playBetween(
  el: Element,
  from: MotionValues,
  to: MotionValues | undefined,
  timing: ResolvedTiming,
): Promise<void> {
  if (!canAnimate(el)) return Promise.resolve()
  const reduced = prefersReducedMotion()
  const rtl = getComputedStyle(el).direction === 'rtl'
  const start = toKeyframe(reduced ? reduceValues(from) : from, rtl)
  const end = to ? toKeyframe(reduced ? reduceValues(to) : to, rtl) : {}
  // Fill the end only while held mid-way; the final step lands on the element's own style.
  const before = el.getAnimations().filter((a) => a.id === PRESENCE_ID)
  const run = smooth(
    el.animate([start, end], {
      id: PRESENCE_ID,
      duration: timing.duration,
      easing: timing.easing,
      fill: to ? 'forwards' : 'none',
    }),
  )
  for (const animation of before) animation.cancel()
  return track(
    run.finished.then(
      () => undefined,
      () => undefined,
    ),
  )
}

/** Pins an element at a state before the browser paints, until its own animation takes over. */
export function holdValues(el: Element, values: MotionValues): void {
  if (!canAnimate(el) || !Object.keys(values).length) return
  const frame = toKeyframe(
    prefersReducedMotion() ? reducePresence(values) : values,
    getComputedStyle(el).direction === 'rtl',
  )
  el.animate([frame, frame], { id: PRESENCE_ID, duration: 1, fill: 'forwards' })
}
