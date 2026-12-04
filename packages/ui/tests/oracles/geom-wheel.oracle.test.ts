/**
 * This oracle owns the promise that a wheel (picker or carousel) rests where its layout says: each
 * row's anchor, the range it can rest in, the row ↔ px maps, and the rest a throw comes to. It owns
 * `src/composables/wheelLayout.ts#wheelLayout`.
 *
 * ```ts
 * // Four rows of 10, 200, 10, 10 px, two per rest: rests at rows 0, 2 and 3 (px 0, 210, 220).
 * wheelLayout({ count: 4, sizes: [10, 200, 10, 10], slidesToScroll: 2, ... }).snapNear(100)
 * // → 0, the nearest rest (100 px away), not 210 (110 px away).
 * ```
 *
 * Rounding the float row to a page picks the rest nearest in rows, which is not the rest nearest in
 * px once rows differ in size.
 *
 * For every count, set of sizes, gap, alignment, viewport, loop, containScroll and slidesToScroll:
 * row i sits at the anchor at its start plus its alignment offset; a still wheel rests between the
 * first and last anchors (containScroll: between the first row's start and the last row's end at
 * the anchor); pxOf and rowAt invert each other; and a throw that would stop at px rests on the
 * nearest rest to px (clamped), where the rests are every slidesToScroll-th row and the last row
 * ("Rows per rest", "The position it rests at, for a throw that would stop at px", wheelLayout.ts;
 * `step()` reaches the last row, useWheel.ts).
 *
 * The model lays the rows out from the documented meaning of each input. It shares no code with
 * production.
 *
 * Limits: up to eight rows of 1–200 px, throws within a few laps of the start, 1e-6 px tolerance.
 */
import fc from 'fast-check'
import { differs, oracleProperty, pass } from '@tanstack/oracles'
import { wheelLayout } from '../../src/composables/wheelLayout'
import type { WheelLayoutInput } from '../../src/composables/wheelLayout'

type History = Omit<WheelLayoutInput, 'sizes'> & {
  sizes: number[] | undefined
  px: number
  frac: number
}
interface Plan {
  input: WheelLayoutInput
  px: number
  frac: number
}

const EPS = 1e-6
const round = (x: number) => Math.round(x / EPS) * EPS

// --- The model: the rows laid end to end. --------------------------------------------------------

function model(plan: Plan) {
  const { input } = plan
  const n = input.count
  const size = (i: number) => input.sizes?.[i] ?? input.size
  const into = (i: number) =>
    input.align === 'start' ? 0 : input.align === 'center' ? size(i) / 2 : size(i)
  const anchor: number[] = []
  let start = 0
  for (let i = 0; i < n; i++) {
    anchor.push(start + into(i))
    start += size(i) + input.gap
  }
  const period = start
  const pitch = n ? period / n : input.size + input.gap
  const total = period - input.gap
  const offset =
    input.align === 'start' ? 0 : input.align === 'center' ? input.viewport / 2 : input.viewport
  const contained = input.containScroll && !input.loop && n > 0
  // An empty wheel rests at 0.
  const lo = contained ? offset : (anchor[0] ?? 0)
  const hi = contained ? Math.max(lo, total - input.viewport + offset) : (anchor[n - 1] ?? 0)
  const clamp = (x: number) => (input.loop ? x : Math.min(hi, Math.max(lo, x)))
  const target = clamp(plan.px)
  const every = input.slidesToScroll
  // Every rest a throw may come to, px.
  const rests: number[] = n ? [] : [0]
  if (n && input.loop) {
    const lap = Math.floor((target - anchor[0]!) / period)
    // Enough laps either side to hold a rest when a page is longer than a lap.
    const reach = Math.ceil(every / n) + 1
    for (let l = lap - reach; l <= lap + reach; l++)
      for (let i = 0; i < n; i++)
        if ((((l * n + i) % every) + every) % every === 0) rests.push(anchor[i]! + l * period)
  } else if (n) {
    for (let i = 0; i < n; i++) if (i % every === 0 || i === n - 1) rests.push(clamp(anchor[i]!))
    if (contained) rests.push(lo, hi)
  }
  const nearest = Math.min(...rests.map((r) => Math.abs(r - target)))
  // A float row: a lap either side of a loop; a row past either end of an open run.
  const row = input.loop ? plan.frac * n * 2 - n : plan.frac * (n + 1) - 1
  let rowPx = 0
  if (n && input.loop) {
    const k = ((Math.floor(row) % n) + n) % n
    const next = k + 1 < n ? anchor[k + 1]! : anchor[0]! + period
    rowPx =
      anchor[k]! + Math.floor(row / n) * period + (row - Math.floor(row)) * (next - anchor[k]!)
  } else if (n === 1) {
    rowPx = anchor[0]! + row * pitch
  } else if (n) {
    // Past the ends it carries on at the end pitch.
    const i = Math.min(Math.max(Math.floor(row), 0), n - 2)
    rowPx = anchor[i]! + (row - i) * (anchor[i + 1]! - anchor[i]!)
  }
  return {
    count: n,
    anchor: anchor.map(round),
    period: round(period),
    pitch: round(pitch),
    bounds: input.loop ? null : [round(lo), round(hi)],
    clamped: round(target),
    target,
    rests,
    nearest: round(nearest),
    row: n ? round(row) : 0,
    rawRow: row,
    rowPx: round(rowPx),
  }
}

// --- The driver. ---------------------------------------------------------------------------------

const attempt = <R>(run: () => R): R | { threw: string } => {
  try {
    return run()
  } catch (error) {
    return { threw: String(error) }
  }
}
function driver(plan: Plan, observe: (checkpoint: string, value: unknown) => void) {
  const made = attempt(() => wheelLayout(plan.input))
  if (!made || 'threw' in made) return observe('layout', made ?? { threw: 'no layout' })
  const l = made
  const n = plan.input.count
  const row = model(plan).rawRow
  const look = (at: string, read: () => unknown) => observe(at, attempt(read))
  look('count', () => l.count)
  look('anchor', () => l.anchor.map(round))
  look('period', () => round(l.period))
  look('pitch', () => round(l.pitch))
  look('bounds', () => (plan.input.loop ? null : [round(l.lo), round(l.hi)]))
  look('clamp', () => round(l.clamp(plan.px)))
  look('pxOf rows', () => Array.from({ length: n }, (_, i) => round(l.pxOf(i))))
  look('pxOf', () => round(l.pxOf(row)))
  look('rowAt', () => round(l.rowAt(l.pxOf(row))))
  look('snap', () => l.snapNear(plan.px))
}
const seen = (obs: readonly { checkpoint: string; value: unknown }[], at: string) =>
  obs.find((o) => o.checkpoint === at)?.value

// --- Histories. ---------------------------------------------------------------------------------

const arbitrary: fc.Arbitrary<History> = fc.record({
  count: fc.integer({ min: 0, max: 8 }),
  sizes: fc.option(fc.array(fc.integer({ min: 1, max: 200 }), { maxLength: 8 }), {
    nil: undefined,
  }),
  size: fc.integer({ min: 1, max: 100 }),
  gap: fc.integer({ min: 0, max: 20 }),
  align: fc.constantFrom<'start' | 'center' | 'end'>('start', 'center', 'end'),
  viewport: fc.integer({ min: 1, max: 400 }),
  loop: fc.boolean(),
  containScroll: fc.boolean(),
  slidesToScroll: fc.integer({ min: 1, max: 4 }),
  px: fc.double({ min: -1500, max: 3000, noNaN: true }),
  frac: fc.double({ min: 0, max: 1, noNaN: true, maxExcluded: true }),
})

const base: History = {
  count: 4,
  sizes: undefined,
  px: 0,
  frac: 0.5,
  size: 10,
  gap: 0,
  align: 'start',
  viewport: 50,
  loop: false,
  containScroll: false,
  slidesToScroll: 2,
}
const constructed = [
  {
    // Rests at px 0, 210, 220; a throw to 100 is 100 from 0 and 110 from 210.
    name: 'a throw between unequal pages',
    enters: ['paged', 'unequal'],
    build: (): History => ({ ...base, sizes: [10, 200, 10, 10], px: 100 }),
  },
  {
    name: 'a looping throw between unequal pages',
    enters: ['paged', 'unequal', 'loop'],
    build: (): History => ({ ...base, sizes: [10, 200, 10, 10], loop: true, px: 100, frac: 0.25 }),
  },
  {
    // Rows 0, 2 rest; the last row (3) is a rest too.
    name: 'a throw past the last page',
    enters: ['paged'],
    build: (): History => ({ ...base, px: 29, frac: 0.9 }),
  },
  {
    // Looping, containScroll means nothing: row 3 (px 30) is no rest, rows 2 and 4 are.
    name: 'a looping throw near a row between pages',
    enters: ['paged', 'loop'],
    build: (): History => ({ ...base, loop: true, containScroll: true, px: 29, frac: 0.4 }),
  },
  {
    name: 'an empty wheel',
    enters: ['empty'],
    build: (): History => ({ ...base, count: 0, px: 40, frac: 0.3 }),
  },
]
const histories = {
  arbitrary,
  states: ['paged', 'unequal', 'loop', 'empty'],
  runs: 400,
  fixedSeeds: [20261204],
  constructed,
}
const resolve = ({ px, frac, ...input }: History): Plan => ({ input, px, frac })
function reached(plan: Plan) {
  const sizes = plan.input.sizes ?? []
  return [
    ...(plan.input.slidesToScroll > 1 ? ['paged'] : []),
    ...(new Set(sizes.slice(0, plan.input.count)).size > 1 ? ['unequal'] : []),
    ...(plan.input.loop ? ['loop'] : []),
    ...(plan.input.count === 0 ? ['empty'] : []),
  ]
}

// --- The laws. ----------------------------------------------------------------------------------

oracleProperty({
  id: 'wheel-layout-rests',
  law: {
    statement:
      'Row i sits at its start plus its alignment offset; a still wheel rests between the first and last anchors (containScroll: the first row at the anchor to the last row ending at the viewport end); pxOf and rowAt invert each other; and a throw to px rests on the rest nearest px (clamped), the rests being every slidesToScroll-th row and the last row; an empty wheel rests at 0.',
    authority:
      'wheelLayout.ts: anchor "The position at which row i sits at the anchor", containScroll "Stops with the last row\'s end at the viewport\'s end", slidesToScroll "Rows per rest", snapNear "The position it rests at, for a throw that would stop at px"; useWheel.ts step() reaches the last row; the empty case is the code\'s own `if (!n) return 0`.',
    limits: 'Up to eight rows of 1–200 px, throws within a few laps, 1e-6 px tolerance.',
  },
  owns: ['src/composables/wheelLayout.ts#wheelLayout'],
  histories,
  resolve,
  model,
  reached,
  driver,
  check: (_plan, obs, expected) => {
    const snap = seen(obs, 'snap')
    const isRest = typeof snap === 'number' && expected.rests.some((r) => Math.abs(r - snap) <= EPS)
    return (
      differs('layout', 'lays out', seen(obs, 'layout'), undefined) ??
      differs('count', 'anchors', seen(obs, 'count'), expected.count) ??
      differs('anchor', 'anchors', seen(obs, 'anchor'), expected.anchor) ??
      differs('period', 'anchors', seen(obs, 'period'), expected.period) ??
      differs('pitch', 'anchors', seen(obs, 'pitch'), expected.pitch) ??
      differs('bounds', 'rest range', seen(obs, 'bounds'), expected.bounds) ??
      differs('clamp', 'rest range', seen(obs, 'clamp'), expected.clamped) ??
      differs('pxOf rows', 'anchors', seen(obs, 'pxOf rows'), expected.anchor) ??
      differs('pxOf', 'row to px', seen(obs, 'pxOf'), expected.rowPx) ??
      differs('rowAt', 'px to row', seen(obs, 'rowAt'), expected.row) ??
      differs('snap', 'rests on a rest', isRest, true) ??
      differs(
        'snap',
        'nearest rest',
        round(Math.abs((snap as number) - expected.target)),
        expected.nearest,
      ) ??
      pass
    )
  },
  calibrations: [
    {
      name: 'the throw rests on the far page',
      law: 'nearest rest',
      history: { constructed: 'a throw between unequal pages' },
      corrupt: (trace) => trace.map((o) => (o.checkpoint === 'snap' ? { ...o, value: 210 } : o)),
    },
    {
      name: 'the anchors ignore alignment',
      law: 'anchors',
      history: { constructed: 'a throw past the last page' },
      corrupt: (trace) =>
        trace.map((o) => (o.checkpoint === 'anchor' ? { ...o, value: [1, 11, 21, 31] } : o)),
    },
  ],
})
