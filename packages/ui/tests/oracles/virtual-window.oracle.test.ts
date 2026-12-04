/**
 * This oracle owns useVirtualizer's promises about which rows render and where, checked on the
 * rows it hands back (`items`), `totalSize` and the scroll box's `scrollTop`. It owns
 * `src/composables/useVirtualizer.ts`'s window, positions, `scrollToIndex` and the scroll that
 * follows a row above the view changing size.
 *
 * ```ts
 * useVirtualizer({ containerEl, count: 1000, itemSize: 20, overscan: 2 }) // scrolled to 400, 100 tall → rows 18–26
 * scrollToIndex(50, 'center')   // → row 50 in the middle of the box
 * measureRow(3, el)             // row 3 above the view grows 20px → scrollTop + 20, nothing on screen moves
 * ```
 *
 * The edges are where it goes wrong: a view that starts or ends exactly on a row, rows not yet
 * measured, a list that starts below the box's padding or `scrollMargin`, and a list scrolled past.
 *
 * For every row count, fixed or measured sizes, overscan, box height, padding, margin and scroll
 * position: the rendered rows are one run in order that holds every row in view and `overscan`
 * rows on each side of them (one more at the far end is allowed), or, with no row in view, only
 * rows within `overscan` of it; each row's `start` and `size` are its place and height, and
 * `totalSize` is the sum. `scrollToIndex(i, align)` puts row i at the top, bottom or middle, and
 * 'nearest' leaves a fully visible row alone and otherwise scrolls the least. A row above the view
 * that changes size moves `scrollTop` by the change, so the rows below it stay where they were.
 *
 * The model adds up the sizes itself (measured heights rounded, an unmeasured row at the estimate)
 * and reads the docs' alignments; it never calls production. The driver runs the composable in an
 * effect scope against a fake scroll box: a `scrollTop` the browser would clamp at 0, a height, a
 * top padding through `getComputedStyle`, and its `scroll` listener; no `ResizeObserver`, so a
 * measured row reports its height at once.
 *
 * Limits: no `listEl` (margin given or 0), `keepFocused` off, `scrollTop` not clamped at the far
 * end, indexes for `scrollToIndex` within the list; up to 30 rows.
 */
import fc from 'fast-check'
import { effectScope, shallowRef } from 'vue'
import { differs, oracleProperty, pass, violation } from '@tanstack/oracles'
import { useVirtualizer } from '../../src/composables/useVirtualizer'
import type { ScrollAlign } from '../../src/composables/useVirtualizer'

const ALIGNS = ['nearest', 'start', 'end', 'center'] as const
const RAW = [0, 10, 25, 60, 33.4, 0.4] // 0: not measured
type Op =
  | { kind: 'scroll' }
  | { kind: 'scrollTo'; index: number; align: ScrollAlign }
  | { kind: 'resize'; index: number; raw: number }
interface History {
  dynamic: boolean
  count: number
  itemSize: number | null
  estimate: number | null
  raw: number[]
  overscan: number
  height: number
  pad: number
  margin: number | null
  scroll: number
  op: Op
}
type Plan = History

// --- The model. ------------------------------------------------------------------------------------

const measured = (raw: number) => (Math.round(raw) > 0 ? Math.round(raw) : null)
function sizesOf(p: Plan, raw: number[]): number[] {
  return Array.from({ length: p.count }, (_, i) =>
    p.dynamic ? (measured(raw[i] ?? 0) ?? p.estimate ?? 40) : (p.itemSize ?? 36),
  )
}
const offsetsOf = (sizes: number[]) => sizes.reduce<number[]>((o, s) => [...o, o.at(-1)! + s], [0])
interface Window {
  indices: number[]
  starts: number[]
  sizes: number[]
}
/** What the law owes: the bounds the rendered run must fall within. */
interface Owed {
  /** Rows in view, or null when none are. */
  visible: [number, number] | null
  below: boolean
  /** Px between the view and the list when none is in view. */
  gap: number
  sizes: number[]
  offsets: number[]
}
function owed(p: Plan, raw: number[], scrollTop: number): Owed {
  const sizes = sizesOf(p, raw)
  const offsets = offsetsOf(sizes)
  const listTop = p.pad + (p.margin ?? 0)
  const from = scrollTop - listTop
  const to = from + p.height
  const inView = sizes.flatMap((s, i) => (offsets[i]! < to && offsets[i]! + s > from ? [i] : []))
  return {
    visible: inView.length ? [inView[0]!, inView.at(-1)!] : null,
    below: to <= 0,
    gap: to <= 0 ? -to : from - offsets.at(-1)!,
    sizes,
    offsets,
  }
}
function windowProblem(p: Plan, o: Owed, w: Window): string | null {
  const { indices } = w
  for (let k = 1; k < indices.length; k++)
    if (indices[k] !== indices[k - 1]! + 1) return `rows ${indices.join(',')} are not one run`
  const last = p.count - 1
  if (o.visible) {
    const lo = Math.max(0, o.visible[0] - p.overscan)
    const hi = Math.min(last, o.visible[1] + p.overscan)
    const a = indices[0]
    const b = indices.at(-1)
    if (a === undefined || b === undefined || a > lo || b < hi)
      return `rows ${indices.join(',')} leave out some of ${lo}–${hi}`
    if (a < lo || b > Math.min(last, hi + 1))
      return `rows ${indices.join(',')} go past ${lo}–${hi} (one more at the far end allowed)`
  } else {
    // No row in view: exactly the rows within overscan of it, the gap counted in whole rows.
    const s = p.dynamic ? (p.estimate ?? 40) : (p.itemSize ?? 36)
    const gap = Math.floor(o.gap / s)
    const [lo, hi] = o.below ? [0, p.overscan - 1 - gap] : [p.count - p.overscan + gap, last]
    const want = Array.from(
      { length: Math.max(0, Math.min(last, hi) - Math.max(0, lo) + 1) },
      (_, k) => Math.max(0, lo) + k,
    )
    if (indices.join(',') !== want.join(','))
      return `rows ${indices.join(',')} with none in view, owed ${want.join(',') || 'none'}`
  }
  for (let k = 0; k < indices.length; k++) {
    const i = indices[k]!
    if (w.starts[k] !== o.offsets[i] || w.sizes[k] !== o.sizes[i])
      return `row ${i} at ${w.starts[k]} size ${w.sizes[k]}, owed ${o.offsets[i]} size ${o.sizes[i]}`
  }
  return null
}

interface Expected {
  before: Owed
  scrollAfter: number
  after: Owed
  rawAfter: number[]
  states: string[]
}
function model(p: Plan): Expected {
  const raw = [...p.raw]
  const before = owed(p, raw, p.scroll)
  const listTop = p.pad + (p.margin ?? 0)
  let scrollAfter = p.scroll
  const states: string[] = []
  if (p.op.kind === 'scrollTo') {
    const i = p.op.index
    const top = before.offsets[i]! + listTop
    const end = top + before.sizes[i]!
    const target = {
      start: top,
      end: end - p.height,
      center: top - p.height / 2 + before.sizes[i]! / 2,
      nearest: top < p.scroll ? top : end > p.scroll + p.height ? end - p.height : p.scroll,
    }[p.op.align]
    scrollAfter = Math.max(0, target)
    states.push(`aligned ${p.op.align}`)
  } else if (p.op.kind === 'resize' && p.dynamic) {
    const i = p.op.index
    const next = measured(p.op.raw)
    if (next !== null && next !== measured(raw[i] ?? 0)) {
      const was = before.sizes[i]!
      // A stale row (past the end, after the list shrank) moves nothing.
      if (i < p.count && before.offsets[i]! + listTop < p.scroll) {
        scrollAfter = Math.max(0, p.scroll + next - was)
        states.push('resized above')
      } else states.push(i < p.count ? 'resized below' : 'stale row')
      raw[i] = p.op.raw
    }
  }
  if (!before.visible) states.push('none in view')
  return { before, scrollAfter, after: owed(p, raw, scrollAfter), rawAfter: raw, states }
}

// --- The driver. -----------------------------------------------------------------------------------

function fakeBox(p: Plan) {
  let top = 0
  const listeners: (() => void)[] = []
  return {
    box: {
      get scrollTop() {
        return top
      },
      set scrollTop(v: number) {
        top = Math.max(0, v)
      },
      clientHeight: p.height,
      clientTop: 0,
      addEventListener: (type: string, fn: () => void) => type === 'scroll' && listeners.push(fn),
      removeEventListener: () => {},
      contains: () => false,
      querySelector: () => null,
      getBoundingClientRect: () => ({ top: 0 }),
      style: { paddingTop: `${p.pad}px` },
    },
    scrollTo(v: number) {
      top = Math.max(0, v)
      for (const fn of listeners) fn()
    },
  }
}
const attempt = <R>(run: () => R): R | { threw: string } => {
  try {
    return run()
  } catch (error) {
    return { threw: String(error) }
  }
}

function driver(p: Plan, observe: (checkpoint: string, value: unknown) => void) {
  const saved = globalThis.getComputedStyle
  const { box, scrollTo } = fakeBox(p)
  globalThis.getComputedStyle = ((el: { style: { paddingTop: string } }) =>
    el.style) as unknown as typeof getComputedStyle
  const scope = effectScope()
  try {
    scope.run(() => {
      const containerEl = shallowRef(box as unknown as HTMLElement)
      const v = useVirtualizer({
        containerEl,
        count: p.count,
        overscan: p.overscan,
        keepFocused: false,
        ...(p.dynamic
          ? { dynamic: true, ...(p.estimate !== null ? { estimateSize: p.estimate } : {}) }
          : p.itemSize !== null
            ? { itemSize: p.itemSize }
            : {}),
        ...(p.margin !== null ? { scrollMargin: p.margin } : {}),
      })
      const read = () =>
        attempt(() => ({
          indices: v.items.value.map((r) => r.index),
          starts: v.items.value.map((r) => r.start),
          sizes: v.items.value.map((r) => r.size),
          total: v.totalSize.value,
        }))
      const el = (h: number) => ({ getBoundingClientRect: () => ({ height: h }) }) as HTMLElement
      if (p.dynamic)
        p.raw.slice(0, p.count).forEach((h, i) => {
          if (h) v.measureRow(i, el(h))
        })
      scrollTo(p.scroll)
      observe('before', read())
      const op = p.op
      if (op.kind === 'scrollTo') attempt(() => v.scrollToIndex(op.index, op.align))
      if (op.kind === 'resize') attempt(() => v.measureRow(op.index, el(op.raw)))
      observe('scrollTop', box.scrollTop)
      observe('after', read())
    })
  } finally {
    scope.stop()
    globalThis.getComputedStyle = saved
  }
}
const seen = (obs: readonly { checkpoint: string; value: unknown }[], at: string) =>
  obs.find((o) => o.checkpoint === at)?.value

// --- Histories. ------------------------------------------------------------------------------------

const MAX = 30
const opArb: fc.Arbitrary<Op> = fc.oneof(
  fc.record({ kind: fc.constant('scroll' as const) }),
  fc.record({
    kind: fc.constant('scrollTo' as const),
    index: fc.nat({ max: MAX - 1 }),
    align: fc.constantFrom(...ALIGNS),
  }),
  fc.record({
    kind: fc.constant('resize' as const),
    index: fc.nat({ max: MAX - 1 }),
    raw: fc.constantFrom(...RAW, 80),
  }),
)
const arbitrary: fc.Arbitrary<History> = fc
  .record({
    dynamic: fc.boolean(),
    count: fc.nat({ max: MAX }),
    itemSize: fc.constantFrom(null, 20, 33.5),
    estimate: fc.constantFrom(null, 30),
    raw: fc.array(fc.constantFrom(...RAW), { minLength: MAX, maxLength: MAX }),
    overscan: fc.nat({ max: 3 }),
    height: fc.integer({ min: 1, max: 200 }),
    pad: fc.constantFrom(0, 12),
    margin: fc.constantFrom(null, 0, 50),
    scroll: fc.oneof(fc.nat({ max: 1500 }), fc.constantFrom(0, 40, 80, 100)),
    op: opArb,
  })
  // An op on a row the list doesn't have is out of contract.
  // A row past the end is in contract only as a stale ref reporting a size.
  .filter((h) =>
    h.op.kind === 'scroll'
      ? true
      : h.op.kind === 'resize'
        ? h.op.index <= h.count
        : h.op.index < h.count,
  )
const base = {
  dynamic: false,
  count: 20,
  itemSize: 20,
  estimate: null,
  raw: Array.from({ length: MAX }, () => 0),
  overscan: 1,
  height: 100,
  pad: 0,
  margin: null,
  scroll: 100,
}
const constructed = [
  {
    name: 'a view starting exactly on a row',
    enters: [],
    build: (): History => ({ ...base, op: { kind: 'scroll' } }),
  },
  {
    name: 'a list below its margin, scrolled to the middle',
    enters: ['aligned center'],
    build: (): History => ({
      ...base,
      pad: 12,
      margin: 50,
      op: { kind: 'scrollTo', index: 10, align: 'center' },
    }),
  },
  {
    // Rows 0–5 measured 60, row 2 grows to 80 while the view is past it.
    name: 'a measured row above the view grows',
    enters: ['resized above'],
    build: (): History => ({
      ...base,
      dynamic: true,
      raw: Array.from({ length: MAX }, (_, i) => (i < 6 ? 60 : 0)),
      scroll: 250,
      op: { kind: 'resize', index: 2, raw: 80 },
    }),
  },
  {
    name: 'a list scrolled past its end',
    enters: ['none in view'],
    build: (): History => ({ ...base, count: 3, scroll: 400, op: { kind: 'scroll' } }),
  },
  {
    name: 'a row far below, to the top',
    enters: ['aligned start'],
    build: (): History => ({ ...base, op: { kind: 'scrollTo', index: 15, align: 'start' } }),
  },
  {
    name: 'a fractional row, to the bottom',
    enters: ['aligned end'],
    build: (): History => ({
      ...base,
      itemSize: 33.5,
      pad: 12,
      op: { kind: 'scrollTo', index: 12, align: 'end' },
    }),
  },
  {
    name: 'a row in view grows',
    enters: ['resized below'],
    build: (): History => ({
      ...base,
      dynamic: true,
      raw: Array.from({ length: MAX }, () => 25),
      scroll: 100,
      op: { kind: 'resize', index: 5, raw: 60 },
    }),
  },
  {
    name: 'a list just below the view, within overscan',
    enters: ['none in view'],
    build: (): History => ({
      ...base,
      overscan: 2,
      height: 30,
      margin: 50,
      scroll: 0,
      op: { kind: 'scroll' },
    }),
  },
  {
    name: 'a measured list just past its end',
    enters: ['none in view'],
    build: (): History => ({
      ...base,
      dynamic: true,
      count: 3,
      overscan: 2,
      raw: Array.from({ length: MAX }, () => 25),
      scroll: 80,
      op: { kind: 'scroll' },
    }),
  },
  {
    // Row 2 starts exactly at the view's top: it is the anchor, so the scroll stays.
    name: 'the top row grows',
    enters: ['resized below'],
    build: (): History => ({
      ...base,
      dynamic: true,
      raw: Array.from({ length: MAX }, () => 25),
      scroll: 50,
      op: { kind: 'resize', index: 2, raw: 60 },
    }),
  },
  {
    name: 'a stale row past the end reports a size',
    enters: ['stale row'],
    build: (): History => ({
      ...base,
      dynamic: true,
      count: 4,
      raw: Array.from({ length: MAX }, () => 25),
      scroll: 150,
      op: { kind: 'resize', index: 4, raw: 60 },
    }),
  },
  {
    name: 'a row already in view, nearest',
    enters: ['aligned nearest'],
    build: (): History => ({ ...base, op: { kind: 'scrollTo', index: 6, align: 'nearest' } }),
  },
]
const histories = {
  arbitrary,
  states: [
    'aligned nearest',
    'aligned start',
    'aligned end',
    'aligned center',
    'resized above',
    'resized below',
    'none in view',
    'stale row',
  ],
  runs: 500,
  fixedSeeds: [20261204],
  constructed,
}
const reached = (_p: Plan, _t: unknown, e: Expected) => e.states

// --- The laws. -------------------------------------------------------------------------------------

type Read = Window & { total: number }
function windowCheck(p: Plan, o: Owed, read: unknown, at: string) {
  if (!read || typeof read !== 'object' || 'threw' in read)
    return violation(at, `useVirtualizer threw: ${JSON.stringify(read)}`, 'window')
  const w = read as Read
  const problem = windowProblem(p, o, w)
  if (problem) return violation(at, problem, 'window')
  if (w.total !== o.offsets.at(-1))
    return violation(at, `totalSize ${w.total}, owed ${o.offsets.at(-1)}`, 'window')
  return null
}

const authority =
  'useVirtualizer.ts: `items` "the currently rendered window (visible rows + overscan on both sides)"; "Wholly below the view: only the rows within `overscan` of it"; VirtualRow `start`/`size` "this row\'s own resolved height"; `totalSize` "Total height of all `count` rows"; `scrollMargin` and the box\'s top padding counted; dynamic heights "Rounded".'

oracleProperty({
  id: 'virtual-window',
  law: {
    statement:
      'For every count, fixed or measured sizes, overscan, box, padding, margin and scroll position, the rendered rows are one run holding every row in view and overscan rows each side (one more at the far end allowed), or with none in view only rows within overscan of it; each row sits at its offset with its height, and totalSize is the sum.',
    authority,
    limits: 'No listEl; keepFocused off; up to 30 rows; scrollTop not clamped at the far end.',
  },
  owns: ['src/composables/useVirtualizer.ts#useVirtualizer'],
  histories,
  resolve: (h: History) => h,
  model,
  reached,
  driver,
  check: (p, obs, e) =>
    windowCheck(p, e.before, seen(obs, 'before'), 'before') ??
    windowCheck({ ...p, raw: e.rawAfter }, e.after, seen(obs, 'after'), 'after') ??
    pass,
  calibrations: [
    {
      name: 'overscan left off the top',
      law: 'window',
      history: { constructed: 'a view starting exactly on a row' },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'before'
            ? {
                ...o,
                value: {
                  ...(o.value as Read),
                  indices: (o.value as Read).indices.slice(1),
                  starts: (o.value as Read).starts.slice(1),
                  sizes: (o.value as Read).sizes.slice(1),
                },
              }
            : o,
        ),
    },
  ],
})

oracleProperty({
  id: 'virtual-scroll',
  law: {
    statement:
      'scrollToIndex(i, align) leaves scrollTop with row i at the top (start), bottom (end) or middle (center) of the box, counting padding and margin, never below 0; nearest leaves a fully visible row where it is and otherwise scrolls the least. A measured row above the view that changes size moves scrollTop by the change, so the rows below it keep their place on screen.',
    authority:
      "useVirtualizer.ts: scrollToIndex \"Scrolls so row `index` is visible per `align` (default 'nearest' — what keyboard nav wants: never move a row that's already visible). Counts the box's top padding and `scrollMargin`\"; \"A row above the view changing size would shift what's on screen: the scroll follows it.\"",
    limits: 'Indexes within the list; no listEl; up to 30 rows.',
  },
  owns: ['src/composables/useVirtualizer.ts#useVirtualizer'],
  histories,
  resolve: (h: History) => h,
  model,
  reached,
  driver,
  check: (_p, obs, e) =>
    differs('scrollTop', 'scroll', seen(obs, 'scrollTop'), e.scrollAfter) ?? pass,
  calibrations: [
    {
      name: 'the scroll left where it was',
      law: 'scroll',
      history: { constructed: 'a measured row above the view grows' },
      corrupt: (trace) =>
        trace.map((o) => (o.checkpoint === 'scrollTop' ? { ...o, value: 250 } : o)),
    },
  ],
})
