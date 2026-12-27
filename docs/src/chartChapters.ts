// The Charts guide, chapter by chapter: each section is a heading, a sentence or two, a snippet or
// a live demo from chart-demos. The words live in the locales under chartDocs.chapters.<id>.
import pointsSections from './chart-demos/points/sections'
import distributionsSections from './chart-demos/distributions/sections'
import rangesSections from './chart-demos/ranges/sections'
import radialSections from './chart-demos/radial/sections'
import hierarchiesSections from './chart-demos/hierarchies/sections'
import flowsSections from './chart-demos/flows/sections'

export interface ChartChapter {
  id: string
  routeName: string
  path: string
  /** `code`: a snippet shown under the section's words, before its demo. */
  sections: { id: string; demo?: string; code?: string }[]
}

/** The first chart, as the overview's setup shows it. */
export const FIRST_CHART = `<template>
  <Chart
    :chart="{ type: 'bar', data: week, x: 'day', y: 'nights' }"
    aria-label="Nights booked by weekday"
  />
</template>

<script setup lang="ts">
import { Chart } from 'vael-ui/chart'

const week = [
  { day: 'Mon', nights: 14 },
  { day: 'Tue', nights: 11 },
  { day: 'Wed', nights: 16 },
]
</script>`

const chapter = (id: string, sections: ChartChapter['sections']): ChartChapter => ({
  id,
  routeName: `charts-${id}`,
  path: `/charts/${id}/`,
  sections,
})

export const CHART_CHAPTERS: ChartChapter[] = [
  chapter('types', [
    { id: 'columns', demo: 'types/01-Columns' },
    { id: 'grouped', demo: 'types/02-Grouped' },
    { id: 'stacked', demo: 'types/03-Stacked' },
    { id: 'across', demo: 'types/04-Across' },
    { id: 'lines', demo: 'types/05-Lines' },
    { id: 'area', demo: 'types/06-Area' },
    { id: 'stackedArea', demo: 'types/07-StackedArea' },
    { id: 'donut', demo: 'types/08-Donut' },
  ]),
  // The other chart types, a chapter per group (chart-demos/<group>/).
  chapter('points', pointsSections),
  chapter('distributions', distributionsSections),
  chapter('ranges', rangesSections),
  chapter('radial', radialSections),
  chapter('hierarchies', hierarchiesSections),
  chapter('flows', flowsSections),
  chapter('data', [
    {
      id: 'shape',
      code: `const months = [
  { month: 'Jan', suites: 4200, doubles: 3100 },
  { month: 'Feb', suites: 3800, doubles: 2900 },
]

<Chart :chart="{ type: 'bar', data: months, x: 'month', y: ['suites', 'doubles'] }" />`,
    },
    {
      id: 'series',
      code: `<Chart
  :chart="{
    type: 'bar',
    data: week,
    x: 'day',
    y: [
      { key: 'checkIns', label: 'Check-ins', color: 'success' },
      { key: 'cancelled', label: 'Cancelled', color: 'danger' },
    ],
  }"
/>`,
      demo: 'data/01-Colors',
    },
    { id: 'byValue', demo: 'data/03-ByValue' },
    { id: 'format', demo: 'data/02-Format' },
    { id: 'reference', demo: 'data/04-Reference' },
    {
      id: 'chrome',
      code: `<Chart :chart="{ type: 'bar', data: week, x: 'day', y: ['suites', 'doubles'], legend: false, grid: false }" />`,
    },
  ]),
  chapter('tooltip', [
    { id: 'default' },
    { id: 'slot', demo: 'tooltip/01-Custom' },
    { id: 'keyboard' },
    {
      id: 'words',
      code: `<ConfigProvider :messages="{ chart: { median: 'Médiane', total: 'Total' } }">
  <App />
</ConfigProvider>`,
    },
    {
      id: 'label',
      code: `<Chart
  :chart="{ type: 'bar', data: week, x: 'day', y: 'nights' }"
  aria-label="Nights booked by weekday"
/>`,
    },
  ]),
  chapter('interaction', [
    { id: 'select', demo: 'interaction/01-Select' },
    { id: 'active', demo: 'interaction/02-Active' },
  ]),
  chapter('style', [
    { id: 'palette', demo: 'style/01-Brand' },
    { id: 'dither', demo: 'style/02-Dither' },
    { id: 'ownFill', demo: 'style/03-OwnFill' },
    {
      id: 'series',
      code: `<Chart :chart="{ type: 'bar', data: week, x: 'day', y: 'nights' }" class="occupancy" />

<style>
.occupancy {
  --ui-chart-1: light-dark(#0f9f6e, #34d399);
  --ui-chart-bar-radius: 2px;
}
</style>`,
    },
    {
      id: 'parts',
      code: `<Chart
  :chart="{ type: 'bar', data: week, x: 'day', y: 'nights' }"
  :ui="{ bar: 'opacity-90', tooltip: 'font-mono', legend: 'justify-end' }"
/>`,
    },
    {
      id: 'oneMark',
      code: `<Chart
  :chart="{ type: 'bar', data: week, x: 'day', y: 'nights' }"
  :ui="{ bar: 'data-[x=Fri]:fill-amber-500' }"
/>

<style>
/* The same without Tailwind */
.ui-chart-bar[data-x='Fri'] {
  fill: var(--ui-warning);
}
</style>`,
    },
    {
      id: 'theme',
      code: `<ConfigProvider :theme="{ chart: { ui: { grid: { style: { strokeDasharray: '3 3' } } } } }">
  <App />
</ConfigProvider>`,
    },
  ]),
  chapter('motion', [
    { id: 'entrance', demo: 'motion/01-Entrance' },
    { id: 'update', demo: 'motion/02-NewData' },
    { id: 'parts', demo: 'motion/03-Parts' },
    {
      id: 'oneMark',
      code: `<Chart
  v-animate.rise
  :chart="{ type: 'bar', data: week, x: 'day', y: 'nights' }"
  class="week"
/>

<style>
/* The focused bar lifts while the others stay */
.week .ui-chart-bar {
  transition: filter 150ms ease;
}
.week .ui-chart-bar[data-active] {
  filter: brightness(1.12);
}
</style>`,
    },
    {
      id: 'still',
      code: `<Chart :chart="{ type: 'bar', data: week, x: 'day', y: 'nights' }" :motion="false" />`,
    },
  ]),
  chapter('extreme', [
    { id: 'live', demo: 'extreme/01-LiveFeed' },
    { id: 'race', demo: 'extreme/02-Race' },
    { id: 'year', demo: 'extreme/03-Year' },
    { id: 'worst', demo: 'extreme/04-WorstCase' },
  ]),
  chapter('definition', [
    { id: 'dots', demo: 'definition/01-Dots' },
    { id: 'scales', demo: 'definition/02-Scales' },
    {
      id: 'domain',
      code: `scales: {
  x: { scale: scaleUtc, axis: false }, // the scale stays, the axis goes
  y: { scale: scaleLinear().domain([0, 100]), grid: true }, // a fixed range
}`,
    },
  ]),
  chapter('api', [
    { id: 'props' },
    {
      id: 'config',
      code: `type ChartConfig<Row> =
  | { type: 'bar'; data: Row[]; x: key; y: key | Series | (key | Series)[]; stacked?: boolean; horizontal?: boolean }
  | { type: 'line'; data: Row[]; x: key; y: key | Series | (key | Series)[] }
  | { type: 'area'; data: Row[]; x: key; y: key | Series | (key | Series)[]; stacked?: boolean }
  | { type: 'pie' | 'donut'; data: Row[]; name: key; value: key }

// The other 23 types (scatter … map) each have their own fields, on their chapter, and an
// exported type: import type { SankeyConfig, BoxConfig } from 'vael-ui/chart'

// Every type also takes:
//   format?: (value: number) => string   legend?: boolean   fill?: 'solid' | 'dither'
//   axes?: boolean | 'x' | 'y' // false draws no axis labels, for a sparkline
// Bars, lines and areas also take: xFormat?: (x) => string   grid?: boolean
//   referenceLines?: { y? | x?, label?, color? }[]
// Series: { key, label?, color?: string | ((value, row) => string), ui?: { bar?, line?, area?, dot? } }`,
    },
    {
      id: 'slot',
      code: `<template #tooltip="{ title, rows, points }">
  <!-- rows: { label, value, formatted, color }[], one per series -->
</template>`,
    },
    {
      id: 'events',
      code: `<Chart
  v-model:active="hovered"
  :chart="chart"
  @select="(e: ChartSelectEvent<Row>) => open(e.row)"
/>
// e: { title, rows, points, row }; row is undefined for a mark that sums several rows
// active: the row whose marks are focused; set it to light them from outside`,
    },
    {
      id: 'motionOptions',
      code: `type ChartMotion =
  | boolean
  | {
      when?: 'mount' | 'visible' // default 'visible'
      appear?: boolean // default true
      replay?: unknown // change it to play the entrance again
      initial?: { bar?, line?, area?, dot?, label?, tick?, grid? } // how a part appears
      stagger?: number | 'center' | false // seconds between bars (lines, slices: a multiple), default 0.028
      spring?: 'snappy' | 'smooth' | 'bouncy' | 'gentle' | SpringConfig
    }`,
    },
    { id: 'parts' },
    { id: 'vars' },
  ]),
]
