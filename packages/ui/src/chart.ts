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
export type {
  ScatterConfig,
  HeatmapConfig,
  HexbinConfig,
  PointsConfig,
} from './components/Chart/types/points'
export type {
  HistogramConfig,
  BoxConfig,
  ViolinConfig,
  RidgelineConfig,
  DensityConfig,
  DistributionsConfig,
} from './components/Chart/types/distributions'
export type {
  WaterfallConfig,
  CandlestickConfig,
  RangeConfig,
  DifferenceConfig,
  RangesConfig,
} from './components/Chart/types/ranges'
export type {
  RadarConfig,
  RadialBarConfig,
  RoseConfig,
  GaugeConfig,
  RadialConfig,
} from './components/Chart/types/radial'
export type {
  TreemapConfig,
  SunburstConfig,
  WaffleConfig,
  FunnelConfig,
  HierarchiesConfig,
} from './components/Chart/types/hierarchies'
export type {
  SankeyConfig,
  NetworkNode,
  NetworkConfig,
  MapFeature,
  MapShapes,
  MapProjection,
  MapConfig,
  FlowsConfig,
} from './components/Chart/types/flows'
