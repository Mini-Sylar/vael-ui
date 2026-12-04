/**
 * This oracle owns the promise that a rubber band at the end of a list or a zoomed image swings out
 * by at most `max` px, and never slows a return. It owns
 * `src/composables/gesture.ts#limitOvershoot`.
 *
 * ```ts
 * // 30 px past the end (max 20), flung back inward at 1000 px/s, response 0.4 s.
 * limitOvershoot(30, -1000, 0.4, 20)
 * // → -1000: already heading home faster than it needs to, so it's left alone, not slowed to -471.
 * ```
 *
 * Past `max`, the speed that "lets it come straight back" is a cap on outward speed, not a speed to
 * hand over: an inward fling faster than that is already within the cap.
 *
 * For every position, speed, response and max: the speed handed back is never more outward than
 * the one given ("A speed that would overshoot is lowered"); a speed whose swing stays within `max`
 * is left alone; from within `max` the lowered speed swings out to `max` and no further; from past
 * `max` it is no more outward than -2π/response × past (gesture.ts JSDoc).
 *
 * The model works the swing out in closed form: a critically damped spring from x0 at speed v peaks
 * at t = v / (w (v + w x0)). It shares no code with production.
 *
 * Limits: |past| ≤ 100 px, |speed| ≤ 5000 px/s, response 0.1–1 s, max 1–40 px; production samples
 * the swing, so peaks are compared to 0.25 px.
 */
import fc from 'fast-check'
import { differs, oracleProperty, pass } from '@tanstack/oracles'
import { limitOvershoot } from '../../src/composables/gesture'

interface History {
  past: number
  speed: number
  response: number
  max: number
}
type Plan = History

const TOL = 0.25

// --- The model: the swing in closed form. -------------------------------------------------------

function peakOf(x0: number, v: number, w: number): number {
  const k = v + w * x0
  const t = k !== 0 ? v / (w * k) : -1
  const top = t > 0 ? (x0 + k * t) * Math.exp(-w * t) : -Infinity
  return Math.max(x0, top, 0)
}
function model(plan: Plan) {
  const w = (2 * Math.PI) / plan.response
  return {
    w,
    within: peakOf(plan.past, plan.speed, w) <= plan.max,
    beyond: plan.past > plan.max,
  }
}

// --- The driver. ---------------------------------------------------------------------------------

function driver(plan: Plan, observe: (checkpoint: string, value: unknown) => void) {
  try {
    observe('speed', limitOvershoot(plan.past, plan.speed, plan.response, plan.max))
  } catch (error) {
    observe('speed', { threw: String(error) })
  }
}
const seen = (obs: readonly { checkpoint: string; value: unknown }[], at: string) =>
  obs.find((o) => o.checkpoint === at)?.value

// --- Histories. ---------------------------------------------------------------------------------

const arbitrary: fc.Arbitrary<History> = fc.record({
  past: fc.double({ min: -100, max: 100, noNaN: true }),
  speed: fc.double({ min: -5000, max: 5000, noNaN: true }),
  response: fc.double({ min: 0.1, max: 1, noNaN: true }),
  max: fc.double({ min: 1, max: 40, noNaN: true }),
})
const constructed = [
  {
    name: 'a fast fling home from past max',
    enters: ['beyond', 'inward'],
    build: (): History => ({ past: 30, speed: -1000, response: 0.4, max: 20 }),
  },
  {
    name: 'a fling out from just inside',
    enters: ['lowered'],
    build: (): History => ({ past: 5, speed: 3000, response: 0.4, max: 20 }),
  },
  {
    name: 'a slow drift past max',
    enters: ['beyond'],
    build: (): History => ({ past: 30, speed: 10, response: 0.4, max: 20 }),
  },
]
const histories = {
  arbitrary,
  states: ['beyond', 'inward', 'lowered'],
  runs: 400,
  fixedSeeds: [20261204],
  constructed,
}
function reached(plan: Plan) {
  const m = model(plan)
  return [
    ...(m.beyond ? ['beyond'] : []),
    ...(plan.speed < 0 ? ['inward'] : []),
    ...(!m.within && !m.beyond ? ['lowered'] : []),
  ]
}

// --- The law. -----------------------------------------------------------------------------------

oracleProperty({
  id: 'limit-overshoot-swing',
  law: {
    statement:
      'The speed handed back is never more outward than the one given; a speed whose swing stays within max is left alone; from within max the lowered speed swings out to max and no further; from past max it is capped at -2π/response × past, no slower inward than that and otherwise left alone.',
    authority:
      'gesture.ts limitOvershoot JSDoc: "swings out past its target by at most max px and no further", "A speed that would overshoot is lowered; one that wouldn\'t is left alone", "no more outward speed than lets it come straight back".',
    limits:
      '|past| ≤ 100 px, |speed| ≤ 5000 px/s, response 0.1–1 s, max 1–40 px; peaks compared to 0.25 px.',
  },
  owns: ['src/composables/gesture.ts#limitOvershoot'],
  histories,
  resolve: (h: History): Plan => h,
  model,
  reached,
  driver,
  check: (plan, obs, expected) => {
    const s = seen(obs, 'speed')
    if (typeof s !== 'number') return differs('speed', 'returns a speed', s, 'a number') ?? pass
    const peak = peakOf(plan.past, s, expected.w)
    return (
      differs('speed', 'never faster out', s <= plan.speed + 1e-9, true) ??
      (expected.within ? differs('speed', 'left alone', s, plan.speed) : undefined) ??
      (!expected.within && !expected.beyond
        ? differs('speed', 'swings to max', Math.abs(peak - plan.max) <= TOL, true)
        : undefined) ??
      (expected.beyond
        ? differs('speed', 'comes straight back', s, Math.min(plan.speed, -expected.w * plan.past))
        : undefined) ??
      pass
    )
  },
  calibrations: [
    {
      name: 'the fling home is slowed',
      law: 'never faster out',
      history: { constructed: 'a fast fling home from past max' },
      corrupt: (trace) => trace.map((o) => (o.checkpoint === 'speed' ? { ...o, value: -471 } : o)),
    },
    {
      name: 'the fling out is cut too hard',
      law: 'swings to max',
      history: { constructed: 'a fling out from just inside' },
      corrupt: (trace) => trace.map((o) => (o.checkpoint === 'speed' ? { ...o, value: 0 } : o)),
    },
  ],
})
