/**
 * This oracle owns the promise that a drop in a filtered Tree lands where the drag showed it, checked
 * on the rows the tree shows after the drop. It drives the pipeline Tree runs on a drop: the shown
 * rows, `excludeSubtree`, `resolveDropPosition`, then Tree's commit. It owns
 * `src/composables/sortableTree.ts#positionAmongShown`.
 *
 * ```ts
 * // Shown: Alpha, Charlie (Bravo is filtered out). Items: Bravo, Alpha, Charlie.
 * // Drag Alpha below Charlie: the drop is slot 1 among the shown siblings.
 * // → Items: Bravo, Charlie, Alpha. Shown: Charlie, Alpha.
 * ```
 *
 * A filter is where it goes wrong. `resolveDropPosition` counts the slot among the rows on screen,
 * and `moveTreeNode` counts it among all the children. With a hidden sibling first, slot 1 is the
 * slot before Charlie, so the drop changes nothing on screen.
 *
 * For every tree, every filter (a node shows when it or a descendant matches), every shown node
 * dragged to any slot at any horizontal offset, the rows shown after the drop are the rows the drag
 * showed: the others in their order, and the dragged node with its shown subtree at the slot, at the
 * depth the drop resolved to ("Hovered slot + horizontal offset -> a concrete parent/index",
 * useSortable.ts; "the node's final slot among its new siblings", moveTreeNode docs).
 *
 * The model inserts the dragged block into the shown rows at the slot and works out the depth from
 * resolveDropPosition's documented bounds: at most one level deeper than the row above, no shallower
 * than the row below. It shares no code with production.
 *
 * Limits: trees of up to eight nodes, all with a children array, every branch expanded as a filter
 * expands it, and the filter held fixed across the drop (Tree then refilters on its own).
 */
import fc from 'fast-check'
import { differs, oracleProperty, pass } from '@tanstack/oracles'
import { positionAmongShown, moveTreeNode } from '../../src/composables/sortableTree'
import { excludeSubtree, resolveDropPosition } from '../../src/composables/useSortable'
import type { FlatSortableRow } from '../../src/composables/useSortable'

const MAX = 8
const INDENT = 24

interface History {
  parents: number[]
  matches: boolean[]
  pick: number
  slot: number
  steps: number
}
interface Plan {
  n: number
  parentOf: (number | null)[]
  shown: Set<number>
  dragged: number
  slot: number
  steps: number
}
type Node = { value: number; children: Node[] }
type Row = [value: number, depth: number]

// --- From a history to a plan. ------------------------------------------------------------------

function resolve(h: History): Plan {
  const n = h.parents.length
  const parentOf = h.parents.map((draw, i) => {
    const p = (draw % (i + 1)) - 1
    return p < 0 ? null : p + 1
  })
  // At least one node matches, so there's always a row to drag.
  const none = !h.matches.slice(0, n).includes(true)
  const matched = h.matches.slice(0, n).map((m, i) => m || (none && i === h.pick % n))
  const shown = new Set<number>()
  matched.forEach((m, i) => {
    for (let k: number | null = i + 1; m && k != null; k = parentOf[k - 1]!) shown.add(k)
  })
  const candidates = [...shown].sort((a, b) => a - b)
  return {
    n,
    parentOf,
    shown,
    dragged: candidates[h.pick % candidates.length]!,
    slot: h.slot,
    steps: h.steps,
  }
}

// --- The model: the shown rows with the dragged block put back at the slot. ----------------------

function shownRows(plan: Plan): Row[] {
  const out: Row[] = []
  const visit = (parent: number | null, depth: number) => {
    plan.parentOf.forEach((p, i) => {
      if (p === parent && plan.shown.has(i + 1)) {
        out.push([i + 1, depth])
        visit(i + 1, depth + 1)
      }
    })
  }
  visit(null, 0)
  return out
}
function model(plan: Plan): { rows: Row[] } {
  const rows = shownRows(plan)
  const start = rows.findIndex(([v]) => v === plan.dragged)
  let end = start + 1
  while (end < rows.length && rows[end]![1] > rows[start]![1]) end++
  const block = rows.slice(start, end)
  const rest = [...rows.slice(0, start), ...rows.slice(end)]
  const slot = plan.slot % (rest.length + 1)
  // Depth: one deeper than the row above at most, the row below's at least.
  const above = rest[slot - 1]
  const below = rest[slot]
  const most = above ? above[1] + 1 : 0
  const least = Math.min(below ? below[1] : 0, most)
  const depth = Math.min(most, Math.max(least, block[0]![1] + plan.steps))
  const moved = block.map(([v, d]): Row => [v, d - block[0]![1] + depth])
  return { rows: [...rest.slice(0, slot), ...moved, ...rest.slice(slot)] }
}

// --- The driver: Tree's pipeline on a drop. ------------------------------------------------------

function build(plan: Plan): Node[] {
  const nodes: Node[] = Array.from({ length: plan.n }, (_, i) => ({ value: i + 1, children: [] }))
  const top: Node[] = []
  plan.parentOf.forEach((p, i) => (p == null ? top : nodes[p - 1]!.children).push(nodes[i]!))
  return top
}
function flatten(
  nodes: readonly Node[],
  shown: Set<number>,
  depth = 0,
  parentValue: number | null = null,
): FlatSortableRow[] {
  return nodes.flatMap((node) =>
    shown.has(node.value)
      ? [
          { value: node.value, depth, parentValue },
          ...flatten(node.children, shown, depth + 1, node.value),
        ]
      : [],
  )
}
const attempt = <R>(run: () => R): R | { threw: string } => {
  try {
    return run()
  } catch (error) {
    return { threw: String(error) }
  }
}
function driver(plan: Plan, observe: (checkpoint: string, value: unknown) => void) {
  const tree = build(plan)
  const shown = (node: Node) => plan.shown.has(node.value)
  const result = attempt(() => {
    const before = flatten(tree, plan.shown)
    const source = before.find((r) => r.value === plan.dragged)!
    const { rows } = excludeSubtree(before, plan.dragged)
    const to = resolveDropPosition({
      rows,
      insertionIndex: plan.slot % (rows.length + 1),
      offsetX: plan.steps * INDENT,
      indentWidth: INDENT,
      sourceDepth: source.depth,
      nested: true,
    })
    // Tree's commit.
    return moveTreeNode(tree, plan.dragged, positionAmongShown(tree, plan.dragged, to, shown))
  })
  observe('returned', result)
  observe(
    'rows',
    attempt(() => flatten(tree, plan.shown).map((r): Row => [r.value as number, r.depth])),
  )
}
const seen = (obs: readonly { checkpoint: string; value: unknown }[], at: string) =>
  obs.find((o) => o.checkpoint === at)?.value

// --- Histories. ---------------------------------------------------------------------------------

const arbitrary: fc.Arbitrary<History> = fc.record({
  parents: fc.array(fc.nat({ max: 63 }), { minLength: 1, maxLength: MAX }),
  matches: fc.array(fc.boolean(), { minLength: MAX, maxLength: MAX }),
  pick: fc.nat({ max: 63 }),
  slot: fc.nat({ max: 63 }),
  steps: fc.integer({ min: -3, max: 3 }),
})
// A full matches list, for a constructed history.
const only = (...m: boolean[]) => [...m, ...Array.from({ length: MAX - m.length }, () => false)]
const hidden = (plan: Plan) => plan.n > plan.shown.size
const constructed = [
  {
    // Bravo (1, hidden), Alpha (2), Charlie (3) at the top; Alpha dragged below Charlie.
    name: 'a drag past the last shown sibling, a hidden one first',
    enters: ['filtered', 'moved down'],
    build: (): History => ({
      parents: [0, 0, 0],
      matches: only(false, true, true),
      pick: 0,
      slot: 1,
      steps: 0,
    }),
  },
  {
    // Folder 1 holds 2, 3 (hidden), 4 and 5 (hidden); 2 dragged below 4.
    name: 'a drag inside a folder with a hidden child between',
    enters: ['filtered', 'moved down'],
    build: (): History => ({
      parents: [0, 1, 1, 1, 1],
      matches: only(true, true, false, true, false),
      pick: 1,
      slot: 2,
      steps: 0,
    }),
  },
  {
    name: 'a drag to the top, past a hidden first sibling',
    enters: ['filtered', 'moved up'],
    build: (): History => ({
      parents: [0, 0, 0, 0],
      matches: only(false, true, false, true),
      pick: 1,
      slot: 0,
      steps: 0,
    }),
  },
]
const histories = {
  arbitrary,
  states: ['filtered', 'moved down', 'moved up'],
  runs: 300,
  fixedSeeds: [20261203],
  constructed,
}
function reached(plan: Plan) {
  const from = shownRows(plan).findIndex(([v]) => v === plan.dragged)
  const to = model(plan).rows.findIndex(([v]) => v === plan.dragged)
  return [
    ...(hidden(plan) ? ['filtered'] : []),
    ...(to > from ? ['moved down'] : []),
    ...(to < from ? ['moved up'] : []),
  ]
}

// --- The law. -----------------------------------------------------------------------------------

oracleProperty({
  id: 'tree-filtered-drop-lands-where-shown',
  law: {
    statement:
      'For every tree, every filter and every shown node dropped at any slot and horizontal offset, the rows a filtered Tree shows after the drop are the rows the drag showed: the others in their order, and the dragged node with its shown subtree at that slot and at the resolved depth.',
    authority:
      'useSortable.ts, resolveDropPosition: "Hovered slot + horizontal offset -> a concrete parent/index", depth "at most one level deeper than the row above, and no shallower than the row below"; moveTreeNode docs: `index` is "the node’s final slot among its new siblings".',
    limits:
      'Up to eight nodes, all with a children array, every shown branch expanded, the filter held fixed across the drop.',
  },
  owns: ['src/composables/sortableTree.ts#positionAmongShown'],
  histories,
  resolve,
  model,
  reached,
  driver,
  check: (_plan, obs, expected) =>
    differs('returned', 'lands where shown', seen(obs, 'returned'), true) ??
    differs('rows', 'lands where shown', seen(obs, 'rows'), expected.rows) ??
    pass,
  calibrations: [
    {
      name: 'the drop lands one row early',
      law: 'lands where shown',
      history: { constructed: 'a drag past the last shown sibling, a hidden one first' },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'rows'
            ? {
                ...o,
                value: [
                  [2, 0],
                  [3, 0],
                ],
              }
            : o,
        ),
    },
  ],
})
