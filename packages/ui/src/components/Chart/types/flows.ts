// Flows chart types: sankey (what moves), network (what connects) and map (where values fall).
import { defineChart } from '@tanstack/charts'
import type { ChartDefinition, ChartPoint } from '@tanstack/charts'
import { dot } from '@tanstack/charts/dot'
import { geoShape } from '@tanstack/charts/geo'
import { decorative } from '@tanstack/charts/mark/decorative'
import { forceLayout } from '@tanstack/charts/network/force'
import { sankeyDiagram } from '@tanstack/charts/network/sankey'
import { rect } from '@tanstack/charts/rect'
import { scaleLinear } from '@tanstack/charts/scales/linear'
import { text } from '@tanstack/charts/text'
import { family, sequential } from './family'
import type {
  ChartBase,
  Family,
  FamilyContext,
  FamilyLegendItem,
  FamilyTooltip,
  Key,
} from './family'

// ---- Config.

/**
 * Flows between stages: a band from each source to each target, as wide as its value. A row that
 * would close a loop (a → b → a) is left out, since a sankey runs one way.
 */
export interface SankeyConfig<T> extends ChartBase<T> {
  type: 'sankey'
  /** The key naming where each flow starts. */
  source: Key<T>
  /** The key naming where each flow ends. */
  target: Key<T>
  /** The key holding how much flows; rows with the same source and target add up. */
  value: Key<T>
}

/** One node of a network, to give it a label or a group. */
export interface NetworkNode {
  /** The name rows use for it in `source` and `target`. */
  id: string
  /** The name it shows. @default the id */
  label?: string
  /** The group that colours it and names it in the legend. */
  group?: string
}

/** Who connects to whom: a dot per node, a line per connection, laid out by a force simulation. */
export interface NetworkConfig<T> extends ChartBase<T> {
  type: 'network'
  /** The key naming one end of each connection. */
  source: Key<T>
  /** The key naming the other end. */
  target: Key<T>
  /** The key that sets each connection's width. @default every line the same width */
  value?: Key<T>
  /** Labels and groups for the nodes. Nodes only named in rows still show, without a group. */
  nodes?: readonly NetworkNode[]
}

/** A GeoJSON feature, as an atlas or your API returns it. */
export interface MapFeature {
  type: 'Feature'
  id?: string | number
  properties?: Record<string, any> | null
  geometry: { type: string; coordinates?: any; geometries?: any } | null
}

/** A GeoJSON feature collection: the shapes a map draws. */
export interface MapShapes {
  type: 'FeatureCollection'
  features: readonly MapFeature[]
}

/** A d3-geo projection, such as `geoEqualEarth()` or `geoAlbersUsa()`. */
export interface MapProjection {
  stream(output: any): any
}

/** A choropleth: each shape filled by its row's value, light to strong. */
export interface MapConfig<T> extends ChartBase<T> {
  type: 'map'
  /** The shapes to draw, as a GeoJSON feature collection. */
  shapes: MapShapes
  /** The key holding the id that matches each row to its shape. */
  id: Key<T>
  /** The feature property that holds that id. @default the feature's own `id` */
  match?: string
  /** The key holding the value that fills each shape. */
  value: Key<T>
  /** A d3-geo projection, fitted to the chart. @default a flat longitude and latitude grid */
  projection?: MapProjection
}

export type FlowsConfig<T> = SankeyConfig<T> | NetworkConfig<T> | MapConfig<T>

// ---- Shared helpers.

type Pt = readonly [number, number]
type Def = ChartDefinition<any, any, any>

/** A polygon feature with its own fields, for shapes drawn through `geoShape` in plot pixels. */
const polygon = <P>(ring: Pt[], properties: P) => ({
  type: 'Feature' as const,
  properties,
  geometry: { type: 'Polygon' as const, coordinates: [[...ring, ring[0]!]] },
})

/** A projection that leaves points where they are: the shapes are already in plot pixels. */
const asIs = () => ({ stream: (s: unknown) => s })

// A shape without a row: a neutral grey, apart from the ramp's blue.
const NO_DATA = 'color-mix(in oklab, var(--ui-text) 9%, var(--ui-surface))'

const str = (v: unknown) => (v == null ? '' : String(v))

/** A text mark whose labels get a surface halo, so they read over bands and lines. */
function halo<M extends { initialize(c: any): any }>(m: M): M {
  const ring = (n: any): any =>
    n.kind === 'group'
      ? { ...n, children: n.children.map(ring) }
      : n.kind === 'label'
        ? { ...n, style: { ...n.style, stroke: 'var(--ui-surface)' } }
        : n
  return {
    ...m,
    initialize(c: any) {
      const i = m.initialize(c)
      return {
        ...i,
        render: (rc: any) => {
          const out = i.render(rc)
          return { ...out, nodes: out.nodes.map(ring) }
        },
      }
    },
  }
}

// ---- Sankey.

interface SankeyLinkRow {
  source: string
  target: string
  value: number
  /** Its row's place in `data`; none once it sums several. */
  at: number | undefined
}
interface SankeyBand {
  kind: 'band'
  source: string
  target: string
  value: number
  color: string
}

/** Rows as links: one per source and target, values added; self-links, empty flows and back-edges left out. */
function sankeyLinks(c: SankeyConfig<any>): SankeyLinkRow[] {
  const by = new Map<string, SankeyLinkRow>()
  for (const [at, r] of c.data.entries()) {
    const source = str(r[c.source])
    const target = str(r[c.target])
    const value = Number(r[c.value])
    if (!source || !target || source === target || !(value > 0)) continue
    const k = `${source}\u0000${target}`
    const l = by.get(k)
    if (l) {
      l.value += value
      l.at = undefined
    } else by.set(k, { source, target, value, at })
  }
  // In row order, a link whose target already reaches its source would close a cycle: dropped.
  const next = new Map<string, string[]>()
  const reaches = (from: string, to: string) => {
    const seen = new Set<string>()
    const stack = [from]
    while (stack.length) {
      const id = stack.pop()!
      if (id === to) return true
      if (seen.has(id)) continue
      seen.add(id)
      stack.push(...(next.get(id) ?? []))
    }
    return false
  }
  return [...by.values()].filter((l) => {
    if (reaches(l.target, l.source)) return false
    next.set(l.source, [...(next.get(l.source) ?? []), l.target])
    return true
  })
}

// An end node colours no band, so it stays neutral and the colours go to the flows.
const END = 'var(--ui-text-muted)'

/** Nodes in the order they first appear; each node a flow leaves takes the next colour. */
function sankeyNodes(links: readonly SankeyLinkRow[], ctx: FamilyContext) {
  const ids = [...new Set(links.flatMap((l) => [l.source, l.target]))]
  const from = [...new Set(links.map((l) => l.source))]
  return ids.map((id) => {
    const i = from.indexOf(id)
    return { id, color: i < 0 ? END : ctx.color(undefined, i) }
  })
}

/** A band from (x0, y0) to (x1, y1), `w` tall, along the usual sankey curve. */
function bandRing(x0: number, y0: number, x1: number, y1: number, w: number): Pt[] {
  const top: Pt[] = []
  const bottom: Pt[] = []
  const xm = (x0 + x1) / 2
  const steps = 24
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const u = 1 - t
    // A cubic with both handles at the middle x: flat at each end, an S between.
    const x = u * u * u * x0 + 3 * u * t * xm + t * t * t * x1
    const y = y0 * (u * u * u + 3 * u * u * t) + y1 * (3 * u * t * t + t * t * t)
    top.push([x, y - w / 2])
    bottom.unshift([x, y + w / 2])
  }
  return [...top, ...bottom]
}

// Roughly how wide a label is, for the room beside the outer columns.
const labelWidth = (s: string) => s.length * 6.6 + 10

/** What a point joins: a link's two nodes, or the node itself. */
const endsOf = (p: ChartPoint): string[] => {
  const d = p.datum as { properties?: SankeyBand; key?: unknown }
  return d.properties?.kind === 'band'
    ? [d.properties.source, d.properties.target]
    : [String(d.key)]
}

const sankey = family<SankeyConfig<any>>({
  build(c, ctx) {
    const links = sankeyLinks(c)
    const nodes = sankeyNodes(links, ctx)
    const color = new Map(nodes.map((n) => [n.id, n.color]))
    const targets = new Set(links.map((l) => l.target))
    const sources = new Set(links.map((l) => l.source))
    // Labels sit outside the nodes: left of the first column, right of the rest.
    const left = Math.max(
      0,
      ...nodes.filter((n) => !targets.has(n.id)).map((n) => labelWidth(n.id)),
    )
    const right = Math.max(
      0,
      ...nodes.filter((n) => targets.has(n.id)).map((n) => labelWidth(n.id)),
    )
    const first = (id: string) => !targets.has(id) && sources.has(id)
    // Laid out twice: labels go in a decorative copy, as a layout can't hide one child from focus.
    const layout = {
      nodes,
      links,
      nodeKey: 'id',
      source: 'source',
      target: 'target',
      value: 'value',
      align: 'justify',
      nodeWidth: 10,
      nodePadding: 14,
      inset: { top: 6, bottom: 6, left, right },
    } as const
    return defineChart({
      marks: [
        sankeyDiagram({
          ...layout,
          marks: ({ nodes: placed, links: flows }) =>
            [
              geoShape(
                flows.map((l) =>
                  polygon(bandRing(l.x1, l.y1, l.x2, l.y2, Math.max(1, l.width)), {
                    kind: 'band',
                    key: `${l.sourceKey}→${l.targetKey}`,
                    source: String(l.sourceKey),
                    target: String(l.targetKey),
                    value: l.value,
                    color: color.get(String(l.sourceKey))!,
                  } as SankeyBand & { key: string }),
                ) as never[],
                {
                  projection: asIs as never,
                  key: (f: { properties: SankeyBand & { key: string } }) => f.properties.key,
                  fill: (f: { properties: SankeyBand }) =>
                    `color-mix(in oklab, ${f.properties.color} 34%, transparent)`,
                  stroke: 'transparent',
                },
              ),
              rect(placed, {
                x1: 'x0',
                x2: 'x1',
                y1: 'y0',
                y2: 'y1',
                key: (d) => String(d.key),
                color: (d) => String(d.key),
                inset: 0,
              }),
            ] as const,
        }),
        decorative(
          sankeyDiagram({
            ...layout,
            id: 'labels',
            marks: ({ nodes: placed }) =>
              [
                halo(
                  text(placed, {
                    x: (d) => (first(String(d.key)) ? d.x0 - 6 : d.x1 + 6),
                    y: (d) => (d.y0 + d.y1) / 2,
                    text: (d) => ctx.formatText(d.key),
                    anchor: (d) => (first(String(d.key)) ? 'end' : 'start'),
                    key: (d) => `label:${d.key}`,
                  }),
                ),
              ] as const,
          }),
        ),
      ],
      scales: { x: null, y: null },
      guides: false,
      margin: 0,
      color: { domain: nodes.map((n) => n.id), range: nodes.map((n) => n.color) },
    } as never) as unknown as Def
  },
  tooltip(points, c, ctx) {
    const d = points[0]?.datum as Record<string, any> | undefined
    if (!d) return null
    const band = d.properties as (SankeyBand & { key: string }) | undefined
    if (band?.kind === 'band') {
      // Its share of everything that leaves the source.
      const from = sankeyLinks(c)
        .filter((l) => l.source === band.source)
        .reduce((a, l) => a + l.value, 0)
      const share = from ? (band.value / from) * 100 : 0
      return {
        title: `${ctx.formatText(band.source)} → ${ctx.formatText(band.target)}`,
        rows: [
          {
            label: ctx.t.value,
            value: band.value,
            formatted: ctx.formatValue(band.value),
            color: band.color,
          },
          {
            label: ctx.t.share,
            value: share,
            formatted: `${ctx.formatText(Math.round(share))}%`,
            color: band.color,
          },
        ],
      }
    }
    // A node: what comes in and what goes out.
    const sum = (ls: readonly { value: number }[] | undefined) =>
      (ls ?? []).reduce((a, l) => a + l.value, 0)
    const into = sum(d.incomingLinks)
    const out = sum(d.outgoingLinks)
    const color = points[0]!.color ?? 'currentColor'
    const rows: FamilyTooltip['rows'] = []
    if (into) rows.push({ label: ctx.t.in, value: into, formatted: ctx.formatValue(into), color })
    if (out) rows.push({ label: ctx.t.out, value: out, formatted: ctx.formatValue(out), color })
    return { title: ctx.formatText(d.key), rows }
  },
  focus: 'nearest',
  rects: 'tiles',
  follow: true,
  rowAt(p, c) {
    const [from, to] = endsOf(p)
    return to === undefined
      ? undefined
      : sankeyLinks(c).find((l) => l.source === from && l.target === to)?.at
  },
  // A focused node keeps its links lit; a focused link keeps its two nodes.
  related(p) {
    const ends = endsOf(p)
    return (o) => {
      const others = endsOf(o)
      return others.length !== ends.length && others.some((id) => ends.includes(id))
    }
  },
})

// ---- Network.

interface NetworkLinkRow {
  source: string
  target: string
  value: number
}

/** The nodes and links a network draws, with each node's connections and size. */
function networkGraph(c: NetworkConfig<any>) {
  const given = new Map((c.nodes ?? []).map((n) => [n.id, n]))
  const links: NetworkLinkRow[] = []
  const ids: string[] = [...given.keys()]
  const seen = new Set(ids)
  for (const r of c.data) {
    const source = str(r[c.source])
    const target = str(r[c.target])
    if (!source || !target || source === target) continue
    for (const id of [source, target])
      if (!seen.has(id)) {
        seen.add(id)
        ids.push(id)
      }
    const value = c.value ? Number(r[c.value]) : 1
    links.push({ source, target, value: Number.isFinite(value) && value > 0 ? value : 0 })
  }
  const degree = new Map(ids.map((id) => [id, 0]))
  for (const l of links) {
    degree.set(l.source, degree.get(l.source)! + 1)
    degree.set(l.target, degree.get(l.target)! + 1)
  }
  const most = Math.max(1, ...degree.values())
  const groups = [...new Set(ids.map((id) => given.get(id)?.group).filter((g): g is string => !!g))]
  const nodes = ids.map((id) => {
    const deg = degree.get(id)!
    return {
      id,
      label: given.get(id)?.label ?? id,
      group: given.get(id)?.group ?? '',
      degree: deg,
      // Area follows connections: 4.5 px for the fewest, 11 px for the most.
      r: 4.5 + 6.5 * Math.sqrt(deg / most),
    }
  })
  const top = Math.max(1, ...links.map((l) => l.value))
  return { nodes, links, groups, top }
}

const groupColor = (groups: readonly string[], ctx: FamilyContext) => (g: string) =>
  g ? ctx.color(undefined, groups.indexOf(g)) : 'var(--ui-text-muted)'

/** A projection from layout units to plot pixels that also gives each link its width in pixels. */
function linkProjection(xd: readonly [number, number], yd: readonly [number, number]) {
  return ({ chart }: { chart: { x: number; y: number; width: number; height: number } }) => ({
    stream(out: any) {
      const px = (x: number) => chart.x + ((x - xd[0]) / (xd[1] - xd[0] || 1)) * chart.width
      const py = (y: number) =>
        chart.y + chart.height - ((y - yd[0]) / (yd[1] - yd[0] || 1)) * chart.height
      let ring: number[][] = []
      // Each link is a two-point ring with its half width as `z`; it comes out as a quad.
      return {
        point: (x: number, y: number, z?: number) => ring.push([px(x), py(y), z ?? 0.5]),
        lineStart: () => (ring = []),
        lineEnd() {
          const [a, b] = ring
          if (!a || !b) return (out.lineStart(), out.lineEnd())
          const len = Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!) || 1
          const h = a[2]!
          const nx = (-(b[1]! - a[1]!) / len) * h
          const ny = ((b[0]! - a[0]!) / len) * h
          out.lineStart()
          out.point(a[0]! + nx, a[1]! + ny)
          out.point(b[0]! + nx, b[1]! + ny)
          out.point(b[0]! - nx, b[1]! - ny)
          out.point(a[0]! - nx, a[1]! - ny)
          out.lineEnd()
        },
        polygonStart: () => out.polygonStart(),
        polygonEnd: () => out.polygonEnd(),
        sphere: () => out.sphere?.(),
      }
    },
  })
}

const network = family<NetworkConfig<any>>({
  build(c, ctx) {
    const g = networkGraph(c)
    const paint = groupColor(g.groups, ctx)
    const layout = forceLayout(g.nodes, g.links, {
      nodeKey: 'id',
      source: 'source',
      target: 'target',
      iterations: 300,
      domainPadding: 0.08,
      forces: [
        { type: 'link', distance: 46 },
        { type: 'manyBody', strength: -150 },
        // Wider than tall, to fill a chart that is.
        { type: 'x', strength: 0.03 },
        { type: 'y', strength: 0.12 },
        { type: 'collide', radius: (n: { r: number }) => n.r + 4 },
      ],
    })
    const at = new Map(layout.nodes.map((n) => [n.id, n]))
    // Every name, busiest first: Chart keeps those that fit (`thin`).
    const busiest = [...layout.nodes].sort((a, b) => b.degree - a.degree)
    const width = (v: number) => (c.value ? 0.5 + 2 * (v / g.top) : 0.6)
    return defineChart({
      marks: [
        decorative(
          geoShape(
            layout.links.map((l) => {
              const a = at.get(String(l.source))!
              const b = at.get(String(l.target))!
              const h = width(l.value)
              return {
                type: 'Feature' as const,
                properties: { key: `${l.source}↔${l.target}` },
                geometry: {
                  type: 'Polygon' as const,
                  coordinates: [
                    [
                      [a.x, a.y, h],
                      [b.x, b.y, h],
                      [a.x, a.y, h],
                    ],
                  ],
                },
              }
            }),
            {
              projection: linkProjection(layout.xDomain, layout.yDomain) as never,
              key: (f) => f.properties.key,
              fill: 'var(--ui-text-muted)',
              stroke: 'transparent',
            },
          ) as never,
        ),
        dot(layout.nodes, {
          x: 'x',
          y: 'y',
          r: (n) => n.r,
          key: (n) => n.id,
          color: (n) => n.group || '\u0000',
        }),
        decorative(
          halo(
            text(busiest, {
              x: 'x',
              y: 'y',
              dy: (n) => n.r + 11,
              text: (n) => n.label,
              key: (n) => `label:${n.id}`,
            }),
          ),
        ),
      ],
      scales: {
        x: { scale: scaleLinear().domain(layout.xDomain) },
        y: { scale: scaleLinear().domain(layout.yDomain) },
      },
      guides: false,
      margin: { top: 8, right: 8, bottom: 16, left: 8 },
      color: {
        domain: [...g.groups, '\u0000'],
        range: [...g.groups.map(paint), 'var(--ui-text-muted)'],
      },
    } as never) as unknown as Def
  },
  legend(c, ctx) {
    const g = networkGraph(c)
    const paint = groupColor(g.groups, ctx)
    return g.groups.map((k) => ({ key: k, label: k, color: paint(k) }))
  },
  tooltip(points, c, ctx) {
    const n = points[0]?.datum as { id: string; label: string; group: string; degree: number }
    if (!n?.id) return null
    const g = networkGraph(c)
    return {
      title: n.label,
      rows: [
        {
          label: ctx.t.connections,
          value: n.degree,
          formatted: ctx.formatText(n.degree),
          color: groupColor(g.groups, ctx)(n.group),
        },
      ],
    }
  },
  focus: 'nearest',
  thin: true,
})

// ---- Map.

/** Every [lon, lat] in a geometry. */
function eachPoint(geom: MapFeature['geometry'], f: (p: number[]) => void) {
  if (!geom) return
  if (geom.type === 'GeometryCollection')
    return void (geom.geometries as MapFeature['geometry'][]).forEach((g) => eachPoint(g, f))
  const walk = (c: any) => (typeof c?.[0] === 'number' ? f(c) : Array.isArray(c) && c.forEach(walk))
  walk(geom.coordinates)
}

/** A flat longitude and latitude grid, fitted into the plot with its proportions kept. */
function flatFit(features: readonly MapFeature[], inset = 4) {
  let x0 = Infinity
  let x1 = -Infinity
  let y0 = Infinity
  let y1 = -Infinity
  for (const ft of features)
    eachPoint(ft.geometry, ([x, y]) => {
      x0 = Math.min(x0, x!)
      x1 = Math.max(x1, x!)
      y0 = Math.min(y0, y!)
      y1 = Math.max(y1, y!)
    })
  // Longitude shrinks with latitude: scaled at the middle one, as an equirectangular map does.
  const k = Math.cos((((y0 + y1) / 2) * Math.PI) / 180) || 1
  return ({ chart }: { chart: { x: number; y: number; width: number; height: number } }) => {
    const w = Math.max(1e-9, (x1 - x0) * k)
    const h = Math.max(1e-9, y1 - y0)
    const s = Math.min((chart.width - inset * 2) / w, (chart.height - inset * 2) / h)
    const ox = chart.x + (chart.width - w * s) / 2
    const oy = chart.y + (chart.height - h * s) / 2
    return {
      stream: (out: any) => ({
        point: (x: number, y: number) => out.point(ox + (x - x0) * k * s, oy + (y1 - y) * s),
        lineStart: () => out.lineStart(),
        lineEnd: () => out.lineEnd(),
        polygonStart: () => out.polygonStart(),
        polygonEnd: () => out.polygonEnd(),
        sphere: () => out.sphere?.(),
      }),
    }
  }
}

/** Each shape's id, from `match` or the feature's own. */
const featureId = (f: MapFeature, match?: string) =>
  str(match ? f.properties?.[match] : (f.id ?? f.properties?.id))

/** A round step near `raw`: 1, 2, 2.5 or 5 times a power of ten. */
function niceStep(raw: number) {
  const p = 10 ** Math.floor(Math.log10(raw))
  return ([1, 2, 2.5, 5, 10].find((m) => m * p >= raw) ?? 10) * p
}

/** The rows' values by id, and round bins from the lowest to the highest, four to seven of them. */
function mapScale(c: MapConfig<any>) {
  const byId = new Map<string, number>()
  for (const r of c.data) {
    const v = Number(r[c.value])
    if (r[c.id] != null && Number.isFinite(v)) byId.set(str(r[c.id]), v)
  }
  const vs = [...byId.values()]
  const lo = vs.length ? Math.min(...vs) : 0
  const hi = vs.length ? Math.max(...vs) : 1
  const size = hi > lo ? niceStep((hi - lo) / 5) : Math.abs(hi) || 1
  const start = Math.floor(lo / size) * size
  const n = Math.min(7, Math.max(1, Math.ceil((hi - start) / size + 1e-9)))
  const bin = (v: number) => Math.min(n - 1, Math.max(0, Math.floor((v - start) / size)))
  // One hue, light to strong, spread over however many bins there are.
  const color = (i: number) => (n === 1 ? sequential(1, 2) : sequential(i, n))
  const fill = (v: number) => color(bin(v))
  const bins = Array.from({ length: n }, (_, i) => ({
    from: start + i * size,
    to: start + (i + 1) * size,
    color: color(i),
  }))
  return { byId, bins, fill }
}

const map = family<MapConfig<any>>({
  build(c) {
    const s = mapScale(c)
    const features = c.shapes?.features ?? []
    const projection = c.projection
      ? { type: () => c.projection, fit: 'data', inset: 4 }
      : flatFit(features)
    return defineChart({
      marks: [
        geoShape(features as never[], {
          projection: projection as never,
          key: (f: MapFeature) => featureId(f, c.match) || str(f.properties?.name),
          fill: (f: MapFeature) => {
            const v = s.byId.get(featureId(f, c.match))
            return v == null ? NO_DATA : s.fill(v)
          },
          // A thin surface line between neighbours.
          stroke: 'var(--ui-surface)',
          strokeWidth: 1,
        }),
      ],
      scales: { x: null, y: null },
      guides: false,
    } as never) as unknown as Def
  },
  legend(c, ctx) {
    const s = mapScale(c)
    const items: FamilyLegendItem[] = s.bins.map((b, i) => ({
      key: `step-${i}`,
      label: `${ctx.formatValue(b.from)}–${ctx.formatValue(b.to)}`,
      color: b.color,
    }))
    const missing = (c.shapes?.features ?? []).some((f) => !s.byId.has(featureId(f, c.match)))
    if (missing) items.push({ key: 'none', label: ctx.t.noData, color: NO_DATA })
    return s.byId.size ? items : []
  },
  tooltip(points, c, ctx) {
    const f = points[0]?.datum as MapFeature | undefined
    if (!f?.type) return null
    const s = mapScale(c)
    const id = featureId(f, c.match)
    const v = s.byId.get(id)
    return {
      title: str(f.properties?.name) || id,
      rows: [
        v == null
          ? { label: '', value: NaN, formatted: ctx.t.noData, color: NO_DATA }
          : { label: '', value: v, formatted: ctx.formatValue(v), color: s.fill(v) },
      ],
    }
  },
  focus: 'nearest',
  follow: true,
  // The last row for a shape is the one it's coloured by.
  rowAt(p, c) {
    const id = featureId(p.datum as MapFeature, c.match)
    return c.data.findLastIndex((r) => str(r[c.id]) === id && Number.isFinite(Number(r[c.value])))
  },
  // Fading the other regions would shift the colour scale they are read by.
  dim: false,
})

export const flowsFamilies: Record<string, Family<any>> = { sankey, network, map }
