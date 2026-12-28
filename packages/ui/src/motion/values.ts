// MotionValues → WAAPI keyframes. Pure, so both builds can share or bundle it.
import type { MotionTiming, MotionValues, TimedValue } from './types'

/** `{ value, …timing }` rather than a plain value or keyframes. playable.ts's twin: the states player loads without it. */
export function isTimed(raw: unknown): raw is TimedValue<unknown> {
  return typeof raw === 'object' && raw !== null && !Array.isArray(raw) && 'value' in raw
}

/** A value without its own timing. */
export const plain = (raw: unknown): unknown => (isTimed(raw) ? raw.value : raw)
/** A camelCase key as its CSS property name. */
export const cssName = (key: string): string => key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)

// What eases instead of springing: how it looks, not where or how big it is (as motion does).
const FADES = /^(opacity|filter|boxShadow|fill|stroke|.*[cC]olor)$/

const px = (value: unknown): string =>
  typeof value === 'number' ? `${value}px` : String(value ?? 0)
const first = (value: unknown): unknown => (Array.isArray(value) ? value[0] : value)
// A custom property (`--count`) keeps its name; the rest go camelCase for WAAPI.
const camel = (key: string): string =>
  key.startsWith('--') ? key : key.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())

/** The values with any per-value timing stripped. */
export function plainValues(values: MotionValues): MotionValues {
  const out: Record<string, unknown> = {}
  for (const [key, raw] of Object.entries(values)) out[key] = plain(raw)
  return out as MotionValues
}

export interface ValueGroup {
  values: MotionValues
  /** Unset: the element's own timing. */
  timing?: MotionTiming
  /** Seconds, on top of the element's delay. */
  delay: number
}

/** Values sharing the element's timing first, then a group per timing of their own. */
export function groupValues(values: MotionValues): ValueGroup[] {
  const shared: Record<string, unknown> = {}
  const own: ValueGroup[] = []
  const timed: Record<string, ValueGroup> = {}
  for (const [key, raw] of Object.entries(values)) {
    if (!isTimed(raw)) shared[key] = raw
    else {
      const { value, delay = 0, ...timing } = raw
      // The same timing is one run: x and y share a property, and a run each would hide the first.
      // A callback (`onRepeat`) is each value's own.
      const id = JSON.stringify([delay, timing], (_, v) =>
        typeof v === 'function' ? own.length : v,
      )
      if (!timed[id]) {
        timed[id] = {
          values: {},
          timing: Object.keys(timing).length ? (timing as MotionTiming) : undefined,
          delay,
        }
        own.push(timed[id])
      }
      Object.assign(timed[id].values, { [key]: value })
    }
  }
  return [{ values: shared as MotionValues, delay: 0 }, ...own]
}

/** One keyframe from a state. `x` mirrors in right-to-left layouts. `axis` names where x and y go. */
// Plain numbers: these stay numbers (a custom property's, as its syntax says), `rotate` is degrees,
// and any other property is px.
// Properties whose CSS value is a plain number, by their whole name (`flexBasis` is a length).
const UNITLESS =
  /^(--|(opacity|scale|zIndex|order|flex(Grow|Shrink)?|fontWeight|lineHeight|zoom|(fill|stroke|flood|stop)Opacity|columnCount|strokeMiterlimit|aspectRatio)$)/
/** A value for a keyframe: `width: 100` is `100px`, `rotate: 45` is `45deg`. */
export const cssValue = (key: string, value: unknown): string =>
  typeof value !== 'number' || UNITLESS.test(key)
    ? `${value}`
    : `${value}${key === 'rotate' ? 'deg' : 'px'}`

// Turns, one-axis scales and skews with no CSS property of their own, composed into `transform`
// in this order.
const TURNS = ['perspective', 'rotateX', 'rotateY', 'scaleX', 'scaleY', 'scaleZ', 'skewX', 'skewY']
const turnUnit = (key: string) =>
  key === 'perspective' ? 'px' : key.startsWith('scale') ? '' : 'deg'
// Stroke drawing, on a path normalized to a length of 1 (`pathLength="1"`).
const PATH = /^path(Length|Offset|Spacing)$/

export function toKeyframe(
  input: MotionValues,
  rtl = false,
  axis: 'translate' | 'transform' = 'translate',
): Keyframe {
  const values = plainValues(input) as Record<string, unknown>
  const frame: Keyframe = {}
  const turns: string[] = []
  for (const [key, raw] of Object.entries(values)) {
    if (key === 'x' || key === 'y' || PATH.test(key) || TURNS.includes(key)) continue
    const value = first(raw)
    // `null`: no keyframe of its own, so it plays from where it is.
    if (value == null) continue
    if (key === 'blur') frame.filter = `blur(${px(value)})`
    else {
      // The unit follows the property, however it's spelled: `'line-height': 2` is `2`.
      const name = camel(key)
      frame[name] = name === 'opacity' && typeof value === 'number' ? value : cssValue(name, value)
    }
  }
  for (const key of TURNS) {
    const value = first(values[key])
    if (value != null)
      turns.push(`${key}(${typeof value === 'number' ? value + turnUnit(key) : value})`)
  }
  const x = first(values.x)
  const y = first(values.y)
  if (x != null || y != null) {
    const mirrored = px(rtl && typeof x === 'number' ? -x : x)
    if (axis === 'translate') frame.translate = `${mirrored} ${px(y)}`
    else turns.unshift(`translate(${mirrored}, ${px(y)})`)
  }
  if (turns.length) frame.transform = turns.join(' ')
  const length = first(values.pathLength)
  const offset = first(values.pathOffset)
  if (length != null) {
    frame.strokeDasharray = `${length} ${first(values.pathSpacing) ?? 1}`
    // A dash of no length still paints its round or square cap, a dot: nothing drawn shows nothing.
    if (values.visibility == null) frame.visibility = Number(length) === 0 ? 'hidden' : 'visible'
  }
  // Its own: keyframes of `pathOffset` alone play apart from a plain `pathLength`.
  if (length != null || offset != null) frame.strokeDashoffset = `${-Number(offset ?? 0)}`
  return frame
}

/** Values that draw a stroke measure the path as 1 long: `pathLength="1"` on the shape. */
export function preparePath(el: Element, ...looks: unknown[]) {
  const draws = looks.some(
    (look) => !!look && typeof look === 'object' && Object.keys(look).some((key) => PATH.test(key)),
  )
  if (!draws || typeof SVGGeometryElement === 'undefined' || !(el instanceof SVGGeometryElement))
    return
  el.setAttribute('pathLength', '1')
  // At rest, drawn in full as a dash: a dash can ease to and from that, never to `none`.
  if (getComputedStyle(el).strokeDasharray === 'none') el.style.strokeDasharray = '1 1'
}

/** How a keyframe sequence plays: each segment's easing (one for all, or one each), where each keyframe falls. */
export interface Sequence {
  easing?: string | string[]
  times?: number[]
}

/**
 * Keyframes for values given as arrays (a shake), or undefined when no value is an array. Play them
 * `linear`: each segment eases on its own (`easing`, ease-in-out by default), and the keyframes
 * fall at `times`, or evenly.
 */
export function toKeyframes(
  input: MotionValues,
  rtl = false,
  sequence: Sequence = {},
): Keyframe[] | undefined {
  const values = plainValues(input)
  const lengths = Object.values(values)
    .filter(Array.isArray)
    .map((list) => list.length)
  if (!lengths.length) return undefined
  // Lists of different lengths each spread over the whole run, as in Motion: `rotate: [-25, 0, 25]`
  // next to five opacity keyframes still turns through 0 halfway.
  if (lengths.some((n) => n !== lengths[0])) return spreadKeyframes(values, rtl, sequence)
  const count = lengths[0]!
  const times = sequence.times?.length === count ? sequence.times : undefined
  return Array.from({ length: count }, (_, i) => {
    const step: Record<string, unknown> = {}
    for (const [key, raw] of Object.entries(values)) {
      step[key] = Array.isArray(raw) ? raw[i] : raw
    }
    const easing = Array.isArray(sequence.easing) ? sequence.easing[i] : sequence.easing
    const frame: Keyframe = {
      ...toKeyframe(step as MotionValues, rtl),
      easing: easing ?? (Array.isArray(sequence.easing) ? 'linear' : 'ease-in-out'),
    }
    if (times) frame.offset = Math.min(1, Math.max(0, times[i]!))
    return frame
  })
}

// Lists of different lengths: each CSS property gets its own evenly spaced keyframes on one run,
// and a keyframe names only the properties with one at its offset. Values that share a property
// (x and y, the turns) keep the longest list's spacing; numbers between their own keyframes are
// interpolated, anything else takes the nearest.
function spreadKeyframes(values: Record<string, unknown>, rtl: boolean, sequence: Sequence) {
  const out = (key: string) =>
    key === 'x' || key === 'y' ? 'translate' : TURNS.includes(key) ? 'transform' : key
  const counts: Record<string, number> = {}
  for (const [key, raw] of Object.entries(values))
    if (Array.isArray(raw)) counts[out(key)] = Math.max(counts[out(key)] ?? 0, raw.length)
  // Exact offsets, one per place (1/3 from three keyframes and from four the same).
  const offsets = new Map<string, number>()
  for (const n of Object.values(counts))
    for (let i = 0; i < n; i++) offsets.set((i / (n - 1 || 1)).toFixed(6), i / (n - 1 || 1))
  const easing = typeof sequence.easing === 'string' ? sequence.easing : 'ease-in-out'
  return [...offsets.values()]
    .sort((a, b) => a - b)
    .map((offset) => {
      const step: Record<string, unknown> = {}
      for (const [key, raw] of Object.entries(values)) {
        const n = counts[out(key)]
        if (!n) step[key] = raw
        else if (Math.abs(offset * (n - 1) - Math.round(offset * (n - 1))) < 1e-4) {
          const list = raw as unknown[]
          const at = offset * (list.length - 1)
          const a = list[Math.floor(at)]
          const b = list[Math.ceil(at)]
          step[key] = !Array.isArray(raw)
            ? raw
            : typeof a === 'number' && typeof b === 'number'
              ? a + (b - a) * (at - Math.floor(at))
              : list[Math.round(at)]
        }
      }
      return { ...toKeyframe(step as MotionValues, rtl), offset, easing }
    })
}

/** How many times keyframes play, and which way: WAAPI's `iterations` and `direction`. */
export const repeatOf = (
  t: { repeat?: number; repeatType?: 'loop' | 'reverse' | 'mirror' } | undefined,
) => ({
  iterations: (t?.repeat ?? 0) + 1,
  direction: (t?.repeatType === 'reverse' ? 'alternate' : 'normal') as PlaybackDirection,
})

/**
 * Movement and size ride a spring; opacity, colour and blur ease, so a wobble never turns anything
 * see-through.
 */
export function splitFrame(frame: Keyframe): { moves: Keyframe; fades: Keyframe } {
  const moves: Keyframe = {}
  const fades: Keyframe = {}
  for (const [key, value] of Object.entries(frame)) (FADES.test(key) ? fades : moves)[key] = value
  return { moves, fades }
}

// What reduced motion keeps: fades and colours, as the CSS engine, `animate()` and states do.
const KEPT_REDUCED = /^(opacity|fill|stroke|.*[cC]olor)$/
/** @internal Whether reduced motion keeps this value: opacity and colours only. */
export const keptReduced = (key: string): boolean => KEPT_REDUCED.test(key)

/** Only opacity and colours survive reduced motion; movement, scale and blur drop. */
export function reduceValues(values: MotionValues): MotionValues {
  return Object.fromEntries(
    Object.entries(values).filter(([key]) => KEPT_REDUCED.test(key)),
  ) as MotionValues
}

/** Entering or leaving under reduced motion: movement drops, and with no opacity left it fades. */
export function reducePresence(values: MotionValues): MotionValues {
  const reduced = reduceValues(values)
  if (Object.keys(values).length && reduced.opacity === undefined) reduced.opacity = 0
  return reduced
}
