// Every chart type beyond bars, lines, areas and pies, by group. A group loads the first time a
// chart asks for one of its types, so an app that only draws bars never ships sankey or maps.
import { shallowReactive } from 'vue'
import type { Family } from './family'
import type { DistributionsConfig } from './distributions'
import type { FlowsConfig } from './flows'
import type { HierarchiesConfig } from './hierarchies'
import type { PointsConfig } from './points'
import type { RadialConfig } from './radial'
import type { RangesConfig } from './ranges'

export type FamilyConfig<T> =
  | PointsConfig<T>
  | DistributionsConfig<T>
  | RangesConfig<T>
  | RadialConfig<T>
  | HierarchiesConfig<T>
  | FlowsConfig<T>

type Group = Record<string, Family<any>>
const groups: Record<string, [types: string[], load: () => Promise<Group>]> = {
  points: [
    ['scatter', 'heatmap', 'hexbin'],
    () => import('./points').then((m) => m.pointsFamilies),
  ],
  distributions: [
    ['histogram', 'box', 'violin', 'ridgeline', 'density'],
    () => import('./distributions').then((m) => m.distributionsFamilies),
  ],
  ranges: [
    ['waterfall', 'candlestick', 'range', 'difference'],
    () => import('./ranges').then((m) => m.rangesFamilies),
  ],
  radial: [
    ['radar', 'radialBar', 'rose', 'gauge'],
    () => import('./radial').then((m) => m.radialFamilies),
  ],
  hierarchies: [
    ['treemap', 'sunburst', 'waffle', 'funnel'],
    () => import('./hierarchies').then((m) => m.hierarchiesFamilies),
  ],
  flows: [['sankey', 'network', 'map'], () => import('./flows').then((m) => m.flowsFamilies)],
}
const groupOf = new Map(
  Object.entries(groups).flatMap(([g, [types]]) => types.map((t) => [t, g] as const)),
)
const loading = new Map<string, Promise<void>>()

/** A type one of the groups draws. */
export const isFamily = (type: unknown): type is string =>
  typeof type === 'string' && groupOf.has(type)

/** The families loaded so far; a chart redraws when its own arrives. */
export const FAMILIES = shallowReactive<Group>({})

/** Loads the group that draws `type`, once. */
export function loadFamily(type: string): Promise<void> {
  const g = groupOf.get(type)
  if (!g) return Promise.resolve()
  let p = loading.get(g)
  if (!p) {
    p = groups[g]![1]().then((f) => void Object.assign(FAMILIES, f))
    loading.set(g, p)
  }
  return p
}
