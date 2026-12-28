// Radial chart types: radar, radial bars, rose (Nightingale) and gauge.
import type { ChartPoint } from '@tanstack/charts'
import { defineChart } from '@tanstack/charts'
import { decorative } from '@tanstack/charts/mark/decorative'
import {
  angleGrid,
  focusGroupAngle,
  polar,
  radialArea,
  radialBarAngle,
  radialBarRadius,
  radialDot,
  radialGrid,
  radialLine,
  radialText,
} from '@tanstack/charts/polar'
import { scaleBand } from '@tanstack/charts/scales/band'
import { scaleLinear } from '@tanstack/charts/scales/linear'
import { scalePoint } from '@tanstack/charts/scales/point'
import { drawnValues, uniqueKeys } from '../chartData'
import type { ChartBase, ChartSeries, Family, FamilyContext, FamilyTooltip, Key } from './family'
import { family, sequential } from './family'

/** One closed shape per series over shared spokes, for comparing profiles. */
export interface RadarConfig<T> extends ChartBase<T> {
  type: 'radar'
  /** The key that names each spoke: one spoke per row. */
  name: Key<T>
  /** The key to measure, or several, one shape each: `'score'`, `['alex', 'sam']`. */
  y: Key<T> | ChartSeries<T> | readonly (Key<T> | ChartSeries<T>)[]
  /** The value at the outer ring. @default the largest value, rounded up */
  max?: number
}

/** One ring per row, its arc as long as the value, on a faint full track. */
export interface RadialBarConfig<T> extends ChartBase<T> {
  type: 'radialBar'
  /** The key that names each ring, written at its start. */
  name: Key<T>
  /** The key that sets the length of each arc. */
  value: Key<T>
  /** A full track: one number for every ring, or a key for a target per row. @default the largest value */
  max?: number | Key<T>
}

/** Equal wedges round a circle, each wedge's area in proportion to its value. */
export interface RoseConfig<T> extends ChartBase<T> {
  type: 'rose'
  /** The key that names each wedge. */
  name: Key<T>
  /** The key that sizes each wedge. */
  value: Key<T>
}

/** A three-quarter dial per row, filled from `min` to the value; one row shows its value in the centre. */
export interface GaugeConfig<T> extends ChartBase<T> {
  type: 'gauge'
  /** The key that names each dial. */
  name: Key<T>
  /** The key for the reading. */
  value: Key<T>
  /** The full dial: one number for every row, or a key for a limit per row. */
  max: number | Key<T>
  /** The empty dial. @default 0 */
  min?: number
}

export type RadialConfig<T> = RadarConfig<T> | RadialBarConfig<T> | RoseConfig<T> | GaugeConfig<T>

// ---- Helpers.
type Row = Record<string, any>
const value = (v: unknown) => (v == null || v === '' ? NaN : Number(v))
const finite = (v: number) => (Number.isFinite(v) ? v : 0)
// A round top for a scale: 1, 2, 2.5 or 5 times a power of ten.
const niceCeil = (v: number) => {
  if (!(v > 0)) return 1
  const p = 10 ** Math.floor(Math.log10(v))
  return ([1, 2, 2.5, 5, 10].find((m) => m * p >= v) ?? 10) * p
}
// Grid lines and a faint track, quiet in light and dark.
const GRID = 'color-mix(in oklab, var(--ui-border) 70%, transparent)'
const TRACK = 'color-mix(in oklab, var(--ui-text) 7%, transparent)'
// Grid labels join the axes layer (Chart reads 'grid' in the class).
const GRID_LABELS = 'ui-chart-grid-labels'
const pct = (v: number) => `${Math.round(v * 100)}%`
// A name per row, kept apart when two rows share one.
const named = (rows: readonly Row[], name: string) => {
  const unique = uniqueKeys()
  return rows.map((r) => ({ key: unique(String(r[name])), raw: r[name] }))
}
// The per-row top of a dial or track.
const topOf = (max: unknown, r: Row, fallback: number) =>
  typeof max === 'number' ? max : typeof max === 'string' ? value(r[max]) : fallback
const asDefinition = (d: unknown) => d as ReturnType<Family<unknown>['build']>

// ---- Radar.
interface RadarSeries {
  key: string
  label: string
  color: string
}
const radarSeries = (c: RadarConfig<Row>, ctx: FamilyContext): RadarSeries[] =>
  (Array.isArray(c.y) ? c.y : [c.y]).map((s: Key<Row> | ChartSeries<Row>, i: number) => {
    const o = typeof s === 'string' ? { key: s } : s
    const own = typeof o.color === 'string' ? o.color : undefined
    return { key: o.key, label: o.label ?? o.key, color: ctx.color(own, i) }
  })
interface Vertex {
  $id: string
  $spoke: string
  $name: unknown
  $series: string
  $si: number
  $i: number
  $v: number
  $raw: number
}

const radar = family<RadarConfig<Row>>({
  build(c, ctx) {
    const rows = c.data ?? []
    const series = radarSeries(c, ctx)
    const spokes = named(rows, c.name)
    const top =
      c.max ??
      niceCeil(Math.max(0, ...rows.flatMap((r) => series.map((s) => finite(value(r[s.key]))))))
    const vertices: Vertex[] = series.flatMap((s, si) =>
      rows.map((r, ri) => {
        const raw = value(r[s.key])
        return {
          $id: `${s.key}|${spokes[ri]!.key}`,
          $spoke: spokes[ri]!.key,
          $name: spokes[ri]!.raw,
          $series: s.label,
          $si: si,
          $i: ri,
          $v: Math.max(0, finite(raw)),
          $raw: raw,
        }
      }),
    )
    // The first spoke again at the end closes each shape (no d3 closed curve here).
    const ring = series.flatMap((s, si) => {
      const own = vertices.filter((v) => v.$si === si)
      return own.length ? [...own, { ...own[0]!, $id: `${s.key}|$close` }] : []
    })
    const scales = () => ({
      angle: { scale: scalePoint<string>().domain(spokes.map((s) => s.key)), wrap: true },
      radius: { scale: scaleLinear().domain([0, top]) },
    })
    const frame = { radiusRatio: 0.74, inset: 4 }
    const colorOf = (d: { $si: number }) => series[d.$si]!.color
    return asDefinition(
      defineChart(
        {
          marks: [
            decorative(
              polar({
                ...frame,
                scales: scales(),
                guides: [
                  radialGrid({
                    values: [0.25, 0.5, 0.75, 1].map((f) => f * top),
                    shape: 'polygon',
                    stroke: GRID,
                    labelClassName: GRID_LABELS,
                  }),
                  angleGrid({
                    stroke: GRID,
                    labelOffset: 10,
                    labelClassName: GRID_LABELS,
                    format: (v) => ctx.formatText(spokes.find((s) => s.key === v)?.raw ?? v),
                  }),
                ],
                marks: [
                  radialArea(ring, {
                    angle: '$spoke',
                    radius: '$v',
                    z: '$series',
                    key: '$id',
                    fill: colorOf,
                    fillOpacity: 0.15,
                    // The outline is the line's; this hides the seam back to the centre.
                    stroke: 'none',
                  }),
                  radialLine(ring, {
                    angle: '$spoke',
                    radius: '$v',
                    z: '$series',
                    key: '$id',
                    stroke: colorOf,
                    strokeWidth: 2,
                  }),
                ],
              } as never),
            ),
            // The vertices carry hover and the arrow keys.
            polar({
              ...frame,
              scales: scales(),
              marks: [
                radialDot(vertices, {
                  angle: '$spoke',
                  radius: '$v',
                  z: '$series',
                  key: '$id',
                  // Smaller than Chart's focus dot (4), so the focused vertex stands out.
                  r: 2.5,
                  fill: colorOf,
                }),
              ],
            } as never),
          ],
          scales: { x: null, y: null },
        } as never,
        { focus: focusGroupAngle } as never,
      ),
    )
  },
  legend: (c, ctx) =>
    radarSeries(c, ctx).map((s) => ({ key: s.key, label: s.label, color: s.color })),
  tooltip(points, c, ctx) {
    const vs = points.map((p) => p.datum as Vertex).filter((d) => d && '$si' in d)
    if (!vs.length) return null
    const series = radarSeries(c, ctx)
    return {
      title: ctx.formatText(vs[0]!.$name),
      rows: [...vs]
        .sort((a, b) => a.$si - b.$si)
        .map((d) => ({
          label: d.$series,
          value: d.$raw,
          formatted: Number.isFinite(d.$raw) ? ctx.formatValue(d.$raw) : '–',
          color: series[d.$si]?.color ?? 'currentColor',
        })),
    }
  },
  drawn: (c) =>
    drawnValues(c.data ?? [], [
      c.name,
      ...(Array.isArray(c.y) ? c.y : [c.y]).map((s: Key<Row> | ChartSeries<Row>) =>
        typeof s === 'string' ? s : s.key,
      ),
    ]),
  follow: true,
  around: true,
})

// ---- Radial bar and gauge: arcs along a band of rings.
interface Arc {
  $key: string
  $name: unknown
  $i: number
  $v: number
  $top: number
  $min: number
  $f: number
}
const arcsOf = (c: RadialBarConfig<Row> | GaugeConfig<Row>, min: number): Arc[] => {
  const rows = c.data ?? []
  const names = named(rows, c.name)
  const largest = Math.max(0, ...rows.map((r) => finite(value(r[c.value]))))
  return rows.flatMap((r, i) => {
    const v = value(r[c.value])
    if (!Number.isFinite(v)) return []
    const top = topOf(c.max, r, largest)
    const span = top - min
    const f = span > 0 ? Math.min(1, Math.max(0, (v - min) / span)) : 0
    return [
      { $key: names[i]!.key, $name: names[i]!.raw, $i: i, $v: v, $top: top, $min: min, $f: f },
    ]
  })
}
const arcTip = (
  points: readonly ChartPoint[],
  ctx: FamilyContext,
  gauge: boolean,
): FamilyTooltip | null => {
  const d = points[0]?.datum as Arc | undefined
  if (!d || !('$f' in d)) return null
  const color = ctx.color(undefined, d.$i)
  const row = (label: string, v: number, formatted: string) => ({
    label,
    value: v,
    formatted,
    color,
  })
  const rows = [row(ctx.t.value, d.$v, ctx.formatValue(d.$v))]
  if (Number.isFinite(d.$top)) rows.push(row(ctx.t.max, d.$top, ctx.formatValue(d.$top)))
  if (!gauge && d.$top > 0) rows.push(row(ctx.t.share, d.$v / d.$top, pct(d.$v / d.$top)))
  return { title: ctx.formatText(d.$name), rows }
}

interface Rings {
  /** Where the sweep starts and ends, in radians from twelve o'clock. */
  start: number
  end: number
  /** The inner edge of the innermost ring, as a share of the radius. */
  inner: number
  padding: number
}
function ringsChart(arcs: Arc[], ctx: FamilyContext, o: Rings, extra: unknown[] = []) {
  // The first row outermost, so the names read top to bottom.
  const domain = arcs.map((a) => a.$key).reverse()
  const scales = () => ({
    angle: { scale: scaleLinear().domain([0, 1]) },
    radius: {
      scale: scaleBand<string>().domain(domain).padding(o.padding),
      range: [
        ({ radius }: { radius: number }) => radius * o.inner,
        ({ radius }: { radius: number }) => radius,
      ],
    },
  })
  const frame = { startAngle: o.start, endAngle: o.end, inset: 6 }
  const color = (a: Arc) => ctx.color(undefined, a.$i)
  return defineChart({
    marks: [
      decorative(
        polar({
          ...frame,
          scales: scales(),
          marks: [
            radialBarAngle(arcs, {
              radius: '$key',
              angle: () => 1,
              key: (a: Arc) => `${a.$key}|track`,
              cornerRadius: 'full',
              fill: TRACK,
            }),
          ],
        } as never),
      ),
      polar({
        ...frame,
        scales: scales(),
        marks: [
          radialBarAngle(arcs, {
            radius: '$key',
            angle: '$f',
            key: '$key',
            cornerRadius: 'full',
            fill: color,
          }),
        ],
      } as never),
      ...extra,
    ],
    scales: { x: null, y: null },
  } as never)
}
// Each ring's name at its start, out into the gap the sweep leaves.
const startLabels = (arcs: Arc[], ctx: FamilyContext, o: Rings, anchor: 'end' | 'start') =>
  decorative(
    polar({
      startAngle: o.start,
      endAngle: o.end,
      inset: 6,
      scales: {
        angle: { scale: scaleLinear().domain([0, 1]) },
        radius: {
          scale: scaleBand<string>()
            .domain(arcs.map((a) => a.$key).reverse())
            .padding(o.padding),
          range: [
            ({ radius }: { radius: number }) => radius * o.inner,
            ({ radius }: { radius: number }) => radius,
          ],
        },
      },
      marks: [
        radialText(arcs, {
          angle: () => 0,
          // A band of names; the typings expect a number.
          radius: '$key' as never,
          key: (a: Arc) => `${a.$key}|label`,
          text: (a: Arc) => ctx.formatText(a.$name),
          anchor,
          baseline: 'middle',
          dx: anchor === 'end' ? -8 : 8,
        }),
      ],
    } as never),
  )

const RADIAL_BAR: Rings = { start: 0, end: Math.PI * 1.5, inner: 0.3, padding: 0.28 }
const radialBar = family<RadialBarConfig<Row>>({
  build(c, ctx) {
    const arcs = arcsOf(c, 0)
    return asDefinition(
      ringsChart(arcs, ctx, RADIAL_BAR, [startLabels(arcs, ctx, RADIAL_BAR, 'end')]),
    )
  },
  tooltip: (points, _c, ctx) => arcTip(points, ctx, false),
  follow: true,
})

// ---- Gauge.
const GAUGE_ONE: Rings = { start: -Math.PI * 0.75, end: Math.PI * 0.75, inner: 0.8, padding: 0 }
const GAUGE_MANY: Rings = { ...GAUGE_ONE, inner: 0.42, padding: 0.3 }
const centreText = {
  angle: () => 0.5,
  radius: () => 0,
  text: 't',
  anchor: 'middle',
  baseline: 'middle',
} as const
const gauge = family<GaugeConfig<Row>>({
  build(c, ctx) {
    const arcs = arcsOf(c, c.min ?? 0)
    if (arcs.length !== 1)
      return asDefinition(
        ringsChart(arcs, ctx, GAUGE_MANY, [startLabels(arcs, ctx, GAUGE_MANY, 'start')]),
      )
    const a = arcs[0]!
    // The reading large in the centre, its name under it.
    const centre = decorative(
      polar({
        startAngle: GAUGE_ONE.start,
        endAngle: GAUGE_ONE.end,
        inset: 6,
        scales: {
          angle: { scale: scaleLinear().domain([0, 1]) },
          radius: { scale: scaleLinear().domain([0, 1]) },
        },
        marks: [
          radialText([{ t: ctx.formatValue(a.$v) }], {
            ...centreText,
            key: () => 'centre|value',
            fontSize: 30,
            fontWeight: 600,
            dy: -6,
          }),
          radialText([{ t: ctx.formatText(a.$name) }], {
            ...centreText,
            key: () => 'centre|name',
            fontSize: 13,
            dy: 22,
          }),
        ],
      } as never),
    )
    return asDefinition(ringsChart(arcs, ctx, GAUGE_ONE, [centre]))
  },
  tooltip: (points, _c, ctx) => arcTip(points, ctx, true),
  follow: true,
})

// ---- Rose.
interface Wedge {
  $key: string
  $name: unknown
  $i: number
  $v: number
  $r: number
}
const wedges = (c: RoseConfig<Row>): Wedge[] => {
  const rows = c.data ?? []
  const names = named(rows, c.name)
  return rows.flatMap((r, i) => {
    const v = value(r[c.value])
    if (!Number.isFinite(v) || v < 0) return []
    // Radius by the square root, so a wedge's area follows its value.
    return [{ $key: names[i]!.key, $name: names[i]!.raw, $i: i, $v: v, $r: Math.sqrt(v) }]
  })
}
// One hue, deeper for larger values.
const petal = (w: Wedge, largest: number) =>
  sequential(Math.round((100 * w.$v) / (largest || 1)), 101)
const rose = family<RoseConfig<Row>>({
  build(c, ctx) {
    const ws = wedges(c)
    const top = Math.max(0, ...ws.map((w) => w.$r)) || 1
    const largest = top * top
    return asDefinition(
      defineChart({
        marks: [
          polar({
            radiusRatio: 0.8,
            inset: 4,
            scales: {
              angle: {
                scale: scaleBand<string>()
                  .domain(ws.map((w) => w.$key))
                  .padding(0),
              },
              radius: { scale: scaleLinear().domain([0, top]) },
            },
            // Each wedge's name outside its middle.
            guides: [
              angleGrid({
                stroke: GRID,
                labelOffset: 10,
                labelClassName: GRID_LABELS,
                format: (v) => ctx.formatText(ws.find((w) => w.$key === v)?.$name ?? v),
              }),
            ],
            marks: [
              radialBarRadius(ws, {
                angle: '$key',
                radius: '$r',
                key: '$key',
                cornerRadius: 4,
                fill: (w: Wedge) => petal(w, largest),
              }),
            ],
          } as never),
        ],
        scales: { x: null, y: null },
      } as never),
    )
  },
  tooltip(points, c, ctx) {
    const w = points[0]?.datum as Wedge | undefined
    if (!w || !('$r' in w)) return null
    const largest = Math.max(0, ...wedges(c).map((x) => x.$v))
    return {
      title: ctx.formatText(w.$name),
      rows: [
        {
          label: ctx.t.value,
          value: w.$v,
          formatted: ctx.formatValue(w.$v),
          color: petal(w, largest),
        },
      ],
    }
  },
  follow: true,
  around: true,
})

export const radialFamilies: Record<string, Family<any>> = { radar, radialBar, rose, gauge }
