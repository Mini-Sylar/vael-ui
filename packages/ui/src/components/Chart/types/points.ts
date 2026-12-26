// Points chart types: scatter (and bubble), heatmap and hexbin.
import type { ChartPoint } from '@tanstack/charts'
import { defineChart } from '@tanstack/charts'
import { dot } from '@tanstack/charts/dot'
import { lineY } from '@tanstack/charts/line'
import { decorative } from '@tanstack/charts/mark/decorative'
import { cell } from '@tanstack/charts/rect'
import { linearRegressionRowsY } from '@tanstack/charts/regression'
import { scaleBand } from '@tanstack/charts/scales/band'
import { scaleLinear } from '@tanstack/charts/scales/linear'
import { scaleUtc } from '@tanstack/charts/scales/time'
import { hexbin } from '@tanstack/charts/spatial/hexbin'
import type { ChartBase, Family, FamilyContext, FamilyLegendItem, Key } from './family'
import { family, sequential } from './family'

/** Each row as a dot: `x` against `y`, sized by `size`, coloured by `by`. */
export interface ScatterConfig<T> extends ChartBase<T> {
  type: 'scatter'
  /** The key on the horizontal axis: a number or a `Date`. */
  x: Key<T>
  /** The key on the vertical axis: a number. */
  y: Key<T>
  /** The key that sizes each dot, by area, for a bubble chart. */
  size?: Key<T>
  /** The key that groups the dots, with one colour and legend item per value. */
  by?: Key<T>
  /** Draws a least-squares line through each group. @default false */
  trend?: boolean
  /** Writes each `x` value, on its axis and in the tooltip. */
  xFormat?: (value: any) => string
  /** Lines across the plot at each tick. @default true */
  grid?: boolean
}

/** A grid of cells: a column per `x`, a row per `y`, shaded by `value`. */
export interface HeatmapConfig<T> extends ChartBase<T> {
  type: 'heatmap'
  /** The key for the columns: text, a number or a `Date`. */
  x: Key<T>
  /** The key for the rows: text, a number or a `Date`. */
  y: Key<T>
  /** The key that shades each cell, light for low values and strong for high ones. */
  value: Key<T>
  /** Writes each `x` value, on its axis and in the tooltip. */
  xFormat?: (value: any) => string
}

/** Many points counted into hexagons, shaded by how many fall in each. */
export interface HexbinConfig<T> extends ChartBase<T> {
  type: 'hexbin'
  /** The key on the horizontal axis: a number. */
  x: Key<T>
  /** The key on the vertical axis: a number. */
  y: Key<T>
}

export type PointsConfig<T> = ScatterConfig<T> | HeatmapConfig<T> | HexbinConfig<T>

// ---- Helpers.
type Row = Record<string, any>
const STEPS = 6
const ramp = (i: number) => sequential(i, STEPS)
const stepOf = (v: number, min: number, max: number) =>
  max <= min ? STEPS - 1 : Math.min(STEPS - 1, Math.floor(((v - min) / (max - min)) * STEPS))
// A step's edge, rounded to the step's own scale: 9.17 in steps of 5 reads 9.
const nice = (v: number, step: number) => {
  const unit = 10 ** Math.floor(Math.log10(Math.max(step, 1e-9)))
  return Math.round(v / unit) * unit
}
const num = (v: unknown) => (v instanceof Date ? v.getTime() : Number(v))
const keyText = (v: unknown) => (v instanceof Date ? v.toISOString() : String(v))
// Values in order of first appearance.
const distinct = (rows: readonly Row[], key: string) => {
  const seen = new Map<string, unknown>()
  for (const r of rows)
    if (r[key] != null && !seen.has(keyText(r[key]))) seen.set(keyText(r[key]), r[key])
  return seen
}
// The data's extent, widened 4% each side so edge hexagons fit; data that starts at zero stays there.
const padded = (vs: number[]) => {
  if (!vs.length) return [0, 1]
  const lo = Math.min(...vs)
  const hi = Math.max(...vs)
  const pad = (hi - lo || Math.abs(hi) || 1) * 0.04
  return [lo >= 0 ? Math.max(0, lo - pad) : lo - pad, hi <= 0 ? Math.min(0, hi + pad) : hi + pad]
}
const tickFormat = (f: (v: any) => string) => ({ ticks: { format: f } })

// ---- Scatter.
interface Dot {
  $x: number | Date
  $y: number
  $s?: number
  $g: string
  $row: Row
  $i: number
}
const groups = (c: ScatterConfig<Row>) =>
  c.by ? [...distinct(c.data, c.by).keys()] : [c.y as string]
const xOf = (c: { xFormat?: (v: any) => string }, ctx: FamilyContext) => (v: unknown) =>
  c.xFormat ? c.xFormat(v) : ctx.formatText(v)

const scatter = family<ScatterConfig<Row>>({
  build(c, ctx) {
    const names = groups(c)
    const rows: Dot[] = c.data
      .map((r, i) => [r, i] as const)
      .filter(([r]) => r[c.x] != null && r[c.y] != null)
      .map(([r, i]) => ({
        $x: r[c.x] instanceof Date ? r[c.x] : Number(r[c.x]),
        $y: Number(r[c.y]),
        $s: c.size ? Math.max(0, Number(r[c.size]) || 0) : undefined,
        $g: c.by ? keyText(r[c.by]) : (c.y as string),
        $row: r,
        $i: i,
      }))
    const time = rows[0]?.$x instanceof Date
    // Area follows the value: the radius grows with its square root.
    const max = Math.max(0, ...rows.map((r) => r.$s ?? 0))
    const size = c.size
      ? { r: (d: Dot) => d.$s ?? 0, rScale: (v: number) => 3 + 15 * Math.sqrt(max ? v / max : 0) }
      : { r: 4 }
    const marks: unknown[] = [
      dot(rows, {
        x: (d: Dot) => d.$x,
        y: (d: Dot) => d.$y,
        z: (d: Dot) => d.$g,
        color: (d: Dot) => d.$g,
        key: (d: Dot, { index }: { index: number }) => `${d.$g}|${index}`,
        ...size,
      } as never),
    ]
    if (c.trend) {
      const fit = linearRegressionRowsY(rows, {
        x: (d: Dot) => d.$x,
        y: (d: Dot) => d.$y,
        z: (d: Dot) => d.$g,
        ci: 0,
        samples: 2,
      })
      marks.unshift(
        decorative(
          lineY(
            fit as Row[],
            {
              x: 'x',
              y: 'y',
              z: 'group',
              color: 'group',
              key: (d: Row) => `trend|${d.group}`,
            } as never,
          ),
        ),
      )
    }
    return defineChart({
      marks: marks as never,
      scales: {
        x: {
          scale: time ? scaleUtc : scaleLinear,
          nice: true,
          grid: c.grid ?? true,
          axis: tickFormat(xOf(c, ctx)),
        },
        y: {
          scale: scaleLinear,
          nice: true,
          grid: c.grid ?? true,
          axis: c.format ? tickFormat(c.format) : undefined,
        },
      },
      color: { domain: names, range: names.map((_, i) => ctx.color(undefined, i)) },
      // Room for the largest bubble at the top and right edges.
      ...(c.size ? { margin: { top: 20, right: 20 } } : {}),
    } as never) as never
  },
  legend(c, ctx) {
    if (!c.by) return []
    return groups(c).map((g, i) => ({
      key: g,
      label: ctx.formatText(distinct(c.data, c.by!).get(g)),
      color: ctx.color(undefined, i),
    }))
  },
  tooltip(points, c, ctx) {
    const p = points.find((q) => (q.datum as Dot)?.$row) as ChartPoint<Dot> | undefined
    if (!p) return null
    const d = p.datum
    const color = p.color
    const rows = [
      { label: c.x, value: num(d.$x), formatted: xOf(c, ctx)(d.$x), color },
      { label: c.y, value: d.$y, formatted: ctx.formatValue(d.$y), color },
    ]
    if (c.size && d.$s != null)
      rows.push({ label: c.size, value: d.$s, formatted: ctx.formatText(d.$s), color })
    return {
      title: c.by ? ctx.formatText(d.$row[c.by]) : xOf(c, ctx)(d.$x),
      rows,
    }
  },
  focus: 'nearest',
})

// ---- Heatmap.
interface Cell {
  $x: string
  $y: string
  $v: number
  $step: number
  $row: Row
  $i: number
}
const extent = (c: HeatmapConfig<Row>) => {
  const vs = c.data.map((r) => Number(r[c.value])).filter(Number.isFinite)
  return vs.length ? [Math.min(...vs), Math.max(...vs)] : [0, 0]
}

const heatmap = family<HeatmapConfig<Row>>({
  build(c, ctx) {
    const xs = distinct(c.data, c.x)
    const ys = distinct(c.data, c.y)
    const [min, max] = extent(c) as [number, number]
    const rows: Cell[] = c.data
      .map((r, i) => [r, i] as const)
      .filter(([r]) => r[c.x] != null && r[c.y] != null && Number.isFinite(Number(r[c.value])))
      .map(([r, i]) => {
        const v = Number(r[c.value])
        return {
          $x: keyText(r[c.x]),
          $y: keyText(r[c.y]),
          $v: v,
          $step: stepOf(v, min, max),
          $row: r,
          $i: i,
        }
      })
    const steps = Array.from({ length: STEPS }, (_, i) => `s${i}`)
    const writeX = (t: unknown) => xOf(c, ctx)(xs.get(String(t)))
    const writeY = (t: unknown) => ctx.formatText(ys.get(String(t)))
    return defineChart({
      marks: [
        cell(rows, {
          x: (d: Cell) => d.$x,
          y: (d: Cell) => d.$y,
          color: (d: Cell) => `s${d.$step}`,
          key: (d: Cell) => `${d.$x}|${d.$y}`,
          inset: 1.5,
        } as never),
      ],
      scales: {
        x: {
          scale: () =>
            scaleBand<string>()
              .domain([...xs.keys()])
              .padding(0),
          axis: { ...tickFormat(writeX), tickLabels: { thin: true } },
        },
        y: {
          scale: () =>
            scaleBand<string>()
              .domain([...ys.keys()])
              .padding(0),
          axis: tickFormat(writeY),
        },
      },
      color: { domain: steps, range: steps.map((_, i) => ramp(i)) },
    } as never) as never
  },
  legend(c, ctx) {
    const [min, max] = extent(c) as [number, number]
    // Each step, labelled with the lowest value it holds.
    return Array.from({ length: STEPS }, (_, i) => ({
      key: `s${i}`,
      label: ctx.formatValue(nice(min + ((max - min) * i) / STEPS, (max - min) / STEPS)),
      color: ramp(i),
    })) satisfies FamilyLegendItem[]
  },
  tooltip(points, c, ctx) {
    const d = points[0]?.datum as Cell | undefined
    if (!d?.$row) return null
    return {
      title: `${xOf(c, ctx)(d.$row[c.x])} · ${ctx.formatText(d.$row[c.y])}`,
      rows: [
        { label: c.value, value: d.$v, formatted: ctx.formatValue(d.$v), color: ramp(d.$step) },
      ],
    }
  },
  drawn: (c) => c.data.map((r) => [r[c.x], r[c.y], r[c.value]]),
  focus: 'nearest',
  rects: 'tiles',
})

// ---- Hexbin.
interface Bin {
  x: number
  y: number
  count: number
}
const hex = family<HexbinConfig<Row>>({
  build(c) {
    const rows = c.data.filter(
      (r) => Number.isFinite(Number(r[c.x])) && Number.isFinite(Number(r[c.y])),
    )
    const xd = padded(rows.map((r) => Number(r[c.x])))
    const yd = padded(rows.map((r) => Number(r[c.y])))
    return defineChart({
      marks: [
        hexbin(rows, {
          x: (r: Row) => Number(r[c.x]),
          y: (r: Row) => Number(r[c.y]),
          binWidth: 18,
          // Shaded against the fullest bin on screen.
          fill: (b: Bin, { data }: { data: readonly Bin[] }) =>
            ramp(stepOf(b.count, 0, Math.max(1, ...data.map((q) => q.count)))),
          stroke: 'var(--ui-surface)',
          strokeWidth: 1,
          fillOpacity: 1,
        } as never),
      ],
      scales: {
        x: { scale: scaleLinear().domain(xd), nice: true, grid: true },
        y: {
          scale: scaleLinear().domain(yd),
          nice: true,
          grid: true,
          axis: c.format ? tickFormat(c.format) : undefined,
        },
      },
    } as never) as never
  },
  tooltip(points, c, ctx) {
    const p = points[0]
    const b = p?.datum as Bin | undefined
    if (!p || !b || b.count == null) return null
    return {
      // The bin's centre, to one decimal: it stands for a span.
      title: `${c.x} ${ctx.formatText(Math.round(b.x * 10) / 10)} · ${c.y} ${ctx.formatValue(Math.round(b.y * 10) / 10)}`,
      rows: [
        { label: ctx.t.count, value: b.count, formatted: ctx.formatText(b.count), color: p.color },
      ],
    }
  },
  focus: 'nearest',
})

export const pointsFamilies: Record<string, Family<any>> = {
  scatter,
  heatmap,
  hexbin: hex,
}
