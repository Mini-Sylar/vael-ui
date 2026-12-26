// Distributions: how values spread. Histogram, box, violin, ridgeline and 2-D density.
import type { ChartPoint } from '@tanstack/charts'
import { defineChart } from '@tanstack/charts'
import { boxX, boxY } from '@tanstack/charts/box'
import { dot } from '@tanstack/charts/dot'
import { decorative } from '@tanstack/charts/mark/decorative'
import { rect } from '@tanstack/charts/rect'
import { ridgelineY } from '@tanstack/charts/ridgeline'
import { scaleBand } from '@tanstack/charts/scales/band'
import { scaleLinear } from '@tanstack/charts/scales/linear'
import { scalePoint } from '@tanstack/charts/scales/point'
import { densityContour } from '@tanstack/charts/spatial/density'
import { tickY } from '@tanstack/charts/tick'
import { violinY } from '@tanstack/charts/violin'
import type { ChartBase, Family, FamilyContext, FamilyTooltip, Key } from './family'
import { family, sequential } from './family'

/** Counts of a value in equal ranges, as bars that touch. */
export interface HistogramConfig<T> extends ChartBase<T> {
  type: 'histogram'
  /** The key to count, such as `'nights'`. */
  value: Key<T>
  /** About how many ranges to split the values into; rounded to even steps. @default from the row count */
  bins?: number
  /** A key that splits the rows into groups, each in its own colour, stacked in every range. */
  by?: Key<T>
  /** Lines across the plot at each value tick. @default true */
  grid?: boolean
}

/** Median, quartiles and spread of a value, as a box and whiskers. */
export interface BoxConfig<T> extends ChartBase<T> {
  type: 'box'
  /** The key to summarise, such as `'rate'`. */
  value: Key<T>
  /** A key that splits the rows into groups, one box each. */
  by?: Key<T>
  /** Boxes run left to right, with the groups down the side. */
  horizontal?: boolean
  /** Lines across the plot at each value tick. @default true */
  grid?: boolean
}

/** The shape of a value's spread, mirrored around a centre line, with the median marked. */
export interface ViolinConfig<T> extends ChartBase<T> {
  type: 'violin'
  /** The key whose spread is drawn, such as `'rate'`. */
  value: Key<T>
  /** A key that splits the rows into groups, one shape each. */
  by?: Key<T>
  /** Lines across the plot at each value tick. @default true */
  grid?: boolean
}

/** One smooth density curve per group, stacked in rows that overlap a little. */
export interface RidgelineConfig<T> extends ChartBase<T> {
  type: 'ridgeline'
  /** The key whose spread is drawn, such as `'temperature'`. */
  value: Key<T>
  /** The key that names each row, in the order the rows first appear. */
  by: Key<T>
  /** Lines across the plot at each value tick. @default true */
  grid?: boolean
}

/** Where points crowd together, as shaded contours over the points. */
export interface DensityConfig<T> extends ChartBase<T> {
  type: 'density'
  /** The key along the horizontal axis. */
  x: Key<T>
  /** The key up the vertical axis. */
  y: Key<T>
  /** Writes each `x` value, on its axis and in the tooltip. */
  xFormat?: (value: number) => string
  /** Lines across the plot at each value tick. @default true */
  grid?: boolean
}

export type DistributionsConfig<T> =
  | HistogramConfig<T>
  | BoxConfig<T>
  | ViolinConfig<T>
  | RidgelineConfig<T>
  | DensityConfig<T>

// ---- Small statistics helpers.

interface Stats {
  n: number
  min: number
  q1: number
  median: number
  q3: number
  max: number
  /** Silverman's rule-of-thumb kernel bandwidth. */
  h: number
  sorted: number[]
}

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

const quantile = (s: readonly number[], p: number) => {
  if (!s.length) return NaN
  const i = (s.length - 1) * p
  const lo = Math.floor(i)
  return s[lo]! + (s[Math.min(lo + 1, s.length - 1)]! - s[lo]!) * (i - lo)
}

function statsOf(values: readonly number[]): Stats {
  const sorted = [...values].sort((a, b) => a - b)
  const n = sorted.length
  const mean = sorted.reduce((a, b) => a + b, 0) / Math.max(1, n)
  const sd = Math.sqrt(sorted.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, n - 1))
  const q1 = quantile(sorted, 0.25)
  const q3 = quantile(sorted, 0.75)
  const spread = Math.min(sd, (q3 - q1) / 1.34) || sd || Math.abs(mean) * 0.1 || 1
  return {
    n,
    min: sorted[0] ?? NaN,
    q1,
    median: quantile(sorted, 0.5),
    q3,
    max: sorted[n - 1] ?? NaN,
    h: 0.9 * spread * Math.max(1, n) ** -0.2,
    sorted,
  }
}

/** Gaussian kernel density of `s` at each of `at`. */
function kde(s: Stats, at: readonly number[]): number[] {
  const k = 1 / (s.n * s.h * Math.sqrt(2 * Math.PI))
  return at.map((x) => {
    let sum = 0
    for (const v of s.sorted) sum += Math.exp(-0.5 * ((x - v) / s.h) ** 2)
    return sum * k
  })
}

const range = (lo: number, hi: number, count: number) =>
  Array.from({ length: count }, (_, i) => lo + ((hi - lo) * i) / (count - 1))

/** An even step near `span / count`: 1, 2 or 5 times a power of ten. */
function niceStep(span: number, count: number) {
  const raw = span / Math.max(1, count)
  const p = 10 ** Math.floor(Math.log10(raw))
  const f = raw / p
  return (f >= 7.5 ? 10 : f >= 3.5 ? 5 : f >= 1.5 ? 2 : 1) * p
}

/** Bin edges on even steps that cover every value. */
function thresholds(min: number, max: number, count: number): number[] {
  if (min === max) return [min - 0.5, max + 0.5]
  const step = niceStep(max - min, count)
  const lo = Math.floor(min / step) * step
  const hi = Math.max(lo + step, Math.ceil(max / step) * step)
  const out: number[] = []
  for (let v = lo; v <= hi + step / 2; v += step) out.push(Math.round(v / step) * step)
  return out
}

// ---- Rows split by an optional key, in the order the groups first appear.

interface Group {
  name: string
  color: string
  values: number[]
}

function groupsOf(
  data: readonly Record<string, unknown>[],
  value: string,
  by: string | undefined,
  ctx: FamilyContext,
  fallback: string,
): Group[] {
  const map = new Map<string, number[]>()
  for (const r of data) {
    const v = Number(r[value])
    if (!Number.isFinite(v)) continue
    if (by && r[by] == null) continue
    const name = by ? ctx.formatText(r[by]) : fallback
    let list = map.get(name)
    if (!list) map.set(name, (list = []))
    list.push(v)
  }
  return [...map].map(([name, values], i) => ({ name, values, color: ctx.color(undefined, i) }))
}

const legendOf = (groups: Group[]) =>
  groups.map((g) => ({ key: g.name, label: g.name, color: g.color }))

/** A share of a colour over the surface: an opaque fill that hides what is behind it. */
const solid = (color: string, share: number) =>
  `color-mix(in oklab, ${color} ${share}%, var(--ui-surface))`

/** A number without float noise, for values the chart computed. */
const tidy = (v: number) => Math.round(v * 100) / 100

const colorScale = (groups: Group[]) => ({
  domain: groups.map((g) => g.name),
  range: groups.map((g) => g.color),
})

const valueAxis = (c: ChartBase<any> & { grid?: boolean }) => ({
  scale: scaleLinear,
  nice: true,
  grid: c.grid ?? true,
  axis: c.format ? { ticks: { format: c.format } } : undefined,
})

/** The rows a box or violin tooltip shows. */
function summaryTip(g: Group, ctx: FamilyContext): FamilyTooltip {
  const s = statsOf(g.values)
  const row = (label: string, value: number, plain = false) => ({
    label,
    value,
    formatted: plain ? ctx.formatText(value) : ctx.formatValue(tidy(value)),
    color: g.color,
  })
  return {
    title: g.name,
    rows: [
      row(ctx.t.median, s.median),
      row(ctx.t.q1, s.q1),
      row(ctx.t.q3, s.q3),
      row(ctx.t.min, s.min),
      row(ctx.t.max, s.max),
      row(ctx.t.n, s.n, true),
    ],
  }
}

const rowsOf = (c: { data: readonly unknown[] }) => c.data as readonly Record<string, unknown>[]

// ---- Histogram.

interface HistogramBins {
  edges: number[]
  groups: Group[]
  /** Counts per group, per bin. */
  counts: number[][]
}

function histogramBins(c: HistogramConfig<any>, ctx: FamilyContext): HistogramBins {
  const groups = groupsOf(rowsOf(c), c.value, c.by, ctx, c.value)
  const all = groups.flatMap((g) => g.values)
  if (!all.length) return { edges: [], groups, counts: [] }
  const min = Math.min(...all)
  const max = Math.max(...all)
  // Sturges: one more than log2 of the row count.
  const edges = thresholds(min, max, c.bins ?? Math.ceil(Math.log2(all.length)) + 1)
  const last = edges.length - 2
  const counts = groups.map((g) => {
    const out = Array.from({ length: last + 1 }, () => 0)
    for (const v of g.values) {
      // The last range keeps its top edge.
      const above = edges.findIndex((e) => e > v)
      out[above < 0 ? last : Math.min(last, Math.max(0, above - 1))]!++
    }
    return out
  })
  return { edges, groups, counts }
}

interface BinRow {
  g: string
  i: number
  y1: number
  y2: number
}

const histogram = family<HistogramConfig<any>>({
  build(c, ctx) {
    const { edges, groups, counts } = histogramBins(c, ctx)
    const rows: BinRow[] = []
    // Groups stack in each range, in legend order from the baseline up.
    const below = edges.map(() => 0)
    groups.forEach((g, gi) =>
      counts[gi]!.forEach((count, i) => {
        if (!count) return
        rows.push({ g: g.name, i, y1: below[i]!, y2: (below[i]! += count) })
      }),
    )
    const lo = edges[0] ?? 0
    const hi = edges[edges.length - 1] ?? 1
    return defineChart({
      marks: [
        rect(rows, {
          // Its middle: what the pointer's nearest range is measured to.
          x: (r: BinRow) => (edges[r.i]! + edges[r.i + 1]!) / 2,
          x1: (r: BinRow) => edges[r.i]!,
          x2: (r: BinRow) => edges[r.i + 1]!,
          y1: 'y1',
          y2: 'y2',
          color: 'g',
          key: (r: BinRow) => `${r.g}|${r.i}`,
        }),
      ],
      scales: {
        x: {
          scale: scaleLinear().domain([lo, hi]),
          axis: {
            ticks: { values: edges.length <= 16 ? edges : undefined, format: c.format },
            tickLabels: { thin: true },
          },
        },
        y: { scale: scaleLinear, nice: true, grid: c.grid ?? true },
      },
      color: colorScale(groups),
    } as never) as never
  },
  legend: (c, ctx) => (c.by ? legendOf(histogramBins(c, ctx).groups) : []),
  tooltip(points, c, ctx) {
    const d = points[0]?.datum as BinRow | undefined
    if (!d) return null
    const { edges, groups, counts } = histogramBins(c, ctx)
    return {
      title: `${ctx.formatValue(edges[d.i]!)} – ${ctx.formatValue(edges[d.i + 1]!)}`,
      // Only the groups with values in this range.
      rows: groups.flatMap((g, gi) => {
        const n = counts[gi]![d.i]!
        if (!n) return []
        return [
          {
            label: c.by ? g.name : ctx.t.count,
            value: n,
            formatted: ctx.formatText(n),
            color: g.color,
          },
        ]
      }),
    }
  },
  focus: 'group-x',
  rects: 'bars',
  band: true,
})

// ---- Box.

const box = family<BoxConfig<any>>({
  build(c, ctx) {
    const groups = groupsOf(rowsOf(c), c.value, c.by, ctx, c.value)
    const across = !!c.horizontal
    const marks = groups.map((g, i) => {
      const rows = g.values.map((v, k) => ({ c: g.name, v, k }))
      const look = {
        id: `box-${i}`,
        key: 'k' as const,
        // A light, opaque wash of the group's colour over the whisker; full colour on the lines.
        fill: solid(g.color, 24),
        fillOpacity: 1,
        stroke: g.color,
        inset: 2,
        r: 3,
      }
      return across
        ? boxX(rows, { ...look, x: 'v', y: 'c' })
        : boxY(rows, { ...look, x: 'c', y: 'v' })
    })
    const category = {
      scale: () => scaleBand<string>().padding(0.5),
      axis: { tickLabels: { thin: true } },
    }
    return defineChart({
      marks,
      scales: across ? { x: valueAxis(c), y: category } : { x: category, y: valueAxis(c) },
      // Boxes in a row are read one group at a time.
      focus: across ? 'group-y' : 'group-x',
    } as never) as never
  },
  tooltip(points, c, ctx) {
    const d = points[0]?.datum as { category?: unknown } | undefined
    const g = groupsOf(rowsOf(c), c.value, c.by, ctx, c.value).find(
      (g) => g.name === String(d?.category),
    )
    return g ? summaryTip(g, ctx) : null
  },
  focus: 'group-x',
  rects: 'tiles',
  // No legend: the category axis names each box. No dim: a faded box shows its whisker.
  dim: false,
})

// ---- Violin.

interface ProfileRow {
  c: string
  at: number
  w: number
}

/** Each group's density as rows from 0 to 1, out to one bandwidth past its ends. */
function profiles(groups: Group[], samples: number, span?: [number, number]): ProfileRow[] {
  return groups.flatMap((g) => {
    const s = statsOf(g.values)
    if (!s.n) return []
    const at = range(span?.[0] ?? s.min - s.h, span?.[1] ?? s.max + s.h, samples)
    const d = kde(s, at)
    const peak = Math.max(...d) || 1
    return at.map((x, j) => ({ c: g.name, at: x, w: d[j]! / peak }))
  })
}

const violin = family<ViolinConfig<any>>({
  build(c, ctx) {
    const groups = groupsOf(rowsOf(c), c.value, c.by, ctx, c.value)
    const medians = groups.map((g) => ({ c: g.name, median: statsOf(g.values).median }))
    const colors = new Map(groups.map((g) => [g.name, g.color]))
    return defineChart({
      marks: [
        // The shape is drawn; the median tick is what hover and the arrow keys land on.
        decorative(
          violinY(profiles(groups, 48), {
            x: 'c',
            y: 'at',
            width: 'w',
            span: 0.8,
            color: 'c',
            // Opaque, as a box is: a light wash of the group's colour, the outline in full.
            fill: (r: ProfileRow) => solid(colors.get(r.c)!, 24),
            fillOpacity: 1,
            stroke: (r: ProfileRow) => colors.get(r.c)!,
            key: (r: ProfileRow) => `${r.c}|${r.at}`,
          }),
        ),
        tickY(medians, {
          x: 'c',
          y: 'median',
          span: 0.32,
          stroke: (r: { c: string }) => colors.get(r.c)!,
          key: 'c',
        }),
      ],
      scales: {
        x: { scale: () => scalePoint<string>().padding(0.5) },
        y: valueAxis(c),
      },
      color: colorScale(groups),
    } as never) as never
  },
  tooltip(points, c, ctx) {
    const name = (points[0]?.datum as { c?: string } | undefined)?.c
    const g = groupsOf(rowsOf(c), c.value, c.by, ctx, c.value).find((g) => g.name === name)
    return g ? summaryTip(g, ctx) : null
  },
  focus: 'group-x',
  rects: 'tiles',
})

// ---- Ridgeline.

// Rows share one colour: the axis names each, so there is no legend.
const ridges = (c: RidgelineConfig<any>, ctx: FamilyContext) =>
  groupsOf(rowsOf(c), c.value, c.by, ctx, c.value).map((g) => ({
    ...g,
    color: ctx.color(undefined, 0),
  }))

const ridgeline = family<RidgelineConfig<any>>({
  build(c, ctx) {
    const groups = ridges(c, ctx)
    const stats = groups.map((g) => statsOf(g.values))
    const pad = Math.max(0, ...stats.map((s) => s.h || 0))
    const lo = Math.min(...stats.map((s) => s.min)) - pad
    const hi = Math.max(...stats.map((s) => s.max)) + pad
    const medians = groups.map((g, i) => ({ c: g.name, median: stats[i]!.median }))
    const color = groups[0]?.color ?? 'var(--ui-chart-1)'
    return defineChart({
      marks: [
        // A mark per row, top row first: each opaque ridge hides the one behind it.
        ...groups.map((g, i) =>
          decorative(
            ridgelineY(profiles([g], 64, [lo, hi]), {
              id: `ridge-${i}`,
              x: 'at',
              y: 'c',
              height: 'w',
              overlap: 1.3,
              fill: solid(color, 22),
              fillOpacity: 1,
              stroke: color,
              key: (r: ProfileRow) => `${r.c}|${r.at}`,
            }),
          ),
        ),
        // Each row's median on its baseline, where hover and the arrow keys land.
        dot(medians, { x: 'median', y: 'c', fill: color, r: 3.5, key: 'c' }),
      ],
      scales: {
        x: {
          scale: scaleLinear().domain(lo <= hi ? [lo, hi] : [0, 1]),
          grid: c.grid ?? true,
          axis: c.format ? { ticks: { format: c.format } } : undefined,
        },
        // An empty first slot leaves room for the top row's peak.
        y: {
          scale: scalePoint<string>()
            .domain(['', ...groups.map((g) => g.name)])
            .padding(0.3),
        },
      },
    } as never) as never
  },
  tooltip(points, c, ctx) {
    const name = (points[0]?.datum as { c?: string } | undefined)?.c
    const g = ridges(c, ctx).find((g) => g.name === name)
    if (!g) return null
    const s = statsOf(g.values)
    return {
      title: g.name,
      rows: [
        {
          label: ctx.t.median,
          value: s.median,
          formatted: ctx.formatValue(tidy(s.median)),
          color: g.color,
        },
        { label: ctx.t.n, value: s.n, formatted: ctx.formatText(s.n), color: g.color },
      ],
    }
  },
  focus: 'group-y',
})

// ---- Density.

const LEVELS = 6

const density = family<DensityConfig<any>>({
  build(c, ctx) {
    const plain = (v: number) => ctx.formatText(tidy(v))
    const rows = rowsOf(c).filter((r) => finite(r[c.x]) && finite(r[c.y]))
    // Light at the edge to strong at the core; each ring stacks on the one outside it.
    const step = (_d: unknown, { index, data }: { index: number; data: readonly unknown[] }) =>
      Math.min(LEVELS - 1, Math.floor((index / Math.max(1, data.length)) * LEVELS))
    return defineChart({
      marks: [
        densityContour(rows, {
          x: c.x as never,
          y: c.y as never,
          thresholds: LEVELS,
          bandwidth: 22,
          fill: (d, at) => sequential(step(d, at), LEVELS),
          fillOpacity: 1,
          stroke: 'var(--ui-surface)',
          strokeWidth: 1,
        }),
        dot(rows, {
          x: c.x,
          y: c.y,
          r: 1.75,
          fill: 'color-mix(in oklab, var(--ui-text) 60%, transparent)',
          stroke: 'none',
          key: (_r: unknown, { index }: { index: number }) => index,
        } as never),
      ],
      scales: {
        x: {
          scale: scaleLinear,
          nice: true,
          grid: c.grid ?? true,
          axis: { ticks: { format: c.xFormat ?? plain } },
        },
        y: {
          scale: scaleLinear,
          nice: true,
          grid: c.grid ?? true,
          axis: { ticks: { format: c.format ?? plain } },
        },
      },
    } as never) as never
  },
  tooltip(points: readonly ChartPoint[], c, ctx) {
    const p = points[0]
    if (!p) return null
    const color = 'var(--ui-chart-1)'
    const x = tidy(Number(p.xValue))
    const y = tidy(Number(p.yValue))
    return {
      title: '',
      rows: [
        { label: c.x, value: x, formatted: c.xFormat ? c.xFormat(x) : ctx.formatText(x), color },
        { label: c.y, value: y, formatted: ctx.formatValue(y), color },
      ],
    }
  },
  focus: 'nearest',
})

export const distributionsFamilies: Record<string, Family<any>> = {
  histogram,
  box,
  violin,
  ridgeline,
  density,
}
