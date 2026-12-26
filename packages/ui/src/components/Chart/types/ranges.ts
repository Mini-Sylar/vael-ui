// Ranges chart types: a waterfall, candlesticks, spans on rows (Gantt) and the gap between two lines.
import { defineChart } from '@tanstack/charts'
import type { ChartDefinition } from '@tanstack/charts'
import { barY } from '@tanstack/charts/bar'
import { differenceY } from '@tanstack/charts/difference'
import { lineY } from '@tanstack/charts/line'
import { link } from '@tanstack/charts/link'
import { decorative } from '@tanstack/charts/mark/decorative'
import { rect } from '@tanstack/charts/rect'
import { scaleBand } from '@tanstack/charts/scales/band'
import { scaleLinear } from '@tanstack/charts/scales/linear'
import { scaleUtc } from '@tanstack/charts/scales/time'
import { waterfall as waterfallLayout } from '@tanstack/charts/transform/waterfall'
import { family } from './family'
import type { ChartBase, ChartSeries, Family, FamilyContext, FamilyLegendItem, Key } from './family'

/** Steps that add up: each bar starts where the last one ended. */
export interface WaterfallConfig<T> extends ChartBase<T> {
  type: 'waterfall'
  /** The key that names each step, such as `'month'` or `'item'`. */
  x: Key<T>
  /** The key with each step's change: above zero rises, below zero falls. */
  value: Key<T>
  /** A last bar with the running total. Text names it. `false` leaves it out. @default true, named 'Total' */
  total?: boolean | string
  /** Lines across the plot at each value tick. @default true */
  grid?: boolean
}

/** A price over each period: the open, the close, and the range it traded in. */
export interface CandlestickConfig<T> extends ChartBase<T> {
  type: 'candlestick'
  /** The key with each period: a `Date` or text. Each row gets its own slot, so gaps close up. */
  x: Key<T>
  /** The key with the first price of the period. */
  open: Key<T>
  /** The key with the highest price of the period. */
  high: Key<T>
  /** The key with the lowest price of the period. */
  low: Key<T>
  /** The key with the last price of the period. */
  close: Key<T>
  /** Writes each `x` value, on its axis and as the tooltip's title. */
  xFormat?: (value: any) => string
  /** Lines across the plot at each value tick. @default true */
  grid?: boolean
}

/** Spans from a start to an end on named rows, as in a schedule. */
export interface RangeConfig<T> extends ChartBase<T> {
  type: 'range'
  /** The key that names each row. Rows with the same name share a line. */
  y: Key<T>
  /** The key where each span starts: a number or a `Date`. */
  start: Key<T>
  /** The key where each span ends: a number or a `Date`. */
  end: Key<T>
  /** The key that colours each span and names it in the legend, such as `'status'`. */
  by?: Key<T>
  /** Writes each start and end, on the axis and in the tooltip. */
  xFormat?: (value: any) => string
  /** Lines down the plot at each tick. @default true */
  grid?: boolean
}

/** Two lines with the gap between them filled in the colour of whichever is higher. */
export interface DifferenceConfig<T> extends ChartBase<T> {
  type: 'difference'
  /** The key along the bottom: a `Date` or a number. */
  x: Key<T>
  /** The two keys to compare, each a key or a series with its own `label` and `color`. */
  y: readonly [Key<T> | ChartSeries<T>, Key<T> | ChartSeries<T>]
  /** Writes each `x` value, on its axis and as the tooltip's title. */
  xFormat?: (value: any) => string
  /** Lines across the plot at each value tick. @default true */
  grid?: boolean
}

export type RangesConfig<T> =
  | WaterfallConfig<T>
  | CandlestickConfig<T>
  | RangeConfig<T>
  | DifferenceConfig<T>

type Row = Record<string, any>
type Def = ChartDefinition<any, any, any>

const textOf = (v: unknown) => (v instanceof Date ? v.toISOString() : String(v ?? ''))
const valueAxis = (c: ChartBase<any> & { grid?: boolean }) => ({
  scale: scaleLinear,
  nice: true,
  grid: c.grid ?? true,
  axis: c.format ? { ticks: { format: c.format } } : undefined,
})
// A category axis that writes each text key back as its row's own value.
const categoryAxis = (
  byText: Map<string, unknown>,
  write: (v: unknown) => string,
  pad: number,
) => ({
  scale: () => scaleBand<string>().padding(pad),
  axis: {
    ticks: { format: (v: unknown) => write(byText.has(String(v)) ? byText.get(String(v)) : v) },
    tickLabels: { thin: true },
  },
})
const signed = (v: number, ctx: FamilyContext) => (v > 0 ? '+' : '') + ctx.formatValue(v)
const row = (label: string, value: number, formatted: string, color: string) => ({
  label,
  value,
  formatted,
  color,
})

// ---- Waterfall.
const KINDS = ['increase', 'decrease', 'total'] as const
const kindColor = (ctx: FamilyContext) => ({
  increase: ctx.color('success', 0),
  decrease: ctx.color('danger', 1),
  // The chart's first colour: the brand.
  total: ctx.color(undefined, 0),
})
const totalName = (c: WaterfallConfig<any>, ctx: FamilyContext) =>
  c.total === false ? undefined : typeof c.total === 'string' ? c.total : ctx.t.total
// Each step with where it starts and ends; the total row is named by `total`.
function bridge(c: WaterfallConfig<any>, ctx: FamilyContext) {
  const name = totalName(c, ctx)
  const rows = waterfallLayout(c.data as Row[], { value: c.value, total: !!name }) as Row[]
  return rows.map((r, i): Row => ({
    ...r,
    $x: r.kind === 'total' ? `${name}​` : textOf(r[c.x]),
    $name: r.kind === 'total' ? name! : r[c.x],
    $i: i,
  }))
}

const waterfall = family<WaterfallConfig<any>>({
  build(c, ctx) {
    const steps = bridge(c, ctx)
    const paint = kindColor(ctx)
    // A thin line from each step's end to the next one's start.
    const joins = steps.slice(0, -1).map((s, i) => ({ a: s.$x, b: steps[i + 1]!.$x, y: s.end }))
    const byText = new Map<string, unknown>(steps.map((s) => [s.$x, s.$name]))
    return defineChart({
      marks: [
        decorative(
          link(joins, {
            x1: 'a',
            x2: 'b',
            y1: 'y',
            y2: 'y',
            key: (j: { a: string }) => `join:${j.a}`,
            stroke: 'var(--ui-text-muted)',
            strokeOpacity: 0.5,
          } as never),
        ),
        barY(steps, {
          x: '$x',
          y1: 'start',
          y2: 'end',
          color: 'kind',
          key: (s: { $x: string }) => s.$x,
        } as never),
      ],
      scales: {
        x: categoryAxis(byText, ctx.formatText, 0.36),
        y: valueAxis(c),
      },
      color: { domain: [...KINDS], range: KINDS.map((k) => paint[k]) },
    } as never) as unknown as Def
  },
  legend(c, ctx) {
    const paint = kindColor(ctx)
    const steps = bridge(c, ctx)
    const has = (k: string) => steps.some((s) => s.kind === k)
    const items: FamilyLegendItem[] = [
      { key: 'increase', label: ctx.t.increase, color: paint.increase },
      { key: 'decrease', label: ctx.t.decrease, color: paint.decrease },
    ]
    if (has('total')) items.push({ key: 'total', label: totalName(c, ctx)!, color: paint.total })
    return items.filter((i) => has(i.key))
  },
  tooltip(points, c, ctx) {
    const s = points[0]?.datum as Row | undefined
    if (!s) return null
    const paint = kindColor(ctx)
    const color = paint[s.kind as keyof typeof paint]
    const title = ctx.formatText(s.$name)
    if (s.kind === 'total')
      return { title, rows: [row(title, s.end, ctx.formatValue(s.end), color)] }
    return {
      title,
      rows: [
        row(ctx.t.change, s.delta, signed(s.delta, ctx), color),
        row(ctx.t.runningTotal, s.end, ctx.formatValue(s.end), 'var(--ui-text-muted)'),
      ],
    }
  },
  drawn: (c) => (c.data as Row[]).flatMap((r) => [r[c.x], r[c.value]]).concat(c.total),
  focus: 'group-x',
  rects: 'bars',
  band: true,
})

// ---- Candlestick.
const candleColor = (ctx: FamilyContext) => ({
  up: ctx.color('success', 0),
  down: ctx.color('danger', 1),
})
const candlestick = family<CandlestickConfig<any>>({
  build(c, ctx) {
    const paint = candleColor(ctx)
    const rows = (c.data as Row[]).map((r, i): Row => ({
      ...r,
      $i: i,
      $x: textOf(r[c.x]),
      $dir: Number(r[c.close]) >= Number(r[c.open]) ? 'up' : 'down',
    }))
    const byText = new Map<string, unknown>(rows.map((r) => [r.$x, r[c.x]]))
    const key = (r: { $x: string }) => r.$x
    return defineChart({
      marks: [
        // The wick behind the body, from the low to the high.
        decorative(
          link(rows, {
            x1: '$x',
            x2: '$x',
            y1: c.low,
            y2: c.high,
            color: '$dir',
            key: (r: { $x: string }) => `wick:${r.$x}`,
          } as never),
        ),
        barY(rows, {
          x: '$x',
          y1: c.open,
          y2: c.close,
          color: '$dir',
          key,
          maxThickness: 14,
        } as never),
      ],
      scales: {
        x: categoryAxis(byText, c.xFormat ?? ctx.formatText, 0.36),
        y: { ...valueAxis(c), nice: true },
      },
      color: { domain: ['up', 'down'], range: [paint.up, paint.down] },
    } as never) as unknown as Def
  },
  tooltip(points, c, ctx) {
    const r = points[0]?.datum as Row | undefined
    if (!r) return null
    const color = candleColor(ctx)[r.$dir as 'up' | 'down']
    const title = (c.xFormat ?? ctx.formatText)(r[c.x])
    return {
      title,
      rows: (['open', 'high', 'low', 'close'] as const).map((k) =>
        row(ctx.t[k], Number(r[c[k]]), ctx.formatValue(Number(r[c[k]])), color),
      ),
    }
  },
  focus: 'group-x',
  // Bodies are tiles (the default): every corner alike, grown from the centre.
  rects: 'tiles',
  // Wicks are decorative and would stay lit beside faded bodies.
  dim: false,
  band: true,
})

// ---- Range.
const DAY = 86_400_000
const days = (n: number, ctx: FamilyContext) =>
  ctx.t.days.replace(
    '{n}',
    new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(n),
  )
const groupsOf = (c: RangeConfig<any>) =>
  c.by ? [...new Set((c.data as Row[]).map((r) => textOf(r[c.by!])))] : []
const rangeColor = (c: RangeConfig<any>, ctx: FamilyContext, r: Row) => {
  const gs = groupsOf(c)
  return ctx.color(undefined, c.by ? Math.max(0, gs.indexOf(textOf(r[c.by]))) : 0)
}
const range = family<RangeConfig<any>>({
  build(c, ctx) {
    const rows = (c.data as Row[]).map((r, i): Row => ({
      ...r,
      $i: i,
      $by: c.by ? textOf(r[c.by]) : '',
    }))
    const sample = rows.find((r) => r[c.start] != null)?.[c.start]
    const write = c.xFormat ?? (sample instanceof Date ? ctx.formatText : c.format)
    const groups = groupsOf(c)
    return defineChart({
      marks: [
        rect(rows, {
          x1: c.start,
          x2: c.end,
          y: (r: Row) => ctx.formatText(r[c.y]),
          color: '$by',
          key: (r: { $i: number }) => `span:${r.$i}`,
        } as never),
      ],
      scales: {
        x: {
          scale: sample instanceof Date ? scaleUtc : scaleLinear,
          nice: !(sample instanceof Date),
          grid: c.grid ?? true,
          axis: write ? { ticks: { format: write } } : undefined,
        },
        y: { scale: () => scaleBand<string>().padding(0.45) },
      },
      color: c.by
        ? { domain: groups, range: groups.map((_, i) => ctx.color(undefined, i)) }
        : { domain: [''], range: [ctx.color(undefined, 0)] },
    } as never) as unknown as Def
  },
  legend(c, ctx) {
    return groupsOf(c).map((g, i) => ({ key: g, label: g, color: ctx.color(undefined, i) }))
  },
  tooltip(points, c, ctx) {
    const r = points[0]?.datum as Row | undefined
    if (!r) return null
    const a = r[c.start]
    const b = r[c.end]
    const color = rangeColor(c, ctx, r)
    const dates = a instanceof Date
    const write = (v: unknown) =>
      c.xFormat ? c.xFormat(v) : dates ? ctx.formatText(v) : ctx.formatValue(Number(v))
    const span = Number(b) - Number(a)
    // The span's group joins the row name, so a shared row still says which span this is.
    const title = [r[c.y], ...(c.by ? [r[c.by]] : [])].map(ctx.formatText).join(' · ')
    const rows = [
      row(ctx.t.start, Number(a), write(a), color),
      row(ctx.t.end, Number(b), write(b), color),
      dates
        ? row(ctx.t.duration, span / DAY, days(span / DAY, ctx), color)
        : row(ctx.t.duration, span, ctx.formatValue(span), color),
    ]
    return { title, rows }
  },
  focus: 'nearest',
  rects: 'tiles',
})

// ---- Difference.
const pair = (c: DifferenceConfig<any>, ctx: FamilyContext) =>
  c.y.map((s, i) => {
    const o = typeof s === 'string' ? { key: s } : s
    const own = typeof o.color === 'string' ? o.color : undefined
    return { key: o.key as string, label: o.label ?? (o.key as string), color: ctx.color(own, i) }
  })
const difference = family<DifferenceConfig<any>>({
  build(c, ctx) {
    const [a, b] = pair(c, ctx)
    const sample = (c.data as Row[]).find((r) => r[c.x] != null)?.[c.x]
    return defineChart({
      marks: [
        // `y2` is the first series: above the second, the gap takes its colour.
        decorative(
          differenceY(
            c.data as Row[],
            {
              x: c.x,
              y1: b!.key,
              y2: a!.key,
              key: (r: Row) => textOf(r[c.x]),
              stroke: 'none',
              comparisonStroke: 'none',
              positiveFill: a!.color,
              negativeFill: b!.color,
              // Strong enough to read on a dark surface too.
              fillOpacity: 0.32,
            } as never,
          ),
        ),
        // The two lines, one group each, so a month focuses both values; the fill's own lines stay unpainted.
        lineY(
          [a!, b!].flatMap((sr) =>
            (c.data as Row[]).map((r, i) => ({
              x: r[c.x],
              y: r[sr.key],
              s: sr.label,
              $row: r,
              $i: i,
            })),
          ),
          { x: 'x', y: 'y', color: 's', key: (p: Row) => `${p.s}|${textOf(p.x)}` } as never,
        ),
      ],
      color: { domain: [a!.label, b!.label], range: [a!.color, b!.color] },
      scales: {
        x: {
          scale: sample instanceof Date ? scaleUtc : scaleLinear,
          axis: { ticks: { format: c.xFormat ?? ctx.formatText }, tickLabels: { thin: true } },
        },
        y: valueAxis(c),
      },
    } as never) as unknown as Def
  },
  legend: (c, ctx) => pair(c, ctx),
  tooltip(points, c, ctx) {
    const r = (points[0]?.datum as Row | undefined)?.$row as Row | undefined
    if (!r) return null
    const [a, b] = pair(c, ctx)
    const va = Number(r[a!.key])
    const vb = Number(r[b!.key])
    return {
      title: (c.xFormat ?? ctx.formatText)(r[c.x]),
      rows: [
        row(a!.label, va, ctx.formatValue(va), a!.color),
        row(b!.label, vb, ctx.formatValue(vb), b!.color),
        row(ctx.t.difference, va - vb, signed(va - vb, ctx), va >= vb ? a!.color : b!.color),
      ],
    }
  },
  drawn: (c) =>
    (c.data as Row[]).flatMap((r) =>
      [c.x, ...c.y.map((s) => (typeof s === 'string' ? s : s.key))].map((k) => r[k]),
    ),
  focus: 'group-x',
  band: true,
})

export const rangesFamilies: Record<string, Family<any>> = {
  waterfall,
  candlestick,
  range,
  difference,
}
