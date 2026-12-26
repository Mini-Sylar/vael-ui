// Chart's pure parts: rows into marks, slices, a bar's outline, where the tooltip goes, and
// whether a new `chart` object draws anything new. Chart.vue wires them to TanStack and the DOM.

/** A value as text: a date by its instant, so two equal dates are one category. */
export const textOf = (x: unknown) => (x instanceof Date ? x.toISOString() : String(x))

/** The zero-width spaces that keep a repeated category apart, taken off again. */
export const stripMarker = (t: string) => t.replace(/\u200b+$/, '')

/** Keys that stay apart when two rows share an x or a name: the second is `name#2`. */
export const uniqueKeys = () => {
  const seen = new Map<string, number>()
  return (t: string) => {
    const n = (seen.get(t) ?? 0) + 1
    seen.set(t, n)
    return n === 1 ? t : `${t}#${n}`
  }
}

export interface SeriesRef {
  key: string
  label: string
  i: number
}
export interface MarkRow<T> {
  x: string | number | Date
  y: number
  series: string
  key: string
  row: T
  /** The row's place in the data. */
  $i: number
  si: number
}

/**
 * One mark per row and series, in row order. A repeated text category gets its own place: the
 * same words, told apart by zero-width spaces. A missing value draws nothing; a stack still
 * needs its place, so there it counts as zero.
 */
export function toMarks<T extends Record<string, unknown>>(
  rows: readonly T[],
  index: string,
  series: readonly SeriesRef[],
  o: { text: boolean; stacked: boolean },
): MarkRow<T>[] {
  const seen = new Map<string, number>()
  const xs = rows.map((r) => {
    const t = textOf(r[index])
    const n = seen.get(t) ?? 0
    seen.set(t, n + 1)
    return t + '\u200b'.repeat(n)
  })
  return rows.flatMap((r, ri) =>
    series.flatMap((s) => {
      const raw = r[s.key]
      const y = raw == null || raw === '' ? NaN : Number(raw)
      if (!Number.isFinite(y) && !o.stacked) return []
      return {
        x: o.text ? xs[ri]! : (r[index] as number | Date),
        y: Number.isFinite(y) ? y : 0,
        series: s.label,
        key: `${s.key}:${xs[ri]}`,
        row: r,
        $i: ri,
        si: s.i,
      }
    }),
  )
}

export interface Slice<T> {
  key: string
  name: string
  value: number
  row: T
  /** Its row's place in the data. */
  $i: number
}
/** A pie's slices: a row each with a value above zero, in row order, each with its own key. */
export function toSlices<T extends Record<string, unknown>>(
  rows: readonly T[],
  name: string,
  value: string,
): Slice<T>[] {
  const unique = uniqueKeys()
  return rows
    .map((r, i) => [r, i] as const)
    .filter(([r]) => Number(r[value]) > 0)
    .map(([r, i]) => {
      const n = textOf(r[name])
      return { key: unique(n), name: n, value: Number(r[value]), row: r, $i: i }
    })
}

const num = (v: number) => Math.round(v * 100) / 100

/** A bar with its data end rounded and the end at its baseline square. */
export function barPath(
  x: number,
  y: number,
  w: number,
  h: number,
  across: boolean,
  radius: number,
  negative: boolean,
) {
  w = Math.max(0, w)
  h = Math.max(0, h)
  const r = Math.max(0, Math.min(radius, (across ? h : w) / 2, across ? w : h))
  // The rounded end is the one away from zero: right or top, left or bottom below zero.
  if (across && negative)
    return `M${num(x + w)},${num(y)}H${num(x + r)}Q${num(x)},${num(y)} ${num(x)},${num(y + r)}V${num(y + h - r)}Q${num(x)},${num(y + h)} ${num(x + r)},${num(y + h)}H${num(x + w)}Z`
  if (across)
    return `M${num(x)},${num(y)}H${num(x + w - r)}Q${num(x + w)},${num(y)} ${num(x + w)},${num(y + r)}V${num(y + h - r)}Q${num(x + w)},${num(y + h)} ${num(x + w - r)},${num(y + h)}H${num(x)}Z`
  if (negative)
    return `M${num(x)},${num(y)}V${num(y + h - r)}Q${num(x)},${num(y + h)} ${num(x + r)},${num(y + h)}H${num(x + w - r)}Q${num(x + w)},${num(y + h)} ${num(x + w)},${num(y + h - r)}V${num(y)}Z`
  return `M${num(x)},${num(y + h)}V${num(y + r)}Q${num(x)},${num(y)} ${num(x + r)},${num(y)}H${num(x + w - r)}Q${num(x + w)},${num(y)} ${num(x + w)},${num(y + r)}V${num(y + h)}Z`
}

/** A tile (a heatmap cell, a treemap box, a span): every corner rounded alike. */
export function tilePath(x: number, y: number, w: number, h: number, radius: number) {
  w = Math.max(0, w)
  h = Math.max(0, h)
  const r = Math.max(0, Math.min(radius, w / 2, h / 2))
  return `M${num(x + r)},${num(y)}H${num(x + w - r)}Q${num(x + w)},${num(y)} ${num(x + w)},${num(y + r)}V${num(y + h - r)}Q${num(x + w)},${num(y + h)} ${num(x + w - r)},${num(y + h)}H${num(x + r)}Q${num(x)},${num(y + h)} ${num(x)},${num(y + h - r)}V${num(y + r)}Q${num(x)},${num(y)} ${num(x + r)},${num(y)}Z`
}

/** A shape TanStack hands over whole (a map's outline, a contour's rings), or none for points. */
export function shapePath(n: {
  path?: string
  polygons?: readonly (readonly (readonly (readonly [number, number])[])[])[]
}): string | undefined {
  if (n.path) return n.path
  if (!n.polygons?.length) return undefined
  return n.polygons
    .flatMap((rings) =>
      rings.map(
        (ring) => ring.map(([x, y], i) => `${i ? 'L' : 'M'}${num(x)},${num(y)}`).join('') + 'Z',
      ),
    )
    .join('')
}

/** A slice or ring segment: angles in thousandths of a radian from the top, clockwise; radii in px. */
export type Sector = Record<'a0' | 'a1' | 'r0' | 'r1' | 'rc', number>

const TAU = Math.PI * 2
const MILLI = 1000

/** The sector a whole shape draws, read back from its outline; none for a map or a contour. */
export function sectorOf(n: {
  path?: string
  points?: readonly (readonly [number, number])[]
}): Sector | undefined {
  // Only an arc is drawn with `A`, and only straight sides join it.
  if (!n.path?.includes('A') || /[^MALZ\d\s.,e-]/.test(n.path) || !n.points?.length)
    return undefined
  let a0 = Infinity
  let a1 = -Infinity
  let r0 = Infinity
  let r1 = 0
  let last: number | undefined
  for (const [x, y] of n.points) {
    const r = Math.hypot(x, y)
    r0 = Math.min(r0, r)
    r1 = Math.max(r1, r)
    if (r < 0.01) continue
    let a = Math.atan2(x, -y)
    // Followed round the outline, so a sector past half a turn keeps its width.
    if (last !== undefined) a += Math.round((last - a) / TAU) * TAU
    last = a
    a0 = Math.min(a0, a)
    a1 = Math.max(a1, a)
  }
  if (last === undefined) return undefined
  const turn = Math.floor((a0 + 1e-6) / TAU) * TAU
  // A rounded corner is the first arc in the path; a square one starts with the outer edge.
  const first = Number(/A([\d.e-]+)/.exec(n.path)?.[1])
  return {
    a0: (a0 - turn) * MILLI,
    a1: (a1 - turn) * MILLI,
    r0: r0 < 0.01 ? 0 : r0,
    r1,
    rc: first < r1 * 0.9 ? first : 0,
  }
}

/** A sector's outline round (0, 0), for the frames between two of TanStack's own. */
export function sectorPath(s: Sector): string {
  const a0 = s.a0 / MILLI
  const sweep = Math.max(0, Math.min(s.a1 / MILLI - a0, TAU))
  const r1 = Math.max(0, s.r1)
  const r0 = Math.max(0, Math.min(s.r0, r1))
  const at = (a: number, r: number) => `${num(r * Math.sin(a))},${num(-r * Math.cos(a))}`
  const mid = a0 + sweep / 2
  const a1 = a0 + sweep
  // Two arcs each way, so a full turn draws too.
  const edge = (r: number, to: number, cw: 0 | 1) =>
    `A${num(r)},${num(r)} 0 0,${cw} ${at(mid, r)}A${num(r)},${num(r)} 0 0,${cw} ${at(to, r)}`
  if (sweep >= TAU - 1e-4)
    return `M${at(a0, r1)}${edge(r1, a1, 1)}Z` + (r0 ? `M${at(a1, r0)}${edge(r0, a0, 0)}Z` : '')
  const half = Math.min(sweep / 2, Math.PI / 2)
  const sin = Math.sin(half)
  const rc = Math.max(0, Math.min(s.rc, (r1 - r0) / 2))
  const co = Math.min(rc, (r1 * sin) / (1 + sin))
  const ci = Math.min(rc, sin < 1 ? (r0 * sin) / (1 - sin) : rc)
  if (rc < 0.01)
    return `M${at(a0, r1)}${edge(r1, a1, 1)}L${at(a1, r0)}${r0 ? edge(r0, a0, 0) : ''}Z`
  const to = r1 > co ? Math.asin(co / (r1 - co)) : 0
  const so = Math.sqrt(Math.max(0, (r1 - co) ** 2 - co ** 2))
  const ti = r0 + ci > 0 ? Math.asin(ci / (r0 + ci)) : 0
  const si = Math.sqrt(Math.max(0, (r0 + ci) ** 2 - ci ** 2))
  const corner = (r: number, a: number, d: number) => `A${num(r)},${num(r)} 0 0,1 ${at(a, d)}`
  return (
    `M${at(a0, so)}${corner(co, a0 + to, r1)}${edge(r1, a1 - to, 1)}${corner(co, a1, so)}` +
    `L${at(a1, si)}` +
    (r0 ? `${corner(ci, a1 - ti, r0)}${edge(r0, a0 + ti, 0)}${corner(ci, a0, si)}` : '') +
    'Z'
  )
}

export interface Box {
  w: number
  h: number
}
export type TipTarget =
  | {
      /** Bars at this x or row as one box, in plot pixels. */
      bar: { x: number; y: number; right: number; bottom: number }
      /** Bars along x: the tooltip sits beside the row. */
      row: boolean
      /** Every bar here is below zero. */
      below: boolean
    }
  | {
      /** No bar: the point's x and the highest point's y, in plot pixels. */
      point: { x: number; top: number }
    }
const clamp = (v: number, max: number) => Math.max(0, Math.min(v, max))

/** Where the tooltip's top-left goes in the plot: beside a bar's end, or above a column or point. */
export function tipPosition(t: TipTarget, plot: Box, tip: Box): { x: number; y: number } {
  let x: number
  let y: number
  if ('bar' in t && t.row) {
    const bar = t.bar
    // Past the bar's end, level with it; before the end when the plot is full. Below zero the
    // end is on the left; with no room there, past the zero line instead, clear of the bar.
    x = t.below
      ? bar.x - 8 - tip.w < 0
        ? bar.right + 8
        : bar.x - 8 - tip.w
      : bar.right + 8 + tip.w > plot.w
        ? bar.right - 8 - tip.w
        : bar.right + 8
    y = (bar.y + bar.bottom) / 2 - tip.h / 2
  } else {
    // Centred above the column's top or the highest point; below it when there's no room. A
    // column below zero: under its end, so the tooltip stays with the bar.
    const bar = 'bar' in t ? t.bar : undefined
    const below = 'bar' in t && t.below
    const mid = bar ? (bar.x + bar.right) / 2 : (t as { point: { x: number } }).point.x
    const top = bar ? bar.y : (t as { point: { top: number } }).point.top
    x = mid - tip.w / 2
    y = below
      ? Math.min(t.bar.bottom + 10, plot.h - tip.h)
      : top - 10 - tip.h < 0
        ? top + 14
        : top - 10 - tip.h
  }
  return { x: clamp(x, plot.w - tip.w), y: clamp(y, plot.h - tip.h) }
}

/**
 * Beside a shape, level with its middle: right of it, or left when there's no room. A shape
 * along x (a box across) is beside its row's neighbours, so the tooltip goes above it instead,
 * or below when there's no room.
 */
type Outline = { x: number; y: number; right: number; bottom: number }
export function besidePosition(
  shape: Outline,
  area: Box,
  tip: Box,
  across = false,
  /**
   * What the tooltip would cover there: other marks' outlines, or a measure of your own. Of the
   * places that fit, the one covering least wins; level with the shape first, then slid along it.
   */
  others:
    | readonly Outline[]
    | ((at: { x: number; y: number; w: number; h: number }) => number) = [],
) {
  const midX = (shape.x + shape.right) / 2 - tip.w / 2
  const midY = (shape.y + shape.bottom) / 2 - tip.h / 2
  // Slid along the shape, still beside it: overlapping its span by 16 px at least.
  const [lo, hi, mid] = across
    ? [shape.x - tip.w + 16, shape.right - 16, midX]
    : [shape.y - tip.h + 16, shape.bottom - 16, midY]
  const along = [mid, ...[0, 0.25, 0.75, 1].map((t) => lo + (hi - lo) * t)]
  const sides = across
    ? [shape.y - 10 - tip.h, shape.bottom + 10]
    : [shape.right + 10, shape.x - 10 - tip.w]
  const at = (side: number, slide: number) =>
    across ? { x: slide, y: sides[side]!, side } : { x: sides[side]!, y: slide, side }
  // Level first on either side, then slid.
  const candidates = [
    at(0, along[0]!),
    at(1, along[0]!),
    ...[1, 2, 3, 4].flatMap((k) => [at(0, along[k]!), at(1, along[k]!)]),
  ]
  const fits = (side: number) => {
    const v = sides[side]!
    return across ? v >= 0 && v + tip.h <= area.h : v >= 0 && v + tip.w <= area.w
  }
  // The first side when it fits; the second when it fits too, or when the first doesn't.
  const allowed = [fits(0), fits(1) || !fits(0)]
  const placed = (c: { x: number; y: number }) => ({
    x: clamp(c.x, area.w - tip.w),
    y: clamp(c.y, area.h - tip.h),
  })
  const cover =
    typeof others === 'function'
      ? others
      : (r: { x: number; y: number; w: number; h: number }) =>
          others.reduce(
            (sum, o) =>
              sum +
              Math.max(0, Math.min(r.x + r.w, o.right) - Math.max(r.x, o.x)) *
                Math.max(0, Math.min(r.y + r.h, o.bottom) - Math.max(r.y, o.y)),
            0,
          )
  let best: { x: number; y: number } | undefined
  let least = Infinity
  for (const c of candidates) {
    if (!allowed[c.side]) continue
    const p = placed(c)
    const covered = cover({ ...p, w: tip.w, h: tip.h })
    // A real gain only, not float noise between equal overlaps.
    if (covered < least - 1e-6) {
      least = covered
      best = p
    }
    if (least === 0) break
  }
  return best ?? placed(candidates[1]!)
}

/** Beside the pointer, down and right, flipped to the other side at an edge. */
export function followPosition(px: number, py: number, area: Box, tip: Box) {
  return {
    x: clamp(px + 14 + tip.w > area.w ? px - 14 - tip.w : px + 14, area.w - tip.w),
    y: clamp(py + 18 + tip.h > area.h ? py - 12 - tip.h : py + 18, area.h - tip.h),
  }
}

/** A plain `{ … }` object: not an array, a class instance, a date or a primitive. */
const plain = (v: unknown): v is Record<string, unknown> =>
  !!v && Object.getPrototypeOf(v) === Object.prototype

// Kept as they are: rows are compared by what they draw, a map's outlines by identity.
const byIdentity = (k: string) => k === 'data' || k === 'shapes'

/** The same chart, field by field; `data` is compared by what it draws, `shapes` by identity. */
export const sameChart = (a: unknown, b: unknown): boolean =>
  a === b ||
  (Array.isArray(a) && Array.isArray(b)
    ? a.length === b.length && a.every((v, i) => sameChart(v, b[i]))
    : plain(a) &&
      plain(b) &&
      Object.keys(a).length === Object.keys(b).length &&
      Object.keys(a).every(
        (k) => k in b && (k === 'data' || (k === 'shapes' ? a[k] === b[k] : sameChart(a[k], b[k]))),
      ))

/** A copy of the fields as they were, so a chart object changed in place still counts as new. */
export const snapshot = (v: unknown): unknown =>
  Array.isArray(v)
    ? v.map(snapshot)
    : plain(v)
      ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, byIdentity(k) ? x : snapshot(x)]))
      : v

/** Every value a chart draws, row by row; a date by its time. */
export const drawnValues = (rows: readonly Record<string, unknown>[], keys: readonly string[]) =>
  rows.flatMap((r) => keys.map((k) => (r[k] instanceof Date ? (r[k] as Date).getTime() : r[k])))

/** Two drawn lists match value for value. */
export const sameValues = (a: readonly unknown[], b: readonly unknown[]) =>
  a.length === b.length && a.every((v, i) => Object.is(v, b[i]))
