/**
 * This oracle owns a large Tree's flat list: the rows it lays out with their level and place among
 * their siblings, the rows it renders as the list scrolls, the folders it pins, where it scrolls a
 * row to, and when a folding folder lets its rows go. It owns `src/composables/treeFlatten.ts` and
 * `src/composables/useVirtualTree.ts`, which Tree reads past 500 visible rows.
 *
 * ```ts
 * flattenTree(items, shown, open)  // → depth first, aria-level/setsize/posinset per row
 * useVirtualTree({ rows, rowsEl, sticky: () => true, maxStickyDepth: 5, ... }).window
 * scrollToIndex(40)                // → row 40 just below the folders pinned above it
 * ```
 *
 * The edges are where it goes wrong: a row deeper than the pinned stack can show, a folder whose
 * subtree ends right under the stack, a list that starts below a header in its scroll box, and a
 * folder folded while one around or inside it is still folding.
 *
 * For every tree, filter and set of open folders, the rows are the shown nodes depth first, each
 * with its level, how many of its siblings show and its place among them, and a folder's rows
 * follow it only while it's open. For every flat list, row size, gap, view and scroll: the rendered
 * rows are every row within six rows of the view (one more at the far end allowed) plus the kept
 * row, each at `index × pitch`; the spacer is the list's height; with sticky on, each scrolled-past
 * folder down the row under the stack is pinned, up to `maxStickyDepth`, pushed up by the end of
 * its subtree; `scrollToIndex` moves the least that shows the row below the rows pinned above it;
 * a folder folding shut lets its rows go once, when it has folded or when a fold around or inside
 * it starts, and a folder folding open never does.
 *
 * The model works on depths and its own parent and subtree tables; it never calls production. The
 * driver runs the composable in an effect scope against a fake scroll box (`getComputedStyle`, a
 * header above the rows, a first row to measure) and a frame clock it steps by hand.
 *
 * Limits: no fold in flight while the window is read (a fold's geometry is painted onto DOM rows);
 * the page itself never scrolls; `scrollTop` is clamped at 0 only; up to 40 rows, 7 levels deep.
 */
import fc from 'fast-check'
import { effectScope, nextTick } from 'vue'
import { differs, oracleProperty, pass, violation } from '@tanstack/oracles'
import { flattenTree } from '../../src/composables/treeFlatten'
import { useVirtualTree } from '../../src/composables/useVirtualTree'

const MAX = 40
const OVERSCAN = 6
type Op =
  | { kind: 'none' }
  | { kind: 'scrollTo'; index: number }
  | { kind: 'fold'; folds: { index: number; open: boolean }[]; finish: boolean }
interface History {
  steps: number[]
  rowH: number
  gap: number
  height: number
  offset: number
  scroll: number
  sticky: boolean
  maxSticky: number
  keep: number | null
  /** Flattening: which nodes a filter keeps and which folders are open. */
  hidden: boolean[]
  open: boolean[]
  op: Op
}
interface Plan extends History {
  depths: number[]
}

// --- The model. ------------------------------------------------------------------------------------

function resolve(h: History): Plan {
  const depths: number[] = []
  h.steps.forEach((draw, i) => depths.push(i === 0 ? 0 : Math.min(draw, depths[i - 1]! + 1)))
  return { ...h, depths }
}
function tables(depths: number[]) {
  const n = depths.length
  const parent = depths.map((d, i) => {
    for (let j = i - 1; j >= 0; j--) if (depths[j]! < d) return j
    return -1
  })
  const end = depths.map((d, i) => {
    let j = i
    while (j + 1 < n && depths[j + 1]! > d) j++
    return j
  })
  return { parent, end }
}
interface Pin {
  index: number
  top: number
}
interface Expected {
  window: { lo: number; hi: number } | null
  spacer: number
  pinned: Pin[]
  scrollTop: number
  closing: number[]
  closed: number[]
  flat: {
    value: number
    node: number
    level: number
    parent: number | null
    folder: boolean
    setSize: number
    posInSet: number
  }[]
  states: string[]
}
function pinsAt(p: Plan, top: number): Pin[] {
  if (!p.sticky) return []
  const { parent, end } = tables(p.depths)
  const pitch = p.rowH + p.gap
  const out: Pin[] = []
  for (let d = 0; d < p.maxSticky; d++) {
    const under = Math.floor((top + d * pitch) / pitch)
    if (under < 0 || under >= p.depths.length) break
    let a = under
    while (a !== -1 && p.depths[a]! > d) a = parent[a]!
    if (a === -1 || a === under || p.depths[a] !== d) break
    out.push({ index: a, top: Math.min(d * pitch, (end[a]! + 1) * pitch - p.gap - top - p.rowH) })
  }
  return out
}
function windowAt(p: Plan, top: number, bottom: number) {
  const pitch = p.rowH + p.gap
  const n = p.depths.length
  // Rows within six rows of the view.
  const owed = Array.from({ length: n }, (_, i) => i).filter(
    (i) => i * pitch < bottom + OVERSCAN * pitch && (i + 1) * pitch > top - OVERSCAN * pitch,
  )
  return owed.length ? { lo: owed[0]!, hi: owed.at(-1)! } : null
}
function flatModel(p: Plan) {
  // The flat list of the same tree under a filter and open folders, from depths.
  const { parent } = tables(p.depths)
  const n = p.depths.length
  const kids = (k: number) => Array.from({ length: n }, (_, i) => i).filter((i) => parent[i] === k)
  const out: Expected['flat'] = []
  const go = (k: number, level: number) => {
    const shown = kids(k).filter((i) => !p.hidden[i])
    shown.forEach((i, at) => {
      out.push({
        value: i,
        node: i,
        level,
        parent: k === -1 ? null : k,
        folder: kids(i).length > 0,
        setSize: shown.length,
        posInSet: at + 1,
      })
      if (kids(i).length && p.open[i]) go(i, level + 1)
    })
  }
  go(-1, 1)
  return out
}
function model(p: Plan): Expected {
  const pitch = p.rowH + p.gap
  const n = p.depths.length
  const { end } = tables(p.depths)
  let top = p.scroll - p.offset
  const states: string[] = []
  let scrollTop = p.scroll
  if (p.op.kind === 'scrollTo') {
    const i = p.op.index
    const pins = p.sticky ? Math.min(p.depths[i]!, p.maxSticky) * pitch : 0
    const rowTop = i * pitch
    const rowBottom = rowTop + p.rowH
    const delta =
      rowTop < top + pins
        ? rowTop - top - pins
        : rowBottom > top + p.height
          ? rowBottom - top - p.height
          : 0
    scrollTop = Math.max(0, p.scroll + delta)
    top = scrollTop - p.offset
    if (p.sticky && p.depths[i]! > p.maxSticky) states.push('deeper than the stack')
    states.push('scrolled to a row')
  }
  const closed: number[] = []
  const folding = new Map<number, boolean>()
  if (p.op.kind === 'fold') {
    for (const f of p.op.folds) {
      if (folding.has(f.index)) {
        folding.set(f.index, f.open)
        continue
      }
      for (const [y, open] of folding) {
        const nested = (y < f.index && end[y]! >= f.index) || (f.index < y && end[f.index]! >= y)
        if (!nested) continue
        folding.delete(y)
        if (!open) closed.push(y)
        states.push('fold around a fold')
      }
      folding.set(f.index, f.open)
    }
    states.push(p.op.finish ? 'finished at once' : 'folded by frames')
  }
  const closing = [...folding].filter(([, open]) => !open).map(([v]) => v)
  for (const v of closing) closed.push(v)
  if (p.hidden.some((h, i) => h && i < n)) states.push('filtered')
  if (pinsAt(p, top).length) states.push('pinned')
  return {
    window: windowAt(p, top, top + p.height),
    spacer: Math.max(0, n * pitch - p.gap),
    pinned: pinsAt(p, top),
    scrollTop,
    closing: closing.sort((a, b) => a - b),
    closed: closed.sort((a, b) => a - b),
    flat: flatModel(p),
    states,
  }
}

// --- The driver. -----------------------------------------------------------------------------------

type Row = { value: number; depth: number }
interface FlatNode {
  value: number
  children?: FlatNode[]
}
function nodesOf(p: Plan): FlatNode[] {
  const { parent } = tables(p.depths)
  const nodes: FlatNode[] = p.depths.map((_, i) => ({ value: i }))
  const top: FlatNode[] = []
  parent.forEach((k, i) => (k === -1 ? top : (nodes[k]!.children ??= [])).push(nodes[i]!))
  return top
}
const attempt = <R>(run: () => R): R | { threw: string } => {
  try {
    return run()
  } catch (error) {
    return { threw: String(error) }
  }
}
async function driver(p: Plan, observe: (checkpoint: string, value: unknown) => void) {
  observe(
    'flat',
    attempt(() =>
      flattenTree(
        nodesOf(p),
        (n) => !p.hidden[n.value],
        (n) => !!p.open[n.value],
      ).map((r) => ({
        value: r.value,
        node: r.node.value,
        level: r.depth + 1,
        parent: r.parentValue,
        folder: r.hasChildren,
        setSize: r.setSize,
        posInSet: r.posInSet,
      })),
    ),
  )
  const g = globalThis as Record<string, unknown>
  const saved = [
    'document',
    'innerHeight',
    'getComputedStyle',
    'requestAnimationFrame',
    'cancelAnimationFrame',
  ].map((k) => [k, g[k]] as const)
  const frames = new Map<number, (now: number) => void>()
  let nextFrame = 1
  const body = {}
  const scroller = {
    parentElement: body,
    scrollTop: 0,
    clientTop: 0,
    clientHeight: p.height,
    scrollHeight: 1e6,
    getBoundingClientRect: () => ({ top: 0 }),
    style: { overflowY: 'auto', overflowX: 'hidden' },
  }
  const block = {
    parentElement: scroller,
    children: [],
    getBoundingClientRect: () => ({ top: p.offset - scroller.scrollTop }),
    querySelector: () => ({ offsetHeight: p.rowH }),
    style: { rowGap: `${p.gap}px` },
  }
  g.document = { body }
  g.innerHeight = 1e6
  g.getComputedStyle = (el: { style: unknown }) => el.style
  g.requestAnimationFrame = (fn: (now: number) => void) => (frames.set(nextFrame, fn), nextFrame++)
  g.cancelAnimationFrame = (id: number) => frames.delete(id)
  scroller.scrollTop = p.scroll
  const rows: Row[] = p.depths.map((depth, value) => ({ value, depth }))
  const closed: number[] = []
  const scope = effectScope()
  try {
    const v = scope.run(() =>
      useVirtualTree<Row>({
        rowsEl: () => block as unknown as HTMLElement,
        rows: () => rows,
        enabled: () => true,
        sticky: () => p.sticky,
        maxStickyDepth: p.maxSticky,
        keep: () => p.keep,
        onClosed: (value) => closed.push(value as number),
      }),
    )!
    for (let i = 0; i < 4; i++) await nextTick()
    const op = p.op
    if (op.kind === 'scrollTo') attempt(() => v.scrollToIndex(op.index))
    if (op.kind === 'fold') {
      for (const f of op.folds) attempt(() => v.fold(f.index, f.open))
      observe(
        'closing',
        p.depths.map((_, i) => i).filter((i) => v.isClosing(i)),
      )
      if (op.finish) attempt(() => v.finishAll())
      for (let k = 0; k < 2000 && frames.size; k++) {
        const [[id, fn]] = [...frames]
        frames.delete(id!)
        attempt(() => fn!(performance.now() + 16 * (k + 1)))
      }
      observe(
        'closed',
        [...closed].sort((a, b) => a - b),
      )
    }
    for (let i = 0; i < 4; i++) await nextTick()
    observe('scrollTop', scroller.scrollTop)
    observe(
      'window',
      attempt(() => v.window.value.map((e) => ({ index: e.index, y: e.y }))),
    )
    observe(
      'spacer',
      attempt(() => v.spacerStyle.value.blockSize),
    )
    observe(
      'pinned',
      attempt(() => v.pinned.value.map((e) => ({ index: e.index, top: e.top }))),
    )
  } finally {
    scope.stop()
    for (const [k, value] of saved) g[k] = value
  }
}
const seen = (obs: readonly { checkpoint: string; value: unknown }[], at: string) =>
  obs.find((o) => o.checkpoint === at)?.value

// --- Histories. ------------------------------------------------------------------------------------

const bools = fc.array(fc.boolean(), { minLength: MAX, maxLength: MAX })
const opArb: fc.Arbitrary<Op> = fc.oneof(
  fc.record({ kind: fc.constant('none' as const) }),
  fc.record({ kind: fc.constant('scrollTo' as const), index: fc.nat({ max: MAX - 1 }) }),
  fc.record({
    kind: fc.constant('fold' as const),
    folds: fc.array(fc.record({ index: fc.nat({ max: MAX - 1 }), open: fc.boolean() }), {
      minLength: 1,
      maxLength: 3,
    }),
    finish: fc.boolean(),
  }),
)
const isFolder = (depths: number[], i: number) =>
  i + 1 < depths.length && depths[i + 1]! > depths[i]!
const arbitrary: fc.Arbitrary<History> = fc
  .record({
    steps: fc.array(fc.nat({ max: 7 }), { minLength: 1, maxLength: MAX }),
    rowH: fc.constantFrom(20, 32),
    gap: fc.constantFrom(0, 1, 4),
    height: fc.integer({ min: 40, max: 400 }),
    offset: fc.constantFrom(0, 30),
    scroll: fc.nat({ max: 1500 }),
    sticky: fc.boolean(),
    maxSticky: fc.integer({ min: 1, max: 5 }),
    keep: fc.option(fc.nat({ max: MAX - 1 })),
    hidden: bools,
    open: bools,
    op: opArb,
  })
  // Rows the list has; Tree folds only folders.
  .filter((h) => {
    const { depths } = resolve(h)
    if (h.keep !== null && h.keep >= depths.length) return false
    if (h.op.kind === 'scrollTo') return h.op.index < depths.length
    if (h.op.kind === 'fold') return h.op.folds.every((f) => isFolder(depths, f.index))
    return true
  })
const no = Array.from({ length: MAX }, () => false)
const yes = no.map(() => true)
// One chain of folders seven deep, then leaves: 0 > 1 > … > 7, 8–30 under 7.
const chain = Array.from({ length: 31 }, (_, i) => Math.min(i, 7))
const base: History = {
  steps: chain,
  rowH: 20,
  gap: 1,
  height: 200,
  offset: 0,
  scroll: 0,
  sticky: true,
  maxSticky: 3,
  keep: null,
  hidden: no,
  open: yes,
  op: { kind: 'none' },
}
const constructed = [
  {
    // Row 25 at depth 7, three pinned levels: it lands three rows down, not seven.
    name: 'a row deeper than the pinned stack',
    enters: ['deeper than the stack', 'scrolled to a row', 'pinned'],
    build: (): History => ({ ...base, scroll: 0, op: { kind: 'scrollTo', index: 25 } }),
  },
  {
    // Folder 2 closes, then folder 1 around it starts: 2 lets its rows go at once.
    name: 'a fold around a closing fold',
    enters: ['fold around a fold', 'folded by frames'],
    build: (): History => ({
      ...base,
      op: {
        kind: 'fold',
        folds: [
          { index: 2, open: false },
          { index: 1, open: true },
        ],
        finish: false,
      },
    }),
  },
  {
    name: 'every fold finished at once',
    enters: ['finished at once'],
    build: (): History => ({
      ...base,
      op: { kind: 'fold', folds: [{ index: 4, open: false }], finish: true },
    }),
  },
  {
    // Rows 3, 5 hidden by a filter; folder 6 shut.
    name: 'a filtered tree',
    enters: ['filtered'],
    build: (): History => ({
      ...base,
      steps: [0, 1, 1, 1, 0, 1, 1, 2, 2, 0],
      hidden: no.map((_, i) => i === 3 || i === 5),
      open: yes.map((_, i) => i !== 6),
      scroll: 0,
    }),
  },
]
const histories = {
  arbitrary,
  states: [
    'deeper than the stack',
    'scrolled to a row',
    'pinned',
    'fold around a fold',
    'folded by frames',
    'finished at once',
    'filtered',
  ],
  runs: 200,
  fixedSeeds: [20261204],
  constructed,
}
const reached = (_p: Plan, _t: unknown, e: Expected) => e.states
const shared = { histories, resolve, model, reached, driver }

// --- The laws. -------------------------------------------------------------------------------------

const authority =
  'useVirtualTree.ts: "renders only the ones in view" with "Rows rendered beyond each edge of the box" (OVERSCAN 6); `keep` "A row to keep rendered wherever the list scrolls"; `sticky` "Pins each scrolled-past folder to the top, up to `maxStickyDepth` levels"; pinned: "pushed up by the end of its own subtree, as native sticky rows are"; scrollToIndex: "so row `index` shows below any pinned rows, moving as little as it can"; `onClosed` "A closing folder has folded shut"; fold: "A folder inside or around one already folding finishes that one".'

function windowCheck(p: Plan, e: Expected, value: unknown) {
  if (!Array.isArray(value)) return violation('window', `threw: ${JSON.stringify(value)}`, 'window')
  const pitch = p.rowH + p.gap
  const got = value as { index: number; y: number }[]
  const indices = got.map((r) => r.index)
  for (let k = 1; k < indices.length; k++)
    if (indices[k]! <= indices[k - 1]!)
      return violation('window', `rows ${indices} out of order`, 'window')
  for (const r of got)
    if (r.y !== r.index * pitch) return violation('window', `row ${r.index} at ${r.y}`, 'window')
  const run = indices.filter((i) => i !== p.keep)
  const w = e.window
  const owed = w ? Array.from({ length: w.hi - w.lo + 1 }, (_, k) => w.lo + k) : []
  const extra = run.filter((i) => !owed.includes(i))
  const missing = owed.filter((i) => !indices.includes(i))
  if (missing.length)
    return violation('window', `rows ${missing} in reach are not rendered`, 'window')
  if (extra.length > 1 || (extra.length === 1 && (!w || extra[0] !== w.hi + 1)))
    return violation('window', `rows ${extra} rendered beyond reach`, 'window')
  if (p.keep !== null && !indices.includes(p.keep))
    return violation('window', `kept row ${p.keep} not rendered`, 'window')
  return null
}

oracleProperty({
  id: 'virtual-tree-flatten',
  law: {
    statement:
      "For every tree, filter and set of open folders, the rows are the shown nodes depth first, each with its level, how many of its siblings show and its place among them, and a folder's rows follow it only while it is open.",
    authority:
      'WAI-ARIA APG, tree view: aria-level, aria-setsize and aria-posinset on each treeitem when not all are rendered; Tree.vue: "A folder folding shut in the flat list keeps its rows until it has".',
    limits: 'Up to 40 nodes; a closing folder counts as open here (Tree passes it as open).',
  },
  owns: ['src/composables/treeFlatten.ts#flattenTree'],
  ...shared,
  check: (_p, obs, e) => differs('flat', 'flatten', seen(obs, 'flat'), e.flat) ?? pass,
  calibrations: [
    {
      name: 'setsize counting hidden siblings',
      law: 'flatten',
      history: { constructed: 'a filtered tree' },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'flat'
            ? {
                ...o,
                value: (o.value as { setSize: number }[]).map((r) => ({
                  ...r,
                  setSize: r.setSize + 1,
                })),
              }
            : o,
        ),
    },
  ],
})

oracleProperty({
  id: 'virtual-tree-window',
  law: {
    statement:
      'For every flat list, row size, gap, view and scroll, the rendered rows are every row within six rows of the view (one more at the far end allowed) plus the kept row, each at index × pitch, and the spacer is rows × pitch less one gap; with sticky on, each scrolled-past folder down the row under the stack is pinned, up to maxStickyDepth, at its level or pushed up by the end of its subtree.',
    authority,
    limits: 'No fold in flight; the page never scrolls; up to 40 rows.',
  },
  owns: ['src/composables/useVirtualTree.ts#useVirtualTree'],
  ...shared,
  check: (p, obs, e) =>
    (p.op.kind === 'fold' ? null : windowCheck(p, e, seen(obs, 'window'))) ??
    differs('spacer', 'window', seen(obs, 'spacer'), `${e.spacer}px`) ??
    (p.op.kind === 'fold' ? null : differs('pinned', 'window', seen(obs, 'pinned'), e.pinned)) ??
    pass,
  calibrations: [
    {
      name: 'the pinned folders dropped',
      law: 'window',
      history: { constructed: 'a row deeper than the pinned stack' },
      corrupt: (trace) => trace.map((o) => (o.checkpoint === 'pinned' ? { ...o, value: [] } : o)),
    },
  ],
})

oracleProperty({
  id: 'virtual-tree-scroll',
  law: {
    statement:
      'For every list and row, scrollToIndex moves the least that shows the row whole below the rows pinned above it (its ancestors, up to maxStickyDepth of them) and above the bottom of the view, never past the top.',
    authority,
    limits: 'The scroll box scrolls; scrollTop clamped at 0 only; up to 40 rows.',
  },
  owns: ['src/composables/useVirtualTree.ts#useVirtualTree'],
  ...shared,
  check: (_p, obs, e) =>
    differs('scrollTop', 'scroll', seen(obs, 'scrollTop'), e.scrollTop) ?? pass,
  calibrations: [
    {
      name: 'no scroll at all',
      law: 'scroll',
      history: { constructed: 'a row deeper than the pinned stack' },
      corrupt: (trace) => trace.map((o) => (o.checkpoint === 'scrollTop' ? { ...o, value: 0 } : o)),
    },
  ],
})

oracleProperty({
  id: 'virtual-tree-fold',
  law: {
    statement:
      'For every sequence of folds, a folder folding shut shows as closing and lets its rows go exactly once, when it has folded, when every fold is finished, or when a fold around or inside it starts; a folder folding open never does, and a fold turned around before it lands follows the last call.',
    authority,
    limits: 'Up to three folds; only folders fold; frames stepped by hand.',
  },
  owns: ['src/composables/useVirtualTree.ts#useVirtualTree'],
  ...shared,
  check: (p, obs, e) =>
    p.op.kind !== 'fold'
      ? pass
      : (differs('closing', 'fold', seen(obs, 'closing'), e.closing) ??
        differs('closed', 'fold', seen(obs, 'closed'), e.closed) ??
        pass),
  calibrations: [
    {
      name: 'a closing folder that never lets go',
      law: 'fold',
      history: { constructed: 'every fold finished at once' },
      corrupt: (trace) => trace.map((o) => (o.checkpoint === 'closed' ? { ...o, value: [] } : o)),
    },
  ],
})
