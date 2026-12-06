/**
 * This oracle owns Chart's pure parts: rows into marks, a pie's slices, a bar's outline, where the
 * tooltip goes, and whether a new `chart` object draws anything new. It owns
 * `src/components/Chart/chartData.ts`.
 *
 * ```ts
 * toMarks([{ day: 'Mon', a: 3 }, { day: 'Mon', a: null }], 'day', [a], …)  // → one mark, a: 3
 * toSlices(rooms, 'room', 'nights')                    // → rooms above zero, in order
 * barPath(0, 0, 20, 40, false, 4, true)                // → square at the top, rounded below
 * tipPosition({ bar, below: true }, plot, tip)         // → under the bar's end
 * ```
 *
 * The edges are where it goes wrong: a missing or text value, the same category or name twice,
 * a bar below zero, a radius larger than the bar, a tooltip with no room on its usual side, a
 * pointer near a corner, and a chart object changed in place rather than replaced.
 *
 * Each model judges from the rows and the geometry alone: it lists the values a chart must draw,
 * the outline a bar must fill, the side a tooltip must keep, and whether anything drawn changed.
 * It never calls production.
 *
 * Limits: up to six rows and three series; plots of 160 to 640 by 120 to 400 pixels.
 */
import fc from 'fast-check'
import { differs, oracleProperty, pass } from '@tanstack/oracles'
import {
  barPath,
  besidePosition,
  drawnValues,
  followPosition,
  sameChart,
  sameValues,
  snapshot,
  stripMarker,
  tipPosition,
  toMarks,
  toSlices,
} from '../../src/components/Chart/chartData'

const seen = (obs: readonly { checkpoint: string; value: unknown }[], at: string) =>
  obs.find((o) => o.checkpoint === at)?.value
const attempt = <R>(run: () => R): R | { threw: string } => {
  try {
    return run()
  } catch (error) {
    return { threw: String(error) }
  }
}
const near = (a: number, b: number) => Math.abs(a - b) <= 0.011

// A cell as an app may hand it over: a number, text, or nothing.
const cell = fc.oneof(
  { weight: 6, arbitrary: fc.integer({ min: -50, max: 50 }) },
  { weight: 1, arbitrary: fc.constantFrom<unknown>(null, undefined, '', NaN, 'n/a', '12', '-3') },
)
const present = (v: unknown) => v != null && v !== '' && Number.isFinite(Number(v))

// --- Rows into marks. ------------------------------------------------------------------------------

interface MarksHistory {
  rows: { x: string | number; v: unknown[] }[]
  series: number
  stacked: boolean
  text: boolean
  /** Categories as dates, as bars take them: equal days are new objects. */
  dates: boolean
}
const DAYS = ['Mon', 'Tue', 'Wed']
const dayIndex = (x: string | number) => (typeof x === 'number' ? x : DAYS.indexOf(x))
const KEYS = ['a', 'b', 'c']
const rowsOf = (h: MarksHistory) =>
  h.rows.map((r) => ({
    // A number axis takes numbers: a day name becomes its place in the week.
    x:
      h.text && h.dates
        ? new Date(Date.UTC(2026, 0, 5 + dayIndex(r.x)))
        : h.text
          ? String(r.x)
          : dayIndex(r.x),
    ...Object.fromEntries(KEYS.slice(0, h.series).map((k, i) => [k, r.v[i]])),
  })) as Record<string, unknown>[]
interface MarksExpected {
  marks: { ri: number; si: number; y: number; series: string }[]
  states: string[]
}
// A category's words: a date by its instant, so equal days are one category.
const categoryText = (x: unknown) => (x instanceof Date ? x.toISOString() : String(x))
function marksModel(h: MarksHistory): MarksExpected {
  const marks: MarksExpected['marks'] = []
  h.rows.forEach((r, ri) => {
    for (let si = 0; si < h.series; si++) {
      const v = r.v[si]
      const series = KEYS[si]!.toUpperCase()
      if (present(v)) marks.push({ ri, si, y: Number(v), series })
      else if (h.stacked) marks.push({ ri, si, y: 0, series })
    }
  })
  const cells = h.rows.flatMap((r) => r.v.slice(0, h.series))
  const xs = h.rows.map((r) => dayIndex(r.x))
  return {
    marks,
    states: [
      ...(cells.some((v) => !present(v)) && !h.stacked ? ['missing value'] : []),
      ...(cells.some((v) => !present(v)) && h.stacked ? ['missing in a stack'] : []),
      ...(h.text && new Set(xs).size < xs.length ? ['repeated category'] : []),
      ...(cells.some((v) => typeof v === 'string' && present(v)) ? ['number as text'] : []),
      ...(h.text && h.dates && new Set(xs).size < xs.length ? ['equal dates'] : []),
    ],
  }
}
function marksDriver(h: MarksHistory, observe: (checkpoint: string, value: unknown) => void) {
  const rows = rowsOf(h)
  const series = KEYS.slice(0, h.series).map((key, i) => ({ key, label: key.toUpperCase(), i }))
  const out = attempt(() => toMarks(rows, 'x', series, { text: h.text, stacked: h.stacked }))
  if (!Array.isArray(out) || !out.every((m) => m && typeof m === 'object'))
    return observe('marks', out)
  observe(
    'marks',
    out.map((m) => ({ ri: rows.indexOf(m.row), si: m.si, y: m.y, series: m.series })),
  )
  observe('keys apart', new Set(out.map((m) => m.key)).size === out.length)
  // Within a series, two rows never share a place on the axis.
  observe(
    'places apart',
    series.every((s) => {
      const xs = out.filter((m) => m.si === s.i).map((m) => categoryText(m.x))
      return new Set(xs).size === xs.length
    }),
  )
  observe(
    'x reads back',
    out.every((m) =>
      h.text ? stripMarker(String(m.x)) === categoryText(m.row.x) : m.x === m.row.x,
    ),
  )
}
const marksBase: MarksHistory = {
  rows: [
    { x: 'Mon', v: [3, 4, 0] },
    { x: 'Tue', v: [5, 1, 0] },
  ],
  series: 2,
  stacked: false,
  text: true,
  dates: false,
}

oracleProperty({
  id: 'chart-marks',
  law: {
    statement:
      'For every set of rows and series, each row and series with a value draws exactly one mark with that value, in row order then series order; a missing value draws none, or zero in a stack; rows that share a text category still draw apart, and each mark reads back as its own row’s x.',
    authority:
      'Charts guide, Data and series: "x is the key on the category axis", "y is the key to measure, or a list of keys, one series each", "A missing value draws nothing, so a line skips it instead of dropping to zero"; Motion: "Rows are matched by their x value, so a day keeps its bar".',
    limits:
      'Up to six rows and three series; text categories from three names, number categories from 0 to 3.',
  },
  owns: [
    'src/components/Chart/chartData.ts#toMarks',
    'src/components/Chart/chartData.ts#textOf',
    'src/components/Chart/chartData.ts#stripMarker',
  ],
  histories: {
    arbitrary: fc.record({
      rows: fc.array(
        fc.record({
          x: fc.oneof(fc.constantFrom('Mon', 'Tue', 'Wed'), fc.integer({ min: 0, max: 3 })),
          v: fc.array(cell, { minLength: 3, maxLength: 3 }),
        }),
        { maxLength: 6 },
      ),
      series: fc.integer({ min: 1, max: 3 }),
      stacked: fc.boolean(),
      text: fc.boolean(),
      dates: fc.boolean(),
    }),
    states: [
      'missing value',
      'missing in a stack',
      'repeated category',
      'number as text',
      'equal dates',
    ],
    runs: 400,
    fixedSeeds: [20261205],
    constructed: [
      {
        // Tuesday's suites are missing: a line skips it, no bar is drawn.
        name: 'a missing value',
        enters: ['missing value'],
        build: (): MarksHistory => ({
          ...marksBase,
          rows: [
            { x: 'Mon', v: [3, 4, 0] },
            { x: 'Tue', v: [null, 1, 0] },
          ],
        }),
      },
      {
        name: 'a missing value in a stack',
        enters: ['missing in a stack'],
        build: (): MarksHistory => ({
          ...marksBase,
          stacked: true,
          rows: [{ x: 'Mon', v: ['', 4, 0] }],
        }),
      },
      {
        // Two Mondays: two bars, both labelled Mon.
        name: 'the same category twice',
        enters: ['repeated category'],
        build: (): MarksHistory => ({
          ...marksBase,
          rows: [
            { x: 'Mon', v: [3, 4, 0] },
            { x: 'Mon', v: [5, 1, 0] },
            { x: 'Mon', v: [2, 2, 0] },
          ],
        }),
      },
      {
        // Two Mondays as separate Date objects: one category, two bars.
        name: 'the same day twice as dates',
        enters: ['repeated category', 'equal dates'],
        build: (): MarksHistory => ({
          ...marksBase,
          dates: true,
          rows: [
            { x: 'Mon', v: [3, 4, 0] },
            { x: 'Mon', v: [5, 1, 0] },
          ],
        }),
      },
      {
        name: 'a number written as text',
        enters: ['number as text'],
        build: (): MarksHistory => ({ ...marksBase, rows: [{ x: 'Mon', v: ['12', -3, 0] }] }),
      },
    ],
  },
  model: marksModel,
  reached: (_p, _t, e) => e.states,
  driver: marksDriver,
  check: (p, obs, e) =>
    differs('marks', 'marks', seen(obs, 'marks'), e.marks) ??
    differs('keys apart', 'marks', seen(obs, 'keys apart'), true) ??
    // On a number or time axis, equal x values share their place by definition.
    differs(
      'places apart',
      'marks',
      seen(obs, 'places apart'),
      p.text || seen(obs, 'places apart'),
    ) ??
    differs('x reads back', 'marks', seen(obs, 'x reads back'), true) ??
    pass,
  calibrations: [
    {
      name: 'a missing value drawn as zero',
      law: 'marks',
      history: { constructed: 'a missing value' },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'marks'
            ? { ...o, value: [...(o.value as object[]), { ri: 1, si: 0, y: 0 }] }
            : o,
        ),
    },
    {
      name: 'two Mondays on one place',
      law: 'marks',
      history: { constructed: 'the same category twice' },
      corrupt: (trace) =>
        trace.map((o) => (o.checkpoint === 'places apart' ? { ...o, value: false } : o)),
    },
  ],
})

// --- A pie's slices. -------------------------------------------------------------------------------

interface SlicesHistory {
  rows: { name: string; v: unknown }[]
}
interface SlicesExpected {
  slices: { ri: number; name: string; value: number; key: string }[]
  states: string[]
}
oracleProperty({
  id: 'chart-slices',
  law: {
    statement:
      'For every set of rows, a pie or donut draws one slice per row whose value is above zero, in row order, named by the row’s name and sized by its value; its key is its name, and a later slice with the same name adds #2, #3…, so a slice keeps its key while other rows change.',
    authority:
      'Charts guide, Pie and donut: "draws a slice per row: name labels it and value sizes it. Rows at zero or below are left out. Slices take --ui-chart-1 to --ui-chart-8 in row order."',
    limits: 'Up to six rows; names from three words.',
  },
  owns: [
    'src/components/Chart/chartData.ts#toSlices',
    'src/components/Chart/chartData.ts#uniqueKeys',
  ],
  histories: {
    arbitrary: fc.record({
      rows: fc.array(fc.record({ name: fc.constantFrom('Suites', 'Lofts', 'Doubles'), v: cell }), {
        maxLength: 6,
      }),
    }),
    states: ['zero or below', 'repeated name', 'not a number'],
    runs: 300,
    fixedSeeds: [20261205],
    constructed: [
      {
        name: 'a slice at zero and one below',
        enters: ['zero or below'],
        build: (): SlicesHistory => ({
          rows: [
            { name: 'Suites', v: 4 },
            { name: 'Lofts', v: 0 },
            { name: 'Doubles', v: -2 },
          ],
        }),
      },
      {
        name: 'the same name twice',
        enters: ['repeated name'],
        build: (): SlicesHistory => ({
          rows: [
            { name: 'Suites', v: 4 },
            { name: 'Suites', v: 3 },
          ],
        }),
      },
      {
        name: 'a value that is not a number',
        enters: ['not a number'],
        build: (): SlicesHistory => ({
          rows: [
            { name: 'Suites', v: 'n/a' },
            { name: 'Lofts', v: 2 },
          ],
        }),
      },
    ],
  },
  model: (h: SlicesHistory): SlicesExpected => {
    const count = new Map<string, number>()
    const slices = h.rows.flatMap((r, ri) => {
      if (!(Number(r.v) > 0)) return []
      const n = (count.get(r.name) ?? 0) + 1
      count.set(r.name, n)
      return [{ ri, name: r.name, value: Number(r.v), key: n === 1 ? r.name : `${r.name}#${n}` }]
    })
    const names = h.rows.filter((r) => Number(r.v) > 0).map((r) => r.name)
    return {
      slices,
      states: [
        ...(h.rows.some((r) => present(r.v) && Number(r.v) <= 0) ? ['zero or below'] : []),
        ...(new Set(names).size < names.length ? ['repeated name'] : []),
        ...(h.rows.some((r) => !present(r.v)) ? ['not a number'] : []),
      ],
    }
  },
  reached: (_p, _t, e) => e.states,
  driver: (h, observe) => {
    const rows = h.rows.map((r) => ({ room: r.name, nights: r.v }))
    const out = attempt(() => toSlices(rows, 'room', 'nights'))
    if (!Array.isArray(out) || !out.every((x) => x && typeof x === 'object'))
      return observe('slices', out)
    observe(
      'slices',
      out.map((s) => ({ ri: rows.indexOf(s.row), name: s.name, value: s.value, key: s.key })),
    )
  },
  check: (_p, obs, e) => differs('slices', 'slices', seen(obs, 'slices'), e.slices) ?? pass,
  calibrations: [
    {
      name: 'a slice at zero drawn',
      law: 'slices',
      history: { constructed: 'a slice at zero and one below' },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'slices'
            ? { ...o, value: [...(o.value as object[]), { ri: 1, name: 'Lofts', value: 0 }] }
            : o,
        ),
    },
    {
      name: 'two Suites slices with one key',
      law: 'slices',
      history: { constructed: 'the same name twice' },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'slices'
            ? { ...o, value: (o.value as { key: string }[]).map((x) => ({ ...x, key: 'Suites' })) }
            : o,
        ),
    },
  ],
})

// --- A bar's outline. ------------------------------------------------------------------------------

interface BarHistory {
  x: number
  y: number
  w: number
  h: number
  across: boolean
  radius: number
  negative: boolean
}
type Edge = 'left' | 'right' | 'top' | 'bottom'
interface BarExpected {
  box: [number, number, number, number]
  rounded: Edge[]
  corner: number
  states: string[]
}
// The outline's corners and the curves that round them, read from the path.
function readPath(d: string) {
  const nums = (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number)
  const xs: number[] = []
  const ys: number[] = []
  const tokens = d.match(/[MHVQZ][^MHVQZ]*/g) ?? []
  let cx = 0
  let cy = 0
  const curves: { control: [number, number]; from: [number, number]; to: [number, number] }[] = []
  for (const t of tokens) {
    const v = (t.slice(1).match(/-?\d+(\.\d+)?/g) ?? []).map(Number)
    if (t[0] === 'M') [cx, cy] = v as [number, number]
    else if (t[0] === 'H') cx = v[0]!
    else if (t[0] === 'V') cy = v[0]!
    else if (t[0] === 'Q') {
      curves.push({ control: [v[0]!, v[1]!], from: [cx, cy], to: [v[2]!, v[3]!] })
      ;[cx, cy] = [v[2]!, v[3]!]
    }
    xs.push(cx)
    ys.push(cy)
  }
  return { nums, xs, ys, curves }
}
oracleProperty({
  id: 'chart-bar-outline',
  law: {
    statement:
      'For every bar, its outline fills exactly its box, a negative width or height drawing as none; only the end away from zero is rounded (the top or the right, the bottom or the left below zero), by the radius, or half the bar’s thickness or its whole length when either is smaller; the end at the baseline stays square.',
    authority:
      'Charts guide, Style: "--ui-chart-bar-radius sets the corner of every bar"; Data and series: a bar below zero grows down from zero; dataviz skill, marks: "4px rounded data-ends anchored to the baseline".',
    limits:
      'Boxes from 0 to 300 pixels, a fraction of a pixel at least 0.1 (finer than the two-decimal output can round), radius 0 to 14.',
  },
  owns: ['src/components/Chart/chartData.ts#barPath'],
  histories: {
    arbitrary: fc.record({
      x: fc.integer({ min: 0, max: 100 }),
      y: fc.integer({ min: 0, max: 100 }),
      w: fc.oneof(
        fc.integer({ min: -10, max: 300 }),
        fc.double({ min: 0.1, max: 12, noNaN: true }),
      ),
      h: fc.oneof(
        fc.integer({ min: -10, max: 300 }),
        fc.double({ min: 0.1, max: 12, noNaN: true }),
      ),
      across: fc.boolean(),
      radius: fc.integer({ min: 0, max: 14 }),
      negative: fc.boolean(),
    }),
    states: ['below zero', 'across', 'radius past the bar', 'negative size'],
    runs: 400,
    fixedSeeds: [20261205],
    constructed: [
      {
        name: 'a column below zero',
        enters: ['below zero'],
        build: (): BarHistory => ({
          x: 10,
          y: 50,
          w: 30,
          h: 80,
          across: false,
          radius: 4,
          negative: true,
        }),
      },
      {
        name: 'a row below zero',
        enters: ['below zero', 'across'],
        build: (): BarHistory => ({
          x: 10,
          y: 50,
          w: 120,
          h: 24,
          across: true,
          radius: 4,
          negative: true,
        }),
      },
      {
        // A 6px sliver with a 12px radius: rounded by 3, half its width.
        name: 'a radius larger than the bar',
        enters: ['radius past the bar'],
        build: (): BarHistory => ({
          x: 0,
          y: 0,
          w: 6,
          h: 40,
          across: false,
          radius: 12,
          negative: false,
        }),
      },
      {
        name: 'a negative height',
        enters: ['negative size'],
        build: (): BarHistory => ({
          x: 0,
          y: 0,
          w: 20,
          h: -5,
          across: false,
          radius: 4,
          negative: false,
        }),
      },
    ],
  },
  model: (b: BarHistory): BarExpected => {
    const w = Math.max(0, b.w)
    const h = Math.max(0, b.h)
    const thick = b.across ? h : w
    const length = b.across ? w : h
    const corner = Math.max(0, Math.min(b.radius, thick / 2, length))
    const edge: Edge = b.across ? (b.negative ? 'left' : 'right') : b.negative ? 'bottom' : 'top'
    return {
      box: [b.x, b.y, b.x + w, b.y + h],
      rounded: corner > 0.011 ? [edge] : [],
      corner,
      states: [
        ...(b.negative ? ['below zero'] : []),
        ...(b.across ? ['across'] : []),
        ...(b.radius > Math.min(thick / 2, length) ? ['radius past the bar'] : []),
        ...(b.w < 0 || b.h < 0 ? ['negative size'] : []),
      ],
    }
  },
  reached: (_p, _t, e) => e.states,
  driver: (b, observe) => {
    const d = attempt(() => barPath(b.x, b.y, b.w, b.h, b.across, b.radius, b.negative))
    if (typeof d !== 'string') return observe('box', d)
    const p = readPath(d)
    observe('box', [Math.min(...p.xs), Math.min(...p.ys), Math.max(...p.xs), Math.max(...p.ys)])
    const box = [Math.min(...p.xs), Math.min(...p.ys), Math.max(...p.xs), Math.max(...p.ys)]
    // A curve rounds only when it bends: its control point away from both ends.
    const bends = p.curves.filter(
      (c) =>
        !(near(c.control[0], c.from[0]) && near(c.control[1], c.from[1])) &&
        !(near(c.control[0], c.to[0]) && near(c.control[1], c.to[1])),
    )
    const edges = new Set<Edge>()
    for (const c of bends) {
      const [cx, cy] = c.control
      // The edge the bend's control point sits on, along the bar's length.
      if (near(cx, box[0]!) && b.across) edges.add('left')
      if (near(cx, box[2]!) && b.across) edges.add('right')
      if (near(cy, box[1]!) && !b.across) edges.add('top')
      if (near(cy, box[3]!) && !b.across) edges.add('bottom')
    }
    observe('rounded', [...edges].sort())
    observe(
      'corner',
      Math.max(
        0,
        ...bends.map((c) =>
          Math.max(Math.abs(c.control[0] - c.to[0]), Math.abs(c.control[1] - c.to[1])),
        ),
      ),
    )
  },
  check: (_p, obs, e) => {
    const box = seen(obs, 'box') as number[]
    if (!Array.isArray(box) || box.some((v, i) => !near(v, e.box[i]!)))
      return differs('box', 'outline', box, e.box) ?? pass
    return (
      differs('rounded', 'outline', seen(obs, 'rounded'), e.rounded) ??
      (near(seen(obs, 'corner') as number, e.rounded.length ? e.corner : 0)
        ? pass
        : differs('corner', 'outline', seen(obs, 'corner'), e.corner)) ??
      pass
    )
  },
  calibrations: [
    {
      name: 'a bar below zero rounded at the baseline',
      law: 'outline',
      history: { constructed: 'a column below zero' },
      corrupt: (trace) =>
        trace.map((o) => (o.checkpoint === 'rounded' ? { ...o, value: ['top'] } : o)),
    },
    {
      name: 'a sliver rounded by the full radius',
      law: 'outline',
      history: { constructed: 'a radius larger than the bar' },
      corrupt: (trace) => trace.map((o) => (o.checkpoint === 'corner' ? { ...o, value: 12 } : o)),
    },
  ],
})

// --- Where the tooltip goes. -----------------------------------------------------------------------

interface TipHistory {
  plot: { w: number; h: number }
  tip: { w: number; h: number }
  kind: 'column' | 'row' | 'point' | 'pointer' | 'shape' | 'shape across'
  /** Fractions of the plot, so every bar lies inside it. */
  a: number
  b: number
  c: number
  d: number
  below: boolean
  /** Another mark just right of a shape, the height of the plot. */
  neighbour: boolean
}
interface TipPlan {
  plot: { w: number; h: number }
  tip: { w: number; h: number }
  kind: TipHistory['kind']
  bar: { x: number; y: number; right: number; bottom: number }
  point: { x: number; top: number }
  pointer: { x: number; y: number }
  below: boolean
  others: { x: number; y: number; right: number; bottom: number }[]
}
const toPlan = (t: TipHistory): TipPlan => {
  const { w, h } = t.plot
  const [x1, x2] = [t.a * w, t.b * w].sort((p, q) => p - q) as [number, number]
  const [y1, y2] = [t.c * h, t.d * h].sort((p, q) => p - q) as [number, number]
  const bar = { x: x1, y: y1, right: Math.max(x2, x1 + 2), bottom: Math.max(y2, y1 + 2) }
  return {
    plot: t.plot,
    tip: t.tip,
    kind: t.kind,
    bar,
    others:
      t.neighbour && t.kind === 'shape'
        ? [{ x: bar.right + 12, y: 0, right: bar.right + 40, bottom: h }]
        : [],
    point: { x: t.a * w, top: t.c * h },
    pointer: { x: t.a * w, y: t.c * h },
    below: t.below,
  }
}
interface TipExpected {
  at: { x: number; y: number }
  states: string[]
}
const within = (v: number, size: number, room: number) => Math.max(0, Math.min(v, room - size))
oracleProperty({
  id: 'chart-tooltip-place',
  law: {
    statement:
      'For every plot, target and tooltip, the tooltip lies inside the plot (pushed in from any edge it would cross), and otherwise: above a column or point, centred on it with 10 px between its bottom and the top, or 14 px inside the top when there is no room above; under a column below zero, centred, 10 px below its end; beside a bar along x, level with its middle, 8 px past its end when there is room there, else on the other side 8 px from the bar (inside its end for a bar above zero, past the zero line for one below); beside a shape (a box or a violin), level with its middle, 10 px right of it, or 10 px left of it when the plot ends first or another mark sits on the right and the left has room; above a shape along x, centred, 10 px clear, or 10 px below it with no room above; following a pointer, 14 px right of it and 18 px below, or 14 px left and 12 px above where the plot ends first. Exact room counts as room.',
    authority:
      'Charts guide, Tooltip: "It sits above the column or the highest point", "A bar below zero keeps its tooltip under its end", "On a pie or donut it follows the pointer"; WCAG 2.2 SC 1.4.13 (hover content must not hide its trigger where avoidable); the 8, 10, 12, 14 and 18 px gaps: maintainer decision, 2026-12-05 (measured in the docs, light and dark).',
    limits:
      'Plots of 160 to 640 by 120 to 400; tooltips of 40 to 160 by 20 to 60; bars wholly inside the plot.',
  },
  owns: [
    'src/components/Chart/chartData.ts#tipPosition',
    'src/components/Chart/chartData.ts#followPosition',
    'src/components/Chart/chartData.ts#besidePosition',
  ],
  histories: {
    arbitrary: fc.record({
      plot: fc.record({
        w: fc.integer({ min: 160, max: 640 }),
        h: fc.integer({ min: 120, max: 400 }),
      }),
      tip: fc.record({ w: fc.integer({ min: 40, max: 160 }), h: fc.integer({ min: 20, max: 60 }) }),
      kind: fc.constantFrom<TipHistory['kind']>(
        'column',
        'row',
        'point',
        'pointer',
        'shape',
        'shape across',
      ),
      a: fc.double({ min: 0, max: 1, noNaN: true }),
      b: fc.double({ min: 0, max: 1, noNaN: true }),
      c: fc.double({ min: 0, max: 1, noNaN: true }),
      d: fc.double({ min: 0, max: 1, noNaN: true }),
      below: fc.boolean(),
      neighbour: fc.boolean(),
    }),
    states: [
      'no room above',
      'exact room above',
      'exact room under',
      'row below zero, no room before it',
      'exact room before a row below zero',
      'row past the plot end',
      'exact room past a row',
      'pointer at a corner',
      'exact room beside the pointer',
      'just short of room',
      'shape past the plot end',
      'exact room beside a shape',
      'no room above a shape across',
      'a mark beside a shape',
    ],
    runs: 600,
    fixedSeeds: [20261205],
    constructed: [
      {
        // A box across at the top: no room above, so the tooltip goes under it.
        name: 'a shape across at the top',
        enters: ['no room above a shape across'],
        build: (): TipHistory => ({
          plot: { w: 400, h: 260 },
          tip: { w: 90, h: 30 },
          kind: 'shape across',
          a: 0.2,
          b: 0.7,
          c: 0.05,
          d: 0.15,
          below: false,
          neighbour: false,
        }),
      },
      {
        // Another box just right of this one: the tooltip goes left, where nothing is covered.
        name: 'a shape with a mark on its right',
        enters: ['a mark beside a shape'],
        build: (): TipHistory => ({
          plot: { w: 400, h: 260 },
          tip: { w: 90, h: 30 },
          kind: 'shape',
          a: 0.4,
          b: 0.5,
          c: 0.3,
          d: 0.7,
          below: false,
          neighbour: true,
        }),
      },
      {
        // A box near the right edge: the tooltip goes to its left.
        name: 'a shape at the plot end',
        enters: ['shape past the plot end'],
        build: (): TipHistory => ({
          plot: { w: 400, h: 260 },
          tip: { w: 90, h: 30 },
          kind: 'shape',
          a: 0.8,
          b: 0.95,
          c: 0.3,
          d: 0.7,
          below: false,
          neighbour: false,
        }),
      },
      {
        // Right edge at 300: 10 px gap plus a 90 px tooltip ends exactly at 400.
        name: 'a shape with exact room beside it',
        enters: ['exact room beside a shape'],
        build: (): TipHistory => ({
          plot: { w: 400, h: 260 },
          tip: { w: 90, h: 30 },
          kind: 'shape',
          a: 0.5,
          b: 0.75,
          c: 0.3,
          d: 0.7,
          below: false,
          neighbour: false,
        }),
      },
      {
        // A column reaching the top: the tooltip drops inside it rather than off the plot.
        name: 'a column to the top',
        enters: ['no room above'],
        build: (): TipHistory => ({
          plot: { w: 400, h: 260 },
          tip: { w: 90, h: 30 },
          kind: 'column',
          a: 0.4,
          b: 0.5,
          c: 0,
          d: 0.9,
          below: false,
          neighbour: false,
        }),
      },
      {
        // Top at 32: a 22 px tooltip 10 px above it touches the plot's top.
        name: 'a column with exact room above',
        enters: ['exact room above'],
        build: (): TipHistory => ({
          plot: { w: 512, h: 256 },
          tip: { w: 80, h: 22 },
          kind: 'column',
          a: 0.25,
          b: 0.375,
          c: 0.125,
          d: 0.75,
          below: false,
          neighbour: false,
        }),
      },
      {
        // End at 192: a 54 px tooltip 10 px under it touches the plot's bottom.
        name: 'a column below zero with exact room under',
        enters: ['exact room under'],
        build: (): TipHistory => ({
          plot: { w: 512, h: 256 },
          tip: { w: 80, h: 54 },
          kind: 'column',
          a: 0.25,
          b: 0.375,
          c: 0.25,
          d: 0.75,
          below: true,
          neighbour: false,
        }),
      },
      {
        // −4 starts at the plot's left edge: the tooltip goes past the zero line.
        name: 'a row below zero at the left edge',
        enters: ['row below zero, no room before it'],
        build: (): TipHistory => ({
          plot: { w: 480, h: 200 },
          tip: { w: 60, h: 28 },
          kind: 'row',
          a: 0.02,
          b: 0.45,
          c: 0.5,
          d: 0.7,
          below: true,
          neighbour: false,
        }),
      },
      {
        // Starts at 64: a 56 px tooltip 8 px before it touches the plot's left edge.
        name: 'a row below zero with exact room before it',
        enters: ['exact room before a row below zero'],
        build: (): TipHistory => ({
          plot: { w: 512, h: 256 },
          tip: { w: 56, h: 28 },
          kind: 'row',
          a: 0.125,
          b: 0.5,
          c: 0.25,
          d: 0.375,
          below: true,
          neighbour: false,
        }),
      },
      {
        name: 'a row to the plot’s end',
        enters: ['row past the plot end'],
        build: (): TipHistory => ({
          plot: { w: 480, h: 200 },
          tip: { w: 60, h: 28 },
          kind: 'row',
          a: 0.1,
          b: 1,
          c: 0.2,
          d: 0.35,
          below: false,
          neighbour: false,
        }),
      },
      {
        // Ends at 448: a 56 px tooltip 8 px past it touches the plot's right edge.
        name: 'a row with exact room past its end',
        enters: ['exact room past a row'],
        build: (): TipHistory => ({
          plot: { w: 512, h: 256 },
          tip: { w: 56, h: 28 },
          kind: 'row',
          a: 0.125,
          b: 0.875,
          c: 0.25,
          d: 0.375,
          below: false,
          neighbour: false,
        }),
      },
      {
        // Starts at 56: 8 px short of room for a 56 px tooltip before it.
        name: 'a row below zero just short of room before it',
        enters: ['just short of room', 'row below zero, no room before it'],
        build: (): TipHistory => ({
          plot: { w: 512, h: 256 },
          tip: { w: 56, h: 28 },
          kind: 'row',
          a: 0.109375,
          b: 0.5,
          c: 0.25,
          d: 0.375,
          below: true,
          neighbour: false,
        }),
      },
      {
        // Top at 32: a 32 px tooltip needs 42 above it.
        name: 'a column just short of room above',
        enters: ['just short of room', 'no room above'],
        build: (): TipHistory => ({
          plot: { w: 512, h: 256 },
          tip: { w: 80, h: 32 },
          kind: 'column',
          a: 0.25,
          b: 0.375,
          c: 0.125,
          d: 0.75,
          below: false,
          neighbour: false,
        }),
      },
      {
        // Pointer at 200 of 256: a 46 px tooltip 18 px below it needs 264.
        name: 'a pointer just short of room below',
        enters: ['just short of room', 'pointer at a corner'],
        build: (): TipHistory => ({
          plot: { w: 512, h: 256 },
          tip: { w: 80, h: 46 },
          kind: 'pointer',
          a: 0.25,
          b: 0,
          c: 0.78125,
          d: 0,
          below: false,
          neighbour: false,
        }),
      },
      {
        name: 'a pointer in the bottom-right corner',
        enters: ['pointer at a corner'],
        build: (): TipHistory => ({
          plot: { w: 400, h: 300 },
          tip: { w: 90, h: 40 },
          kind: 'pointer',
          a: 0.98,
          b: 0,
          c: 0.97,
          d: 0,
          below: false,
          neighbour: false,
        }),
      },
      {
        // Pointer at 384, 192: the tooltip's corner lands exactly on the plot's.
        name: 'a pointer with exact room right and below',
        enters: ['exact room beside the pointer'],
        build: (): TipHistory => ({
          plot: { w: 512, h: 256 },
          tip: { w: 114, h: 46 },
          kind: 'pointer',
          a: 0.75,
          b: 0,
          c: 0.75,
          d: 0,
          below: false,
          neighbour: false,
        }),
      },
    ],
  },
  resolve: toPlan,
  model: (p: TipPlan): TipExpected => {
    const { plot, tip, bar } = p
    const states: string[] = []
    let x: number
    let y: number
    if (p.kind === 'pointer') {
      const { x: px, y: py } = p.pointer
      const right = px + 14 + tip.w <= plot.w
      const down = py + 18 + tip.h <= plot.h
      x = right ? px + 14 : px - 14 - tip.w
      y = down ? py + 18 : py - 12 - tip.h
      if (!right || !down) states.push('pointer at a corner')
      if ([plot.w - (px + 14 + tip.w), plot.h - (py + 18 + tip.h)].some((r) => r < 0 && r >= -36))
        states.push('just short of room')
      if (px + 14 + tip.w === plot.w || py + 18 + tip.h === plot.h)
        states.push('exact room beside the pointer')
    } else if (p.kind === 'shape across') {
      const room = bar.y - 10 - tip.h >= 0
      x = (bar.x + bar.right) / 2 - tip.w / 2
      y = room ? bar.y - 10 - tip.h : bar.bottom + 10
      if (!room) states.push('no room above a shape across')
    } else if (p.kind === 'shape') {
      const room = bar.right + 10 + tip.w <= plot.w
      const crowded = room && p.others.length > 0 && bar.x - 10 - tip.w >= 0
      x = room && !crowded ? bar.right + 10 : bar.x - 10 - tip.w
      if (crowded) states.push('a mark beside a shape')
      y = (bar.y + bar.bottom) / 2 - tip.h / 2
      if (!room) states.push('shape past the plot end')
      if (bar.right + 10 + tip.w === plot.w) states.push('exact room beside a shape')
    } else if (p.kind === 'row') {
      y = (bar.y + bar.bottom) / 2 - tip.h / 2
      if (p.below) {
        const before = bar.x - 8 - tip.w >= 0
        x = before ? bar.x - 8 - tip.w : bar.right + 8
        if (!before) states.push('row below zero, no room before it')
        if (bar.x - 8 - tip.w < 0 && bar.x - 8 - tip.w >= -16) states.push('just short of room')
        if (bar.x - 8 - tip.w === 0) states.push('exact room before a row below zero')
      } else {
        const past = bar.right + 8 + tip.w <= plot.w
        x = past ? bar.right + 8 : bar.right - 8 - tip.w
        if (!past) states.push('row past the plot end')
        if (bar.right + 8 + tip.w === plot.w) states.push('exact room past a row')
      }
    } else {
      const mid = p.kind === 'point' ? p.point.x : (bar.x + bar.right) / 2
      const top = p.kind === 'point' ? p.point.top : bar.y
      x = mid - tip.w / 2
      if (p.kind === 'column' && p.below) {
        y = bar.bottom + 10
        if (bar.bottom + 10 + tip.h === plot.h) states.push('exact room under')
      } else {
        const room = top - 10 - tip.h >= 0
        y = room ? top - 10 - tip.h : top + 14
        if (!room) states.push('no room above')
        if (top - 10 - tip.h < 0 && top - 10 - tip.h >= -20) states.push('just short of room')
        if (top - 10 - tip.h === 0) states.push('exact room above')
      }
    }
    return { at: { x: within(x, tip.w, plot.w), y: within(y, tip.h, plot.h) }, states }
  },
  reached: (_p, _t, e) => e.states,
  driver: (p, observe) => {
    const at = attempt(() =>
      p.kind === 'pointer'
        ? followPosition(p.pointer.x, p.pointer.y, p.plot, p.tip)
        : p.kind === 'shape' || p.kind === 'shape across'
          ? besidePosition(p.bar, p.plot, p.tip, p.kind === 'shape across', p.others)
          : tipPosition(
              p.kind === 'point'
                ? { point: p.point }
                : { bar: p.bar, row: p.kind === 'row', below: p.below },
              p.plot,
              p.tip,
            ),
    )
    observe('at', at)
  },
  check: (_p, obs, e) => {
    const at = seen(obs, 'at') as { x?: unknown; y?: unknown } | undefined
    const ok =
      !!at &&
      typeof at.x === 'number' &&
      typeof at.y === 'number' &&
      near(at.x, e.at.x) &&
      near(at.y, e.at.y)
    return ok ? pass : (differs('at', 'place', at, e.at) ?? pass)
  },
  calibrations: [
    {
      name: 'the tooltip over a row below zero at the edge',
      law: 'place',
      history: { constructed: 'a row below zero at the left edge' },
      corrupt: (trace) =>
        trace.map((o) => (o.checkpoint === 'at' ? { ...o, value: { x: 8, y: 50 } } : o)),
    },
    {
      name: 'the tooltip past the plot’s end',
      law: 'place',
      history: { constructed: 'a row to the plot’s end' },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'at' ? { ...o, value: { ...(o.value as object), x: 470 } } : o,
        ),
    },
    {
      name: 'the tooltip over the pointer in the corner',
      law: 'place',
      history: { constructed: 'a pointer in the bottom-right corner' },
      corrupt: (trace) =>
        trace.map((o) => (o.checkpoint === 'at' ? { ...o, value: { x: 300, y: 250 } } : o)),
    },
  ],
})

// --- Whether a new chart object draws anything new. ------------------------------------------------

const OPS = [
  'same object',
  'equal copy',
  'type changed',
  'label changed in place',
  'new format function',
  'same format function',
  'field added',
  'field removed',
  'field swapped',
  'series list to one series',
  'series to its key',
  'series list to a look-alike object',
  'option emptied',
  'same instance',
  'new equal instance',
  'value changed in place',
  'row added',
  'rows copied',
  'equal date, new object',
  'date moved',
  'new shapes',
  'shapes changed in place',
] as const
type Op = (typeof OPS)[number]
const REDRAWS: readonly Op[] = [
  'type changed',
  'label changed in place',
  'new format function',
  'field added',
  'field removed',
  'field swapped',
  'series list to one series',
  'series to its key',
  'series list to a look-alike object',
  'option emptied',
  'new equal instance',
  'value changed in place',
  'row added',
  'date moved',
  'new shapes',
]
interface MemoHistory {
  values: number[]
  dates: boolean
  op: Op
}
const fmt = (v: number) => `${v}`
// A non-plain value an app may pass in an option, compared by identity.
class Locale {
  constructor(readonly tag: string) {}
}
const en = new Locale('en')
type Chartish = {
  type: string
  data: { x: unknown; a: number }[]
  x: string
  y: unknown
  format?: (v: number) => string
  grid?: unknown
  legend?: unknown
  locale?: unknown
  shapes?: { id: string }[]
}
function chartOf(h: MemoHistory): Chartish {
  // A change to a date needs dates to change.
  const dated = h.dates || h.op === 'equal date, new object' || h.op === 'date moved'
  return {
    type: 'bar',
    data: h.values.map((v, i) => ({
      x: dated ? new Date(Date.UTC(2026, 0, 1 + i)) : `d${i}`,
      a: v,
    })),
    x: 'x',
    y: [{ key: 'a', label: 'A' }],
    format: fmt,
    legend: { show: true },
    locale: en,
    shapes: [{ id: 'north' }],
  }
}
const keysOf = (c: Chartish) => {
  const y = Array.isArray(c.y) ? c.y : [c.y]
  return [c.x, ...y.map((s) => (typeof s === 'string' ? s : (s as { key: string }).key))]
}
oracleProperty({
  id: 'chart-redraw',
  law: {
    statement:
      'For every chart object and the next one Chart receives, it lays the chart out again exactly when something it draws changed: a new shapes list (a map’s outlines, compared by identity), a field other than the rows and shapes was added, removed, renamed or changed (plain objects and lists field by field, anything else, a function or a class instance included, by identity), or any drawn value of any row changed, a date by its instant; this holds when the same object or the same rows were changed in place. An equal object, equal rows, or an equal date in a new object keep the last layout. The check reads each field and drawn value once.',
    authority:
      'Chart.vue: "An inline :chart="{ … }" is a new object each render; the same fields keep the last layout"; Charts guide, Motion: "Pass new rows and each bar or point moves to its new place" (the chart is reactive); the single pass: maintainer decision, 2026-12-05 (it runs on every parent render).',
    limits: 'One series; one to five rows; text or date categories; one level of nested options.',
  },
  owns: [
    'src/components/Chart/chartData.ts#sameChart',
    'src/components/Chart/chartData.ts#snapshot',
    'src/components/Chart/chartData.ts#drawnValues',
    'src/components/Chart/chartData.ts#sameValues',
  ],
  work: { ratio: 1.1 },
  histories: {
    arbitrary: fc.record({
      values: fc.array(fc.integer({ min: -9, max: 9 }), { minLength: 1, maxLength: 5 }),
      dates: fc.boolean(),
      op: fc.constantFrom(...OPS),
    }),
    states: [...OPS],
    runs: 400,
    fixedSeeds: [20261205],
    constructed: OPS.map((op) => ({
      name: op,
      enters: [op],
      build: (g: MemoHistory): MemoHistory => ({
        ...g,
        op,
        dates: op === 'equal date, new object' || op === 'date moved' ? true : g.dates,
      }),
    })),
  },
  model: (h: MemoHistory) => ({ redraws: REDRAWS.includes(h.op), states: [h.op] }),
  reached: (_p, _t, e) => e.states,
  driver: (h, observe) => {
    const a = chartOf(h)
    const before = attempt(() => snapshot(a))
    const drawnBefore = attempt(() => drawnValues(a.data, keysOf(a)))
    let b: Chartish = a
    switch (h.op) {
      case 'equal copy':
        // Built afresh, but with the same outlines, as an app passes its one map object.
        b = { ...chartOf(h), shapes: a.shapes }
        break
      case 'type changed':
        b = { ...a, type: 'line' }
        break
      case 'label changed in place':
        ;(a.y as { label: string }[])[0]!.label = 'Other'
        break
      case 'new format function':
        b = { ...a, format: (v: number) => `${v}` }
        break
      case 'same format function':
        b = { ...a }
        break
      case 'field added':
        b = { ...a, grid: false }
        break
      case 'field removed': {
        const { format: _gone, ...rest } = a
        b = rest
        break
      }
      case 'field swapped': {
        const { format: _gone, ...rest } = a
        b = { ...rest, grid: false }
        break
      }
      case 'series list to one series':
        b = { ...a, y: { key: 'a', label: 'A' } }
        break
      case 'series to its key':
        b = { ...a, y: ['a'] }
        break
      case 'series list to a look-alike object':
        b = { ...a, y: { 0: { key: 'a', label: 'A' }, length: 1 } }
        break
      case 'option emptied':
        b = { ...a, legend: null }
        break
      case 'same instance':
        b = { ...a, locale: en }
        break
      case 'new equal instance':
        b = { ...a, locale: new Locale('en') }
        break
      case 'value changed in place':
        a.data[0]!.a += 1
        break
      case 'row added':
        b = { ...a, data: [...a.data, { x: 'more', a: 1 }] }
        break
      case 'new shapes':
        b = { ...a, shapes: [{ id: 'north' }] }
        break
      case 'shapes changed in place':
        a.shapes![0]!.id = 'south'
        break
      case 'rows copied':
        b = { ...a, data: a.data.map((r) => ({ ...r })) }
        break
      case 'equal date, new object':
        b = {
          ...a,
          data: a.data.map((r) => ({ ...r, x: new Date((r.x as Date).getTime()) })),
        }
        break
      case 'date moved':
        b = {
          ...a,
          data: a.data.map((r, i) =>
            i ? r : { ...r, x: new Date((r.x as Date).getTime() + 86_400_000) },
          ),
        }
        break
    }
    const kept = attempt(() => {
      const after = drawnValues(b.data, keysOf(b))
      return sameChart(before, b) && Array.isArray(drawnBefore) && sameValues(drawnBefore, after)
    })
    observe('redraws', typeof kept === 'boolean' ? !kept : kept)
  },
  check: (_p, obs, e) => differs('redraws', 'redraw', seen(obs, 'redraws'), e.redraws) ?? pass,
  calibrations: [
    {
      name: 'a value changed in place kept the old layout',
      law: 'redraw',
      history: { constructed: 'value changed in place' },
      corrupt: (trace) =>
        trace.map((o) => (o.checkpoint === 'redraws' ? { ...o, value: false } : o)),
    },
    {
      name: 'an equal copy laid out again',
      law: 'redraw',
      history: { constructed: 'equal copy' },
      corrupt: (trace) =>
        trace.map((o) => (o.checkpoint === 'redraws' ? { ...o, value: true } : o)),
    },
  ],
})
