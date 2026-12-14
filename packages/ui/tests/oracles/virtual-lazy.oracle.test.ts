/**
 * This oracle owns the lazy virtualizer's promises: until the real one has loaded, the rows are an
 * estimate over the current view; it loads only once the list wants it; once it has, the list is
 * the real virtualizer's, and the last `scrollToIndex` made while it loaded is carried out. It owns
 * `src/composables/lazyVirtualizer.ts`.
 *
 * ```ts
 * const v = useLazyVirtualizer({ containerEl, count: 1000, itemSize: 20 }, () => long.value)
 * v.items          // before it loads → rows over the view at 20px each
 * v.scrollToIndex(500, 'start')  // before it loads → done once it has
 * ```
 *
 * The edges are where it goes wrong: a list scrolled while the module is still on its way, several
 * scroll requests before it lands, a list that never wants it, and a list of no rows.
 *
 * For every count, size, overscan, view and scroll: before loading, the rows are one run holding
 * every row in the box's view at the estimated size plus overscan each side (one more at the far end
 * allowed), each at `index × size`, and `totalSize` is `count × size`; a list that never wants the
 * virtualizer never loads it; once loaded, `items` and `totalSize` are those of `useVirtualizer` on
 * the same box, and the scroll is where the last `scrollToIndex` asked.
 *
 * The model computes the estimate itself; for the loaded list the reference is `useVirtualizer`
 * itself (its own oracle, virtual-window, holds it to its docs). The driver loads a fresh copy of the
 * module each run against a fake scroll box with `window` defined, as in a browser.
 *
 * Limits: no padding or `scrollMargin` (the estimate reads the box from its top); measuring before
 * load is dropped by design; up to 30 rows.
 */
import fc from 'fast-check'
import { vi } from 'vitest'
import { effectScope, nextTick, shallowRef } from 'vue'
import { differs, oracleProperty, pass, violation } from '@tanstack/oracles'
import type { ScrollAlign, UseVirtualizerOptions } from '../../src/composables/useVirtualizer'

const ALIGNS = ['nearest', 'start', 'end', 'center'] as const
interface History {
  dynamic: boolean
  count: number
  itemSize: number | null
  estimate: number | null
  overscan: number | null
  height: number
  scroll: number
  /** Scrolled again while the module is on its way, or not. */
  scrollAgain: number | null
  calls: { index: number; align: ScrollAlign }[]
  wanted: 'never' | 'at once' | 'later'
}
type Plan = History

// --- The model. ------------------------------------------------------------------------------------

const sizeOf = (p: Plan) => (p.dynamic ? (p.estimate ?? 40) : (p.itemSize ?? 36))
interface Rows {
  indices: number[]
  starts: number[]
  sizes: number[]
  total: number
}
function estimateProblem(p: Plan, scrollTop: number, r: Rows): string | null {
  const s = sizeOf(p)
  const over = p.overscan ?? 8
  if (r.total !== p.count * s) return `totalSize ${r.total}, owed ${p.count * s}`
  const inView = Array.from({ length: p.count }, (_, i) => i).filter(
    (i) => i * s < scrollTop + p.height && (i + 1) * s > scrollTop,
  )
  const { indices } = r
  for (let k = 1; k < indices.length; k++)
    if (indices[k] !== indices[k - 1]! + 1) return `rows ${indices.join(',')} are not one run`
  if (inView.length) {
    const lo = Math.max(0, inView[0]! - over)
    const hi = Math.min(p.count - 1, inView.at(-1)! + over)
    if (
      !indices.length ||
      indices[0] !== lo ||
      indices.at(-1)! < hi ||
      indices.at(-1)! > Math.min(p.count - 1, hi + 1)
    )
      return `rows ${indices.join(',')} over a view of ${inView[0]}–${inView.at(-1)}, owed ${lo}–${hi}`
  }
  for (let k = 0; k < indices.length; k++)
    if (r.starts[k] !== indices[k]! * s || r.sizes[k] !== s)
      return `row ${indices[k]} at ${r.starts[k]} size ${r.sizes[k]}, owed ${indices[k]! * s} size ${s}`
  return null
}
interface Expected {
  loads: boolean
  states: string[]
}
function model(p: Plan): Expected {
  return {
    loads: p.wanted !== 'never',
    states: [
      ...(p.wanted === 'never' ? ['never wanted'] : []),
      ...(p.wanted === 'later' ? ['wanted later'] : []),
      ...(p.scrollAgain !== null ? ['scrolled while loading'] : []),
      ...(p.calls.length > 1 ? ['several scroll requests'] : []),
    ],
  }
}

// --- The driver. -----------------------------------------------------------------------------------

function fakeBox(height: number) {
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
      clientHeight: height,
      clientTop: 0,
      addEventListener: (type: string, fn: () => void) => type === 'scroll' && listeners.push(fn),
      removeEventListener: (type: string, fn: () => void) => {
        const at = listeners.indexOf(fn)
        if (type === 'scroll' && at !== -1) listeners.splice(at, 1)
      },
      contains: () => false,
      querySelector: () => null,
      getBoundingClientRect: () => ({ top: 0 }),
      style: { paddingTop: '0px' },
    },
    scrollTo(v: number) {
      top = Math.max(0, v)
      for (const fn of listeners.slice()) fn()
    },
  }
}
const optionsOf = (p: Plan, box: unknown): UseVirtualizerOptions => ({
  containerEl: shallowRef(box as HTMLElement),
  count: p.count,
  keepFocused: false,
  ...(p.overscan !== null ? { overscan: p.overscan } : {}),
  ...(p.dynamic
    ? { dynamic: true, ...(p.estimate !== null ? { estimateSize: p.estimate } : {}) }
    : p.itemSize !== null
      ? { itemSize: p.itemSize }
      : {}),
})
type Readable = {
  items: { value: { index: number; start: number; size: number }[] }
  totalSize: { value: number }
}
const read = (v: Readable): Rows => ({
  indices: v.items.value.map((r) => r.index),
  starts: v.items.value.map((r) => r.start),
  sizes: v.items.value.map((r) => r.size),
  total: v.totalSize.value,
})
const attempt = async <R>(run: () => R | Promise<R>): Promise<R | { threw: string }> => {
  try {
    return await run()
  } catch (error) {
    return { threw: String(error) }
  }
}
const pause = () => new Promise((resolve) => setTimeout(resolve, 5))

async function driver(p: Plan, observe: (checkpoint: string, value: unknown) => void) {
  const g = globalThis as Record<string, unknown>
  const saved = { window: g.window, getComputedStyle: g.getComputedStyle }
  g.window = globalThis
  g.getComputedStyle = (el: { style: unknown }) => el.style
  const scopes = [effectScope(), effectScope()]
  try {
    vi.resetModules()
    const { useLazyVirtualizer } = await import('../../src/composables/lazyVirtualizer')
    const { box, scrollTo } = fakeBox(p.height)
    const wanted = shallowRef(p.wanted === 'at once')
    scrollTo(p.scroll)
    const v = scopes[0]!.run(() => useLazyVirtualizer(optionsOf(p, box), () => wanted.value))!
    observe('before', await attempt(() => read(v)))
    if (p.scrollAgain !== null) {
      scrollTo(p.scrollAgain)
      observe('scrolled', await attempt(() => read(v)))
    }
    // Before it loads, a row ref is a function that does nothing.
    observe('early ref', await attempt(() => typeof v.measureRow(0)))
    for (const call of p.calls) v.scrollToIndex(call.index, call.align)
    if (p.wanted === 'later') wanted.value = true
    for (let i = 0; i < 200 && !v.ready.value; i++) await pause()
    if (p.wanted === 'never') for (let i = 0; i < 4; i++) await pause()
    await nextTick()
    await nextTick()
    observe('ready', v.ready.value)
    // Measured through the lazy one once loaded: the real one sees it.
    const el = { getBoundingClientRect: () => ({ height: 57 }) } as unknown as HTMLElement
    if (p.count > 0) v.measureRow(0, el)
    await nextTick()
    observe('after', await attempt(() => read(v)))
    observe('scrollTop', box.scrollTop)
    // The reference: the real virtualizer on a box scrolled the same way, sent the last request.
    const { useVirtualizer } = await import('../../src/composables/useVirtualizer')
    const twin = fakeBox(p.height)
    twin.scrollTo(p.scrollAgain ?? p.scroll)
    const ref = scopes[1]!.run(() => useVirtualizer(optionsOf(p, twin.box)))!
    const last = p.calls.at(-1)
    if (last && p.wanted !== 'never') ref.scrollToIndex(last.index, last.align)
    if (p.count > 0 && p.wanted !== 'never') ref.measureRow(0, el)
    await nextTick()
    observe('reference', { rows: read(ref), scrollTop: twin.box.scrollTop })
  } finally {
    for (const scope of scopes) scope.stop()
    g.window = saved.window
    g.getComputedStyle = saved.getComputedStyle
  }
}
const seen = (obs: readonly { checkpoint: string; value: unknown }[], at: string) =>
  obs.find((o) => o.checkpoint === at)?.value

// --- Histories. ------------------------------------------------------------------------------------

const MAX = 30
const arbitrary: fc.Arbitrary<History> = fc
  .record({
    dynamic: fc.boolean(),
    count: fc.nat({ max: MAX }),
    itemSize: fc.constantFrom(null, 20, 33.5),
    estimate: fc.constantFrom(null, 30),
    overscan: fc.constantFrom(null, 0, 2),
    height: fc.integer({ min: 1, max: 200 }),
    scroll: fc.nat({ max: 1200 }),
    scrollAgain: fc.option(fc.nat({ max: 1200 })),
    calls: fc.array(
      fc.record({ index: fc.nat({ max: MAX - 1 }), align: fc.constantFrom(...ALIGNS) }),
      { maxLength: 2 },
    ),
    wanted: fc.constantFrom('never' as const, 'at once' as const, 'later' as const),
  })
  .filter((h) => h.calls.every((c) => c.index < h.count))
const base: History = {
  dynamic: false,
  count: 30,
  itemSize: 20,
  estimate: null,
  overscan: 2,
  height: 100,
  scroll: 0,
  scrollAgain: null,
  calls: [],
  wanted: 'at once',
}
const constructed = [
  {
    // At the top, then scrolled to 400 while the module is on its way: rows 18–26 are owed.
    name: 'a list scrolled while loading',
    enters: ['scrolled while loading', 'wanted later'],
    build: (): History => ({ ...base, scrollAgain: 400, wanted: 'later' }),
  },
  {
    name: 'two scroll requests before it lands',
    enters: ['several scroll requests'],
    build: (): History => ({
      ...base,
      calls: [
        { index: 25, align: 'start' },
        { index: 12, align: 'center' },
      ],
    }),
  },
  {
    name: 'a list that never wants it',
    enters: ['never wanted'],
    build: (): History => ({ ...base, wanted: 'never', scroll: 200 }),
  },
]
const histories = {
  arbitrary,
  states: ['never wanted', 'wanted later', 'scrolled while loading', 'several scroll requests'],
  runs: 120,
  fixedSeeds: [20261204],
  constructed,
}
const reached = (_p: Plan, _t: unknown, e: Expected) => e.states
const shared = { histories, resolve: (h: History) => h, model, reached, driver }

// --- The laws. -------------------------------------------------------------------------------------

function estimateCheck(p: Plan, value: unknown, scrollTop: number, at: string) {
  if (!value || typeof value !== 'object' || 'threw' in value)
    return violation(at, `threw: ${JSON.stringify(value)}`, 'estimate')
  const problem = estimateProblem(p, scrollTop, value as Rows)
  return problem ? violation(at, problem, 'estimate') : null
}

oracleProperty({
  id: 'virtual-lazy-estimate',
  law: {
    statement:
      "For every count, size, overscan, view and scroll, until the virtualizer has loaded the rows are one run holding every row in the box's current view at the estimated size and overscan rows each side (one more at the far end allowed), each at index × size, and totalSize is count × size.",
    authority:
      'lazyVirtualizer.ts: "Until it arrives, rows are estimated over the current view"; `ready` "until then `items` is an estimate over the current view"; useVirtualizer.ts `items` "visible rows + overscan on both sides".',
    limits: 'No padding or scrollMargin; up to 30 rows.',
  },
  owns: ['src/composables/lazyVirtualizer.ts#useLazyVirtualizer'],
  ...shared,
  check: (p, obs) =>
    estimateCheck(p, seen(obs, 'before'), p.scroll, 'before') ??
    (p.scrollAgain !== null
      ? estimateCheck(p, seen(obs, 'scrolled'), p.scrollAgain, 'scrolled')
      : null) ??
    (p.wanted === 'never'
      ? estimateCheck(p, seen(obs, 'after'), p.scrollAgain ?? p.scroll, 'after')
      : null) ??
    pass,
  calibrations: [
    {
      name: 'the rows of the first view kept',
      law: 'estimate',
      history: { constructed: 'a list that never wants it' },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'after'
            ? { ...o, value: { indices: [0, 1], starts: [0, 20], sizes: [20, 20], total: 600 } }
            : o,
        ),
    },
  ],
})

oracleProperty({
  id: 'virtual-lazy-handover',
  law: {
    statement:
      'For every list, the virtualizer loads exactly when the list wants it; once loaded, items and totalSize are those of useVirtualizer on the same box, and the scroll is where the last scrollToIndex made while loading asked.',
    authority:
      'lazyVirtualizer.ts: "`useVirtualizer` for a spacer-row list, fetched the first time `wanted()` is true"; "the last `scrollToIndex` is replayed once it lands".',
    limits: 'Measuring before load is dropped; up to 30 rows.',
  },
  owns: ['src/composables/lazyVirtualizer.ts#useLazyVirtualizer'],
  ...shared,
  check: (p, obs, e) => {
    const loaded =
      differs('early ref', 'handover', seen(obs, 'early ref'), 'function') ??
      differs('ready', 'handover', seen(obs, 'ready'), e.loads)
    if (loaded || !e.loads) return loaded ?? pass
    const ref = seen(obs, 'reference') as { rows: Rows; scrollTop: number }
    return (
      differs('after', 'handover', seen(obs, 'after'), ref.rows) ??
      differs('scrollTop', 'handover', seen(obs, 'scrollTop'), ref.scrollTop) ??
      pass
    )
  },
  calibrations: [
    {
      name: 'the first request carried out, not the last',
      law: 'handover',
      history: { constructed: 'two scroll requests before it lands' },
      corrupt: (trace) =>
        trace.map((o) => (o.checkpoint === 'scrollTop' ? { ...o, value: 500 } : o)),
    },
  ],
})
