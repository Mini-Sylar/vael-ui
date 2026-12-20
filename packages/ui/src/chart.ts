import type Chart from './components/Chart/Chart.vue'
import type { ComponentExposed } from './componentExposed'
// vael-ui/chart: Chart is built on TanStack Charts, an optional peer, so it stays out of the
// main entry and an app without it never resolves it.
export { default as Chart } from './components/Chart/Chart.vue'
export type {
  ChartConfig,
  ChartMotion,
  ChartPart,
  ChartSelectEvent,
  ChartSeries,
  ChartTooltipProps,
} from './components/Chart/Chart.vue'
export type * from './components/Chart/types/points'
export type * from './components/Chart/types/distributions'
export type * from './components/Chart/types/ranges'
export type * from './components/Chart/types/radial'
export type * from './components/Chart/types/hierarchies'
export type * from './components/Chart/types/flows'
export type ChartExposed = ComponentExposed<typeof Chart>
