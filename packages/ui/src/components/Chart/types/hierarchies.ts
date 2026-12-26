// Hierarchies: parts of a whole, nested or in steps. Treemap, sunburst, waffle and funnel.
import type { ChartPoint } from '@tanstack/charts'
import { defineChart } from '@tanstack/charts'
import { barX } from '@tanstack/charts/bar'
import { sunburst } from '@tanstack/charts/hierarchy/sunburst'
import { treemap } from '@tanstack/charts/hierarchy/treemap'
import { decorative } from '@tanstack/charts/mark/decorative'
import { polar } from '@tanstack/charts/polar'
import { scaleBand } from '@tanstack/charts/scales/band'
import { scaleLinear } from '@tanstack/charts/scales/linear'
import { text } from '@tanstack/charts/text'
import { waffleY } from '@tanstack/charts/waffle'
import { family } from './family'
import type { ChartBase, Family, FamilyContext, Key } from './family'

/** A treemap: nested tiles sized by value, grouped by the outer key. */
export interface TreemapConfig<T> extends ChartBase<T> {
  type: 'treemap'
  /** The keys that group the rows, from the outer group to the leaf, such as `['region', 'country']`. */
  path: Key<T> | readonly Key<T>[]
  /** The key that sizes each tile. Rows on the same path add up. */
  value: Key<T>
}

/** A sunburst: rings of a hierarchy, the outer group in the middle and the leaves outside. */
export interface SunburstConfig<T> extends ChartBase<T> {
  type: 'sunburst'
  /** The keys that group the rows, from the inner ring to the outer one, such as `['region', 'country']`. */
  path: Key<T> | readonly Key<T>[]
  /** The key that sizes each sector. Rows on the same path add up. */
  value: Key<T>
}

/** A waffle: a 10 by 10 grid of squares, shared out between the rows. */
export interface WaffleConfig<T> extends ChartBase<T> {
  type: 'waffle'
  /** The key that names each part. */
  name: Key<T>
  /** The key that sizes each part. */
  value: Key<T>
  /** How much one square stands for. @default the total divided by 100, so each square is 1% */
  per?: number
}

/** A funnel: one centred bar per stage, narrowing as values drop. */
export interface FunnelConfig<T> extends ChartBase<T> {
  type: 'funnel'
  /** The key that names each stage, in the order the rows come. */
  name: Key<T>
  /** The key that counts each stage. */
  value: Key<T>
}

export type HierarchiesConfig<T> =
  | TreemapConfig<T>
  | SunburstConfig<T>
  | WaffleConfig<T>
  | FunnelConfig<T>

// ---- Shared: a hierarchy from flat rows.
type Row = Record<string, unknown>
const amount = (v: unknown) => {
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? n : 0
}
const keysOf = (p: string | readonly string[]) => (typeof p === 'string' ? [p] : [...p])

interface HNode {
  /** Its names from the root, as TanStack's canonical id ends: `Europe/France`. */
  id: string
  names: string[]
  value: number
  /** The parent's total, for each node's share. */
  parent: number
  /** The outer group it belongs to, in the order the rows name them. */
  group: number
  /** Its place among its siblings, largest first. */
  rank: number
  siblings: number
  children: HNode[]
  /** The rows whose path ends here, by their place in `data`. */
  rows: number[]
}
interface Tree {
  root: HNode
  groups: HNode[]
  byId: Map<string, HNode>
  /** What each node holds itself, for TanStack: `$path` is `r/Europe/France`. */
  leaves: { $path: string; $value: number; $group: boolean }[]
}

// One tree per data array, rebuilt when a drawn cell changes (rows edited or pushed in place).
const trees = new WeakMap<object, Map<string, { cells: unknown[]; tree: Tree }>>()

/** The cells a tree is built from, row by row: each path key, then the value. */
const cellsOf = (data: readonly Row[], keys: readonly string[], value: string) =>
  data.flatMap((r) => [...keys.map((k) => r[k]), r[value]])
const same = (a: readonly unknown[], b: readonly unknown[]) =>
  a.length === b.length && a.every((v, i) => Object.is(v, b[i]))

// A name as one segment of an id, whatever it holds.
const segment = (name: string) => name.replace(/[%/\\]/g, encodeURIComponent) || '%'

/** A row's names; missing ones at its end leave it on the level above. */
function pathOf(r: Row, keys: readonly string[]) {
  let end = keys.length
  while (end > 1 && r[keys[end - 1]!] == null) end--
  return keys.slice(0, end).map((k) => String(r[k] ?? ''))
}

/** Rows grouped by each path key in turn; a node adds up the rows on its path and below it. */
function hierarchy(data: readonly Row[], path: string | readonly string[], value: string): Tree {
  const keys = keysOf(path)
  const memo = `${keys.join('\u0000')}\u0001${value}`
  const cells = cellsOf(data, keys, value)
  const cached = trees.get(data)?.get(memo)
  if (cached && same(cached.cells, cells)) return cached.tree
  type Raw = { name: string; value: number; own: number; rows: number[]; kids: Map<string, Raw> }
  const raw = (name: string): Raw => ({ name, value: 0, own: 0, rows: [], kids: new Map() })
  const top = raw('')
  for (const [i, r] of data.entries()) {
    const v = amount(r[value])
    let at = top
    at.value += v
    for (const name of pathOf(r, keys)) {
      let next = at.kids.get(name)
      if (!next) at.kids.set(name, (next = raw(name)))
      next.value += v
      at = next
    }
    at.own += v
    at.rows.push(i)
  }
  const byId = new Map<string, HNode>()
  // The root has a row of its own, or TanStack drops it when it holds one group or none.
  const leaves: Tree['leaves'] = [{ $path: 'r', $value: 0, $group: false }]
  const walk = (raw: Raw, names: string[], id: string, parent: number, group: number): HNode => {
    const node: HNode = {
      id,
      names,
      value: raw.value,
      parent,
      group,
      rank: 0,
      siblings: 1,
      children: [],
      rows: raw.rows,
    }
    // First-seen order sets a group's colour; rank follows value.
    const kids = [...raw.kids.values()]
    const order = kids
      .map((k, i) => [k.value, i] as const)
      .sort((a, b) => b[0] - a[0] || a[1] - b[1])
      .map(([, i]) => i)
    node.children = kids.map((k, i) => {
      const cid = id ? `${id}/${segment(k.name)}` : segment(k.name)
      const child = walk(k, [...names, k.name], cid, raw.value, id ? group : i)
      child.rank = order.indexOf(i)
      child.siblings = kids.length
      return child
    })
    if (id) byId.set(id, node)
    if (id && raw.own > 0)
      leaves.push({ $path: `r/${id}`, $value: raw.own, $group: kids.length > 0 })
    return node
  }
  const root = walk(top, [], '', top.value, 0)
  const tree = { root, groups: root.children, byId, leaves }
  if (!trees.has(data)) trees.set(data, new Map())
  trees.get(data)!.set(memo, { cells, tree })
  return tree
}

// The tile for what a group holds itself, beside its children's.
const REST = '/%rest'
/** A TanStack node's id (`/r/Europe/France`) as ours (`Europe/France`). */
const ownId = (id: string) => id.replace(REST, '').split('/').filter(Boolean).slice(1).join('/')
const nodeAt = (p: ChartPoint | undefined, c: TreemapConfig<Row> | SunburstConfig<Row>) => {
  const id = (p?.datum as { id?: string } | undefined)?.id
  return id == null ? undefined : hierarchy(c.data, c.path, c.value).byId.get(ownId(id))
}
/** The row a node stands for; none when several end there. */
const nodeRow = (p: ChartPoint, c: TreemapConfig<Row> | SunburstConfig<Row>) => {
  const rows = nodeAt(p, c)?.rows
  return rows?.length === 1 ? rows[0] : undefined
}

/** An outer group in its colour; inside it, smaller siblings in lighter steps toward the surface. */
function tone(n: HNode, ctx: FamilyContext): string {
  const base = ctx.color(undefined, n.group)
  const depth = n.id.split('/').length
  const strength = depth === 1 ? 100 : Math.round(90 - (n.rank / Math.max(1, n.siblings - 1)) * 42)
  return `color-mix(in oklab, ${base} ${strength}%, var(--ui-surface))`
}

const share = (part: number, whole: number) =>
  whole > 0
    ? `${new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format((part / whole) * 100)}%`
    : '–'

const row = (label: string, value: number, formatted: string, color: string) => ({
  label,
  value,
  formatted,
  color,
})

/** The groups for the legend, in the order the rows name them. */
const groupLegend = (c: TreemapConfig<Row> | SunburstConfig<Row>, ctx: FamilyContext) =>
  hierarchy(c.data, c.path, c.value).groups.map((g) => ({
    key: g.id,
    label: ctx.formatText(g.names[0]),
    color: ctx.color(undefined, g.group),
  }))

/** Path, value and share of the parent, for a treemap tile or a sunburst sector. */
function nodeTooltip(
  points: readonly ChartPoint[],
  c: TreemapConfig<Row> | SunburstConfig<Row>,
  ctx: FamilyContext,
) {
  const n = nodeAt(points[0], c)
  if (!n) return null
  const color = ctx.color(undefined, n.group)
  return {
    title: n.names.map((s) => ctx.formatText(s)).join(' / '),
    rows: [
      row(ctx.t.value, n.value, ctx.formatValue(n.value), color),
      row(ctx.t.shareOfParent, n.value / (n.parent || 1), share(n.value, n.parent), color),
    ],
  }
}

const hierarchyDrawn = (c: TreemapConfig<Row> | SunburstConfig<Row>) => [
  keysOf(c.path).join('|'),
  c.value,
  ...cellsOf(c.data, keysOf(c.path), c.value),
]

// ---- Treemap.
const treemapFamily = family<TreemapConfig<Row>>({
  build(c, ctx) {
    const tree = hierarchy(c.data, c.path, c.value)
    const node = (id: string) => tree.byId.get(ownId(id))
    return defineChart({
      marks: [
        treemap(tree.leaves, {
          path: (d) => (d.$group ? d.$path + REST : d.$path),
          value: '$value',
          sort: (a, b) => b.value - a.value,
          paddingInner: 2,
          paddingOuter: 2,
          inset: 0,
          fill: (d) => {
            const n = node(d.id)
            return n ? tone(n, ctx) : ctx.color(undefined, 0)
          },
          label: (d) => {
            const n = node(d.id)
            return n ? ctx.formatText(n.names.at(-1)) : null
          },
          labelFontSize: 12,
          labelPadding: 6,
        }),
      ],
      scales: { x: null, y: null },
      guides: false,
      margin: 0,
    } as never) as never
  },
  legend: (c, ctx) => groupLegend(c, ctx),
  tooltip: nodeTooltip,
  rowAt: nodeRow,
  drawn: hierarchyDrawn,
  focus: 'nearest',
  rects: 'tiles',
  follow: true,
})

// ---- Sunburst.
const sunburstFamily = family<SunburstConfig<Row>>({
  build(c, ctx) {
    const tree = hierarchy(c.data, c.path, c.value)
    return defineChart({
      marks: [
        polar({
          inset: 4,
          marks: [
            sunburst(tree.leaves, {
              path: '$path',
              value: '$value',
              rootId: '/r',
              sort: (a, b) => b.value - a.value,
              innerRadius: ({ radius }) => radius * 0.3,
              ringPadding: 2,
              fill: (d) => {
                const n = tree.byId.get(ownId(d.id))
                return n ? tone(n, ctx) : ctx.color(undefined, 0)
              },
            }),
          ],
          scales: { angle: null, radius: null },
        }),
      ],
      scales: { x: null, y: null },
    } as never) as never
  },
  legend: (c, ctx) => groupLegend(c, ctx),
  tooltip: nodeTooltip,
  rowAt: nodeRow,
  // A focused ring keeps everything inside it lit, and the groups it sits in.
  related(p, c) {
    const n = nodeAt(p, c)
    if (!n) return () => false
    return (o) => {
      const id = nodeAt(o, c)?.id
      return !!id && (id.startsWith(`${n.id}/`) || n.id.startsWith(`${id}/`))
    }
  },
  drawn: hierarchyDrawn,
  focus: 'nearest',
  follow: true,
})

// ---- Waffle.
interface Part {
  $key: string
  $name: unknown
  $value: number
  $i: number
}
const partsOf = (c: { data: readonly Row[]; name: string; value: string }): Part[] =>
  c.data.map((r, i) => ({ $key: `${i}`, $name: r[c.name], $value: amount(r[c.value]), $i: i }))

const waffleFamily = family<WaffleConfig<Row>>({
  build(c, ctx) {
    const parts = partsOf(c)
    const total = parts.reduce((s, p) => s + p.$value, 0)
    const per = c.per && c.per > 0 ? c.per : total / 100 || 1
    return defineChart({
      marks: [
        waffleY(parts, {
          y: '$value',
          key: '$key',
          color: '$key',
          unit: per,
          round: true,
          columns: 10,
          gap: 3,
        }),
      ],
      scales: { x: null, y: null },
      color: {
        domain: parts.map((p) => p.$key),
        range: parts.map((p) => ctx.color(undefined, p.$i)),
      },
    } as never) as never
  },
  legend: (c, ctx) =>
    partsOf(c).map((p) => ({
      key: p.$key,
      label: ctx.formatText(p.$name),
      color: ctx.color(undefined, p.$i),
    })),
  tooltip(points, c, ctx) {
    const p = points[0]?.datum as Part | undefined
    if (!p) return null
    const total = partsOf(c).reduce((s, q) => s + q.$value, 0)
    const color = ctx.color(undefined, p.$i)
    return {
      title: ctx.formatText(p.$name),
      rows: [
        row(ctx.t.value, p.$value, ctx.formatValue(p.$value), color),
        row(ctx.t.share, p.$value / (total || 1), share(p.$value, total), color),
      ],
    }
  },
  focus: 'nearest',
  rects: 'tiles',
  follow: true,
})

// ---- Funnel.
interface Stage {
  $i: number
  $key: string
  $name: string
  $value: number
  $prev: number
  $first: number
}
const stagesOf = (c: FunnelConfig<Row>, ctx: FamilyContext): Stage[] => {
  const values = c.data.map((r) => amount(r[c.value]))
  return c.data.map((r, i) => ({
    $i: i,
    $key: `${i}`,
    $name: ctx.formatText(r[c.name]),
    $value: values[i]!,
    $prev: values[i - 1] ?? values[i]!,
    $first: values[0]!,
  }))
}

const funnelFamily = family<FunnelConfig<Row>>({
  build(c, ctx) {
    const stages = stagesOf(c, ctx)
    const max = Math.max(1, ...stages.map((s) => s.$value))
    const half = max / 2
    // Stage names as the y axis; each stage's figures in a column right of the widest bar.
    return defineChart({
      marks: [
        barX(stages, {
          y: '$name',
          x1: (s) => -s.$value / 2,
          x2: (s) => s.$value / 2,
          key: '$key',
          fill: ctx.color(undefined, 0),
        }),
        decorative(
          text(stages, {
            y: '$name',
            x: () => half * 1.06,
            key: (s) => `${s.$key}:figure`,
            text: (s) =>
              s === stages[0]
                ? ctx.formatValue(s.$value)
                : `${ctx.formatValue(s.$value)}  ·  ${share(s.$value, s.$prev)}`,
            anchor: 'start',
          }),
        ),
      ],
      scales: {
        x: { scale: scaleLinear().domain([-half, half * 1.6]), axis: false, grid: false },
        y: {
          scale: () => scaleBand<string>().padding(0.18),
          axis: { tickLabels: { thin: true } },
          grid: false,
        },
      },
    } as never) as never
  },
  tooltip(points, c, ctx) {
    const key = (points[0]?.datum as { $key?: string } | undefined)?.$key
    const s = stagesOf(c, ctx).find((q) => q.$key === key)
    if (!s) return null
    const color = ctx.color(undefined, 0)
    return {
      title: s.$name,
      rows: [
        row(ctx.t.value, s.$value, ctx.formatValue(s.$value), color),
        row(ctx.t.ofPrevious, s.$value / (s.$prev || 1), share(s.$value, s.$prev), color),
        row(ctx.t.ofFirst, s.$value / (s.$first || 1), share(s.$value, s.$first), color),
      ],
    }
  },
  focus: 'nearest-y',
  rects: 'tiles',
})

export const hierarchiesFamilies: Record<string, Family<any>> = {
  treemap: treemapFamily,
  sunburst: sunburstFamily,
  waffle: waffleFamily,
  funnel: funnelFamily,
}
