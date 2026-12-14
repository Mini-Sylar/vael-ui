/**
 * This oracle owns the motion maths that runs without a DOM: `mapRange` (src/motion/mapRange.ts),
 * the exit a `v-animate` derives from its `initial` (`exitFrom`, src/motion/layout.ts), the
 * attributes a size change ignores (`quietAttribute`, src/motion/size.ts) and how `animate` splits
 * into live and fixed values (`splitLive`, src/motion/live.ts).
 *
 * ```ts
 * mapRange(150, [0, 300], [0, 1]) // → 0.5
 * exitFrom({ opacity: 0, x: '50%', scale: 0.9 }) // → { opacity: 0, x: '25%', scale: '0.95' }
 * ```
 *
 * The exit is where it went wrong: it halved a distance by its number and dropped its unit, so
 * `x: '50%'` left by `25px` and `y: '2rem'` by `1px`.
 *
 * For every value and pair of ranges (rising, falling, with flat steps, of unequal length),
 * mapRange is the straight line between the neighbouring points, the end value past either end.
 * For every `initial`, the exit fades and comes halfway back in x, y and blur (in their own
 * unit), each scale axis halfway back, or all the way when it began under half. aria-* attributes
 * (but aria-hidden and aria-expanded) and data-ui-* are quiet. A getter, a ref, or `{ value }`
 * holding one is live (with its spring); anything else is fixed.
 *
 * Limits: finite numbers (NaN is reported, not judged: the docs don't say); ranges rise or fall,
 * never both.
 */
import fc from 'fast-check'
import { isRef, shallowRef } from 'vue'
import { differs, oracleProperty, pass } from '@tanstack/oracles'
import { mapRange } from '../../src/motion/mapRange'
import { exitFrom } from '../../src/motion/layout'
import { quietAttribute } from '../../src/motion/size'
import { splitLive } from '../../src/motion/live'

type Len = number | string | undefined
interface History {
  value: number
  from: number[]
  to: number[]
  falling: boolean
  initial?: {
    x?: Len
    y?: Len
    blur?: Len
    scale?: number | string
    opacity?: number
    timedX: boolean
  }
  attribute: string | null
  animate?: {
    kind: 'fixed' | 'getter' | 'ref' | 'value' | 'timed' | 'list'
    spring?: 'snappy' | true
  }[]
}

const len: fc.Arbitrary<Len> = fc.oneof(
  fc.integer({ min: -40, max: 40 }),
  fc.constantFrom('50%', '2rem', '-12px', '8', 'calc(1px + 2%)'),
  fc.constant(undefined),
)
const arbitrary: fc.Arbitrary<History> = fc.record(
  {
    value: fc.integer({ min: -60, max: 60 }),
    // Points apart by 0 to 20: flat steps happen.
    from: fc.array(fc.integer({ min: 0, max: 20 }), { minLength: 0, maxLength: 4 }).map(
      (steps) => steps.reduce<number[]>((out, step) => [...out, (out.at(-1) ?? -30) + step], []),
      (v) => (v as number[]).map((x, i, all) => x - (i ? all[i - 1]! : -30)),
    ),
    to: fc.array(fc.integer({ min: -10, max: 10 }), { minLength: 0, maxLength: 4 }),
    falling: fc.boolean(),
    initial: fc.record(
      {
        x: len,
        y: len,
        blur: len,
        scale: fc.oneof(
          fc.constantFrom(0.9, 0.2, 1.4, 0.5),
          fc.constantFrom('0.9 0.2', '1', 'none'),
        ),
        opacity: fc.constant(0),
        timedX: fc.boolean(),
      },
      { requiredKeys: ['timedX'] },
    ),
    attribute: fc.constantFrom(
      null,
      '',
      'aria-selected',
      'aria-hidden',
      'aria-expanded',
      'aria-activedescendant',
      'data-ui-state',
      'data-state',
      'class',
      'style',
    ),
    animate: fc.array(
      fc.record(
        {
          kind: fc.constantFrom(
            'fixed' as const,
            'getter' as const,
            'ref' as const,
            'value' as const,
            'timed' as const,
            'list' as const,
          ),
          spring: fc.constantFrom('snappy' as const, true as const),
        },
        { requiredKeys: ['kind'] },
      ),
      { maxLength: 3 },
    ),
  },
  { requiredKeys: ['value', 'from', 'to', 'falling', 'attribute'] },
)

// --- The model. ---------------------------------------------------------------------------------

// The ranges as given: a falling one is the rising one written backwards.
function ranges(h: History) {
  const from = h.falling ? [...h.from].reverse() : h.from
  const to = h.falling ? h.to.slice(0, from.length).reverse().concat(h.to.slice(from.length)) : h.to
  return { from, to }
}
// Points pair up by place; extra points on the longer side are unpaired.
function line(value: number, xs: number[], ys: number[]): number {
  const n = Math.min(xs.length, ys.length)
  if (!n) return value
  let pairs = xs.slice(0, n).map((x, i) => [x, ys[i]!] as const)
  if (pairs[n - 1]![0] < pairs[0]![0]) pairs = pairs.reverse()
  if (value <= pairs[0]![0]) return pairs[0]![1]
  // Through each point in turn; on a flat step, the point it reaches first.
  for (let i = 1; i < n; i++) {
    const [x0, y0] = pairs[i - 1]!
    const [x1, y1] = pairs[i]!
    if (value <= x1) return x1 === x0 ? y1 : y0 + ((y1 - y0) * (value - x0)) / (x1 - x0)
  }
  return pairs[n - 1]![1]
}
const halfway = (v: Len) => {
  if (typeof v === 'number') return v / 2
  const m = /^(-?[\d.]+)([a-z%]*)$/.exec(String(v))
  if (!m) return undefined
  return m[2] ? `${Number(m[1]) / 2}${m[2]}` : Number(m[1]) / 2
}
function exit(h: History) {
  const i = h.initial
  if (!i) return { opacity: 0 }
  const out: Record<string, unknown> = { opacity: 0 }
  for (const key of ['x', 'y', 'blur'] as const) {
    const v = i[key]
    if (v === undefined) continue
    const back = halfway(v)
    if (back !== undefined) out[key] = back
  }
  if (i.scale !== undefined) {
    const axes = String(i.scale).split(' ').map(Number)
    if (axes.every(Number.isFinite))
      out.scale = axes.map((n) => (n < 0.5 ? n : 1 + (n - 1) / 2)).join(' ')
  }
  return out
}
const quiet = (name: string | null) =>
  !!name &&
  ((name.startsWith('aria-') && name !== 'aria-hidden' && name !== 'aria-expanded') ||
    name.startsWith('data-ui-'))
function split(h: History) {
  if (!h.animate) return { live: {}, fixed: null }
  const live: Record<string, unknown> = {}
  const fixed: Record<string, unknown> = {}
  h.animate.forEach((a, i) => {
    const key = `k${i}`
    if (a.kind === 'fixed') fixed[key] = i
    else if (a.kind === 'timed') fixed[key] = { value: i }
    else if (a.kind === 'list') fixed[key] = [i, i]
    else live[key] = { read: i, spring: a.kind === 'value' ? (a.spring ?? null) : null }
  })
  return { live, fixed: Object.keys(fixed).length ? fixed : null }
}
const model = (h: History) => ({
  mapped: line(h.value, ranges(h).from, ranges(h).to),
  exit: exit(h),
  quiet: quiet(h.attribute),
  split: split(h),
})

// --- The driver. --------------------------------------------------------------------------------

const isData = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v) && !isRef(v)
const attempt = <R>(run: () => R): R | { threw: string } => {
  try {
    return run()
  } catch (error) {
    return { threw: String(error) }
  }
}
function driver(h: History, observe: (checkpoint: string, value: unknown) => void) {
  const { from, to } = ranges(h)
  observe(
    'mapped',
    attempt(() => mapRange(h.value, from, to)),
  )
  const i = h.initial
  const initial =
    i &&
    Object.fromEntries(
      Object.entries(i)
        .filter(([k, v]) => k !== 'timedX' && v !== undefined)
        .map(([k, v]) => [k, k === 'x' && i.timedX ? { value: v, spring: 'snappy' } : v]),
    )
  observe(
    'exit',
    attempt(() => ({ ...exitFrom(initial as never) })),
  )
  observe(
    'quiet',
    attempt(() => quietAttribute(h.attribute)),
  )
  const values =
    h.animate &&
    Object.fromEntries(
      h.animate.map((a, n) => {
        const raw =
          a.kind === 'fixed'
            ? n
            : a.kind === 'timed'
              ? { value: n }
              : a.kind === 'list'
                ? [n, n]
                : a.kind === 'getter'
                  ? () => n
                  : a.kind === 'ref'
                    ? shallowRef(n)
                    : { value: () => n, ...(a.spring !== undefined ? { spring: a.spring } : {}) }
        return [`k${n}`, raw]
      }),
    )
  observe(
    'split',
    attempt(() => {
      const { live, fixed } = splitLive(values)
      // A getter or ref left among the fixed values shows by its kind: observations are data.
      const shown = (v: unknown) => (typeof v === 'function' ? '[getter]' : isRef(v) ? '[ref]' : v)
      const kept =
        fixed &&
        Object.fromEntries(
          Object.entries(fixed).map(([k, v]) => [
            k,
            isData(v) ? { ...v, value: shown(v.value) } : shown(v),
          ]),
        )
      return {
        live: Object.fromEntries(
          Object.entries(live).map(([k, e]) => [
            k,
            {
              read: ((v) => (isData(v) ? { ...v, value: shown(v.value) } : shown(v)))(e.read()),
              spring: e.spring ?? null,
            },
          ]),
        ),
        fixed: kept ?? null,
      }
    }),
  )
}

// --- Histories. ---------------------------------------------------------------------------------

const constructed = [
  {
    name: 'an entrance from 50% across',
    enters: ['unit'],
    build: (): History => ({
      value: 0,
      from: [],
      to: [],
      falling: false,
      initial: { x: '50%', y: '2rem', opacity: 0, timedX: false },
      attribute: null,
    }),
  },
  {
    name: 'a tilt from a falling range',
    enters: ['falling'],
    build: (): History => ({
      value: 5,
      from: [-30, -30, -10],
      to: [1, 2, 3],
      falling: true,
      attribute: 'aria-hidden',
    }),
  },
]
function reached(h: History) {
  return [
    ...([h.initial?.x, h.initial?.y, h.initial?.blur].some(
      (v) => typeof v === 'string' && /[a-z%]$/.test(v),
    )
      ? ['unit']
      : []),
    ...(h.falling && Math.min(h.from.length, h.to.length) > 1 ? ['falling'] : []),
  ]
}

oracleProperty({
  id: 'motion-maths',
  law: {
    statement:
      'For every value and pair of ranges, mapRange is the straight line between its neighbouring points, the end value past either end, a falling range read from its other end; the exit from an initial fades and comes halfway back in x, y and blur in their own unit, each scale axis halfway back or all the way from under half; aria-* (but aria-hidden and aria-expanded) and data-ui-* attributes are quiet; a getter, a ref or { value } holding one is live with its spring, anything else fixed.',
    authority:
      'mapRange.ts: "past either end it stays at the end value", "A range that runs downward is the same line read from its other end"; layout.ts exitFrom: "it leaves back the way it came, quieter … and fades", exitScale; size.ts quietAttribute; live.ts splitLive; vael-motion skill, Units ("x: \'50%\'").',
    limits: 'Finite numbers; ranges that rise or fall, never both.',
  },
  owns: [
    'src/motion/mapRange.ts#mapRange',
    'src/motion/layout.ts#exitFrom',
    'src/motion/layout.ts#half',
    'src/motion/layout.ts#exitScale',
    'src/motion/size.ts#quietAttribute',
    'src/motion/live.ts#splitLive',
    'src/motion/live.ts#liveOf',
  ],
  histories: {
    arbitrary,
    states: ['unit', 'falling'],
    runs: 400,
    fixedSeeds: [20261204],
    constructed,
  },
  resolve: (h: History) => h,
  model,
  reached,
  driver,
  check: (_h, obs, owed) => {
    const seen = (c: string) => obs.find((o) => o.checkpoint === c)?.value
    const mapped = seen('mapped')
    return (
      (typeof mapped === 'number' && Math.abs(mapped - owed.mapped) < 1e-9
        ? undefined
        : differs('mapped', 'maths', mapped, owed.mapped)) ??
      differs('exit', 'maths', seen('exit'), owed.exit) ??
      differs('quiet', 'maths', seen('quiet'), owed.quiet) ??
      differs('split', 'maths', seen('split'), owed.split) ??
      pass
    )
  },
  calibrations: [
    {
      name: 'the unit dropped',
      law: 'maths',
      history: { constructed: 'an entrance from 50% across' },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'exit' ? { ...o, value: { opacity: 0, x: 25, y: 1 } } : o,
        ),
    },
  ],
})
