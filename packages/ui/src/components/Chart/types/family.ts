import type { UiPartValue } from '../../../classes'
// What a chart type outside bars, lines, areas and pies provides: Chart draws, moves and themes
// the marks; a family turns its `chart` object into a TanStack definition and its tooltip.
import type { ChartDefinition, ChartPoint } from '@tanstack/charts'
import type { UiMessages } from '../../../messages'

export type Key<T> = keyof T & string

/** A series: a key of each row, with the name and colour it shows under. */
export interface ChartSeries<T> {
  key: Key<T>
  /** Its name in the legend and tooltip. @default the key */
  label?: string
  /**
   * `primary`, `success`, `warning`, `danger`, `info` or any CSS colour; or a function of each value
   * and its row, such as `(v) => (v < 0 ? 'danger' : 'success')`. @default the next chart colour
   */
  color?: string | ((value: number, row: T) => string | undefined)
  /** Class and style for this series' own marks, by part: `{ line: { style: { strokeDasharray: '4 4' } } }`. */
  ui?: Partial<{ bar: UiPartValue; line: UiPartValue; area: UiPartValue; dot: UiPartValue }>
}

/** What every chart type shares. */
export interface ChartBase<T> {
  /** The rows to draw, as your API returns them. */
  data: readonly T[]
  /** Writes each value, on its axis and in the tooltip (`(v) => usd.format(v)`). */
  format?: (value: number) => string
  /** The names and colours above the plot. @default true with more than one series */
  legend?: boolean
  /**
   * The axes and their labels: `false` draws neither, for a sparkline or a small chart in a card;
   * `'x'` or `'y'` keeps that one. The plot keeps its scale either way. Pies and radars have none.
   * @default true
   */
  axes?: boolean | 'x' | 'y'
  /**
   * `'dither'` fills bars, areas and slices with an ordered dither, dense at the top: Chart's own,
   * a mask of dots in each mark's colour, so `color` and `--ui-chart-*` set it as they set a solid fill.
   * @default 'solid'
   */
  fill?: 'solid' | 'dither'
}

/** Chart's own helpers, handed to a family. */
export interface FamilyContext {
  /** A named colour (`primary`…) or CSS colour as paint; none: the `i`th chart colour. */
  color(c: string | undefined, i: number): string
  /** A value as the chart's `format` writes it, or a plain localised number. */
  formatValue(v: number): string
  /** Text, a number or a date as Chart writes a category. */
  formatText(v: unknown): string
  /** The words a chart draws (Median, Total…), translated through ConfigProvider's messages. */
  t: UiMessages['chart']
}

/**
 * Step `i` of `n` on the one-hue scale for amounts (heatmap, hexbin, density, map): the first
 * chart colour mixed toward the surface, light to strong, readable in light and dark.
 */
export const sequential = (i: number, n: number) =>
  `color-mix(in oklab, var(--ui-chart-1) ${Math.round(30 + (70 * i) / Math.max(1, n - 1))}%, var(--ui-surface))`

export interface FamilyTooltip {
  title: string
  rows: { label: string; value: number; formatted: string; color: string }[]
}
export interface FamilyLegendItem {
  key: string
  label: string
  color: string
}

export interface Family<C> {
  /** The TanStack definition for this `chart` object. */
  build(c: C, ctx: FamilyContext): ChartDefinition<any, any, any>
  /** The legend's items. @default none */
  legend?(c: C, ctx: FamilyContext): FamilyLegendItem[]
  /** What the tooltip shows for the focused points; `null` hides it. @default Chart's x and y rows */
  tooltip?(points: readonly ChartPoint[], c: C, ctx: FamilyContext): FamilyTooltip | null
  /** The values that decide whether new data redraws. @default every row's value at each key the object names */
  drawn?(c: C): unknown[]
  /** Which marks hover and the arrow keys pick. @default 'nearest' */
  focus?: 'nearest' | 'nearest-x' | 'nearest-y' | 'group-x' | 'group-y'
  /** Rects as `'bars'` (data end rounded, rise from the baseline) or `'tiles'` (every corner, grow from the centre). @default 'tiles' */
  rects?: 'bars' | 'tiles'
  /** The soft band behind the focused column or row. @default false */
  band?: boolean
  /** The tooltip rides with the pointer, as on a pie. @default false */
  follow?: boolean
  /** Fade the other marks while one is focused, as on a pie. A map keeps its scale readable with `false`. @default true when frameless or tiles */
  dim?: boolean
  /** Round: the arrow keys go clockwise from 12 o'clock, one angle at a time. @default false */
  around?: boolean
  /** Labels in drawn order, each left out where it would cover a dot or a label before it. @default false */
  thin?: boolean
  /** The points that stay lit with a focused one, such as a sankey node's links. @default none */
  related?(point: ChartPoint, c: C): (other: ChartPoint) => boolean
  /** Which row a point was drawn from, by its place in `data`. @default its datum's `$i` */
  rowAt?(point: ChartPoint, c: C): number | undefined
}

/** Typed by its config: `export const scatter = family<ScatterConfig<any>>({ … })`. */
export const family = <C>(f: Family<C>): Family<C> => f
