/**
 * This oracle owns the promise that a spring moves as the physics says: `stepSpring` advances a
 * damped spring exactly, and `springEasing` writes that motion as a CSS `linear()` curve that ends
 * when the spring settles. It owns `stepSpring` (src/motion/springStep.ts) and `springEasing`,
 * `springArrival` and `settleFor` (src/motion/springEasing.ts).
 *
 * ```ts
 * stepSpring({ value: 0, velocity: 0 }, 1, 0.1, 1, 0.35) // where a critically damped spring is after 100 ms
 * springEasing('bouncy') // { easing: 'linear(0, …, 1)', duration: 729 }
 * ```
 *
 * The comment said "240Hz substeps keep it exact", but semi-implicit Euler drifted from the spring:
 * 2.35% of the distance on the default spring, 8% on a fast one, 19–26% on a fast, loose one. A
 * loose spring's curve was cut at 5 s and jumped to the end.
 *
 * For every damping ratio (0.1 to 2), response (0.05 to 1 s), start, speed, target and step: the
 * spring lands where the damped oscillator with ω = 2π / response is after that step, within
 * 1e-4 of the distance. For every spring and starting speed, the curve runs until it is within
 * the settle share of its target and nearly still, however long that takes; it first reaches 98%
 * at its arrival; and each point of the curve is the spring's value then.
 *
 * The model integrates the spring's equation with fourth-order Runge–Kutta at a tenth of a
 * millisecond, apart from any closed form.
 *
 * Limits: damping 0.1 and up (0 never settles); the curve's points to 3 decimals.
 */
import fc from 'fast-check'
import { differs, oracleProperty, pass } from '@tanstack/oracles'
import { stepSpring } from '../../src/motion/springStep'
import { settleFor, springArrival, springEasing } from '../../src/motion/springEasing'

interface History {
  damping: number
  response: number
  value: number
  velocity: number
  target: number
  dt: number
  start: number
  distance: number
}
const arbitrary: fc.Arbitrary<History> = fc.record({
  damping: fc.constantFrom(0.1, 0.3, 0.55, 0.8, 0.9, 1, 1.4, 2, -1),
  response: fc.constantFrom(0.05, 0.1, 0.25, 0.32, 0.45, 0.7, 1, 0),
  value: fc.integer({ min: -200, max: 200 }),
  velocity: fc.integer({ min: -2000, max: 2000 }),
  target: fc.integer({ min: -200, max: 200 }),
  dt: fc.constantFrom(1 / 240, 1 / 60, 1 / 30, 0.1, 0.5, 0, -1),
  start: fc.constantFrom(0, 0, 2, -1),
  distance: fc.constantFrom(10, 100, 101, 300, 1000, 5000),
})
// A spring with no response or a negative damping arrives at once.
const broken = (h: History) => !(h.response > 0) || !(h.damping >= 0)

// --- The model: the spring's equation, x'' = −ω²(x − target) − 2ζωx', integrated by RK4. -------

const H = 1e-4
function integrate(
  x: number,
  v: number,
  target: number,
  t: number,
  zeta: number,
  response: number,
) {
  const w = (2 * Math.PI) / response
  const a = (px: number, pv: number) => -w * w * (px - target) - 2 * zeta * w * pv
  const steps = Math.max(1, Math.round(t / H))
  const h = t / steps
  for (let i = 0; i < steps; i++) {
    const k1x = v
    const k1v = a(x, v)
    const k2x = v + (h / 2) * k1v
    const k2v = a(x + (h / 2) * k1x, k2x)
    const k3x = v + (h / 2) * k2v
    const k3v = a(x + (h / 2) * k2x, k3x)
    const k4x = v + h * k3v
    const k4v = a(x + h * k3x, k4x)
    x += (h / 6) * (k1x + 2 * k2x + 2 * k3x + k4x)
    v += (h / 6) * (k1v + 2 * k2v + 2 * k3v + k4v)
  }
  return { x, v }
}
const DT = 1 / 240
const SETTLED = 0.005
function curve(h: History) {
  // 0 to 1, from the starting speed; sampled every 1/240 s until settled.
  const samples = [0]
  let x = 0
  let v = h.start
  let k = 0
  let arrival = -1
  for (;;) {
    k += 1
    ;({ x, v } = integrate(x, v, 1, DT, h.damping, h.response))
    samples.push(x)
    if (arrival < 0 && x >= 0.98) arrival = k
    if (Math.abs(1 - x) < SETTLED && Math.abs(v) < SETTLED * 10) break
  }
  return {
    samples,
    duration: Math.round(k * DT * 1000),
    arrival: Math.round((arrival < 0 ? k : arrival) * DT * 1000),
  }
}
function model(h: History) {
  const step =
    h.dt <= 0
      ? { value: h.value, velocity: h.velocity }
      : broken(h)
        ? { value: h.target, velocity: 0 }
        : (({ x, v }) => ({ value: x, velocity: v }))(
            integrate(h.value, h.velocity, h.target, h.dt, h.damping, h.response),
          )
  const { duration, arrival, samples } = broken(h)
    ? { duration: 0, arrival: 0, samples: [] }
    : curve(h)
  // Half a pixel of a long move, never more than the plain settle share.
  return { step, duration, arrival, samples }
}

// --- The driver. --------------------------------------------------------------------------------

function driver(h: History, observe: (checkpoint: string, value: unknown) => void) {
  try {
    observe(
      'step',
      stepSpring({ value: h.value, velocity: h.velocity }, h.target, h.dt, h.damping, h.response),
    )
    observe('share', settleFor(h.distance))
    if (broken(h)) return
    const spring = { damping: h.damping, response: h.response }
    const { easing, duration } = springEasing(spring, h.start)
    observe('duration', duration)
    observe('arrival', h.start === 0 ? springArrival(spring) : null)
    observe(
      'points',
      easing
        .replace(/^linear\(|\)$/g, '')
        .split(', ')
        .map(Number),
    )
  } catch (error) {
    observe('threw', String(error))
  }
}

// --- Histories. ---------------------------------------------------------------------------------

const at = (o: Partial<History>): History => ({
  damping: 1,
  response: 0.32,
  value: 0,
  velocity: 0,
  target: 1,
  dt: 1 / 30,
  start: 0,
  distance: 100,
  ...o,
})
const constructed = [
  {
    name: 'the default spring, one frame at 30fps',
    enters: ['default'],
    build: () => at({ dt: 0.1, value: 0, target: 100 }),
  },
  {
    name: 'a fast loose spring',
    enters: ['fast loose'],
    build: () => at({ damping: 0.3, response: 0.05, dt: 1 / 60, value: 0, target: 100 }),
  },
  {
    name: 'a slow loose spring that settles after 5 s',
    enters: ['long'],
    build: () => at({ damping: 0.1, response: 1 }),
  },
]
function reached(h: History) {
  return [
    ...(h.damping === 1 && h.response === 0.32 ? ['default'] : []),
    ...(h.damping <= 0.3 && h.response <= 0.1 ? ['fast loose'] : []),
    ...(h.damping === 0.1 && h.response === 1 ? ['long'] : []),
  ]
}

function judge(
  h: History,
  obs: readonly { checkpoint: string; value: unknown }[],
  owed: ReturnType<typeof model>,
) {
  const seen = (c: string) => obs.find((o) => o.checkpoint === c)?.value
  if (seen('threw') !== undefined) return differs('threw', 'spring', seen('threw'), undefined)
  // The settle share: the plain one up to 100 px, then under half a pixel, never under a quarter.
  const share = seen('share') as number
  const shareOk =
    h.distance <= 100
      ? share === 0.005
      : share <= 0.005 && share * h.distance <= 0.5 && share * h.distance > 0.25
  if (!shareOk)
    return differs(
      'share',
      'spring',
      share,
      h.distance <= 100 ? 0.005 : 'under half a pixel of the move',
    )
  const step = seen('step') as { value: number; velocity: number }
  if (typeof step?.value !== 'number') return differs('step', 'spring', step, owed.step)
  const scale = Math.max(1, Math.abs(h.value - h.target), Math.abs(h.velocity) * h.response)
  const off = Math.max(
    Math.abs(step.value - owed.step.value),
    Math.abs(step.velocity - owed.step.velocity) * (h.response / (2 * Math.PI)),
  )
  if (!(off <= 1e-4 * scale)) return differs('step', 'spring', step, owed.step)
  if (broken(h)) return pass
  // Settling can fall a sample either side where the reference and the closed form round apart.
  const duration = seen('duration') as number
  if (!(Math.abs(duration - owed.duration) <= 5))
    return differs('duration', 'spring', duration, owed.duration)
  const arrival = seen('arrival')
  if (h.start === 0 ? !(Math.abs((arrival as number) - owed.arrival) <= 5) : arrival !== null)
    return differs('arrival', 'spring', arrival, owed.arrival)
  const points = seen('points') as number[]
  // About 60 points, every stride-th sample, then the end at exactly 1.
  const ref = owed.samples
  const stride = Math.max(1, Math.round(ref.length / 60))
  const owedPoints = ref.filter((_, i) => i % stride === 0).map((x) => Number(x.toFixed(3)))
  if ((ref.length - 1) % stride === 0) owedPoints[owedPoints.length - 1] = 1
  else owedPoints.push(1)
  // Settling a sample apart moves the stride's grid: then only the ends are judged.
  if (points.length !== owedPoints.length)
    return Math.abs(points.length - owedPoints.length) <= 1 &&
      points[0] === 0 &&
      points.at(-1) === 1
      ? pass
      : differs('points', 'spring', points.length, owedPoints.length)
  const worst = owedPoints.reduce((m, p, i) => Math.max(m, Math.abs(p - points[i]!)), 0)
  return worst <= 0.0015 ? pass : differs('points', 'spring', points, owedPoints)
}

oracleProperty({
  id: 'motion-spring',
  law: {
    statement:
      "For every damping ratio, response, start, speed, target and step, the spring lands where the damped oscillator with ω = 2π / response is after that step, within 1e-4 of the distance; its CSS curve runs until it is within the settle share of its target and nearly still, however long that takes, first reaches 98% at its arrival, and each point is the spring's value then.",
    authority:
      'springStep.ts: "keep it exact"; types.ts Spring: "`damping` below 1 overshoots, `response` is roughly its length in seconds" (Apple\'s damping ratio and response, ω = 2π / response); springEasing.ts: "the time it takes to settle", "When the spring first reaches its target"; user decision 2026-12-04: exact spring, settle instead of a 5 s cut.',
    limits: 'Damping 0.1 to 2, response 0.05 to 1 s; curve points to 3 decimals.',
  },
  owns: [
    'src/motion/springStep.ts#stepSpring',
    'src/motion/springEasing.ts#springEasing',
    'src/motion/springEasing.ts#springArrival',
    'src/motion/springEasing.ts#sampleSpring',
    'src/motion/springEasing.ts#compileSpring',
    'src/motion/springEasing.ts#settleFor',
  ],
  histories: {
    arbitrary,
    states: ['default', 'fast loose', 'long'],
    runs: 120,
    fixedSeeds: [20261204],
    constructed,
  },
  resolve: (h: History) => h,
  model,
  reached,
  driver,
  check: (h, obs, owed) => judge(h, obs, owed) ?? pass,
  calibrations: [
    {
      name: 'the Euler step on a fast loose spring',
      law: 'spring',
      history: { constructed: 'a fast loose spring' },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'step' ? { ...o, value: { value: 120, velocity: 0 } } : o,
        ),
    },
  ],
})
