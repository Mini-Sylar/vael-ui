/**
 * This oracle owns `moveTreeNode`'s promise that a move puts one node, with its whole subtree, at a
 * parent and index and changes nothing else, and `isDescendantOf`'s answer, checked on the tree and
 * the boolean each call leaves. It owns `src/composables/sortableTree.ts`.
 *
 * ```ts
 * moveTreeNode(tree, 2, { parentValue: 3, index: 0, depth: 1 }) // → true: 2 is 3's first child, a children array made if 3 had none
 * moveTreeNode(tree, 1, { parentValue: 2, index: 0, depth: 1 }) // → false, tree unchanged, when 2 is inside 1
 * moveTreeNode(tree, 2, to, { getChildren: (f) => f.folders ?? [] }) // → every node still in the tree, once
 * isDescendantOf(tree, 1, 2) // → true exactly when 2 sits anywhere under 1, never for 1 itself
 * ```
 *
 * A move into a node with no children yet is where it goes wrong. The docs' own accessors read
 * `folder.folders`, and a caller who writes `getChildren: (f) => f.folders ?? []` hands back a
 * fresh array for a leaf: splicing the moved node into that array, and not the node's own, drops it
 * from the tree while the call still returns `true`. A getter that returns a copy does the same on
 * the other side, and the node is left behind as well as moved.
 *
 * Three parts carry it. The detach takes the node out of its siblings, the landing puts it among the
 * new parent's children at `to.index`, counted with the node already gone and clamped to that list,
 * and the guard refuses a move to an unknown node, an unknown parent, the node itself or anything
 * under it, before anything changes.
 *
 * For every tree with unique keys and every move the guard allows, `moveTreeNode` returns `true`
 * and the tree is the old one with the node's subtree taken out and put back at the landing: the
 * docs' "`index` is the node's final slot among its new siblings, counted as if the node were
 * already removed, and clamped to the array". For every move the guard refuses, it returns `false`
 * and the tree is exactly as it was ("returns false and changes nothing", sortableTree.ts). For
 * every move, whatever the accessors return, each node is in the tree exactly once afterwards. For
 * every pair of keys, `isDescendantOf(a, b)` is true exactly when `b` is under `a`.
 *
 * The model keeps the tree as an ordered list of child keys per parent, and which nodes have a
 * children array; it never calls production. Histories are trees of up to eight nodes from parent
 * pointers, with leaves with and without an array, in four node shapes: `{ value, children }` read
 * by the defaults, `{ id, folders }` with accessors, the same with `folders ?? []`, and a getter
 * that returns a copy. Indexes include negatives, past the end, fractions, `NaN` and the infinities.
 * The driver builds the tree, makes the call, and reports the return value and the tree as keys.
 *
 * Limits: keys are unique in every history (decision by Mini-Sylar (GitHub Mini-Sylar),
 * 2026-12-03: a tree's keys are unique, and a tree with a repeated key is outside the contract).
 * The tree has at most eight nodes and three accessor shapes beyond the default.
 */
import fc from 'fast-check'
import { differs, oracleProperty, pass } from '@tanstack/oracles'
import { isDescendantOf, moveTreeNode } from '../../src/composables/sortableTree'
import type { TreeAccessors } from '../../src/composables/sortableTree'

const SHAPES = ['plain', 'custom', 'defensive', 'copying'] as const
type Shape = (typeof SHAPES)[number]
const MAX = 8

/** Parent pointers as raw draws: node `i`'s parent is `draw % (i + 1) - 1`, so -1 or an earlier node. */
interface History {
  parents: number[]
  bare: boolean[]
  value: number
  parent: number
  index: number
  shape: Shape
}
interface Plan {
  n: number
  parentOf: (number | null)[]
  bare: boolean[]
  value: number
  parentValue: number | null
  index: number
  shape: Shape
}
/** A tree as keys: each node with its children, `children` present only where an array exists. */
type KeyNode = { key: number; children?: KeyNode[] }
type KeyTree = KeyNode[]
interface Expected {
  returned: boolean
  tree: KeyTree
  descendants: boolean[][]
  refused: boolean
  intoBare: boolean
  clamped: boolean
}

// Key `k` is node `k - 1`; 0 is the top level and a key past `n` is unknown.
function resolve(h: History): Plan {
  const n = h.parents.length
  const parentOf = h.parents.map((draw, i) => {
    const p = (draw % (i + 1)) - 1
    return p < 0 ? null : p + 1
  })
  return {
    n,
    parentOf,
    bare: h.bare.slice(0, n),
    value: h.value,
    parentValue: h.parent === 0 ? null : h.parent,
    index: h.index,
    shape: h.shape,
  }
}

// --- The model: child lists per parent, built from the plan alone. ------------------------------

interface Abstract {
  kids: Map<number | null, number[]>
  hasArray: Set<number>
}
function abstractOf(plan: Plan): Abstract {
  const kids = new Map<number | null, number[]>([[null, []]])
  const hasArray = new Set<number>()
  for (let k = 1; k <= plan.n; k++) kids.set(k, [])
  plan.parentOf.forEach((p, i) => kids.get(p)!.push(i + 1))
  for (let k = 1; k <= plan.n; k++) if (kids.get(k)!.length || !plan.bare[k - 1]) hasArray.add(k)
  return { kids, hasArray }
}
function under(a: Abstract, ancestor: number, key: number): boolean {
  return (a.kids.get(ancestor) ?? []).some((c) => c === key || under(a, c, key))
}
function keyTree(a: Abstract, parent: number | null): KeyTree {
  return a.kids
    .get(parent)!
    .map<KeyNode>((key) => (a.hasArray.has(key) ? { key, children: keyTree(a, key) } : { key }))
}
const known = (plan: Plan, key: number) => key >= 1 && key <= plan.n

function model(plan: Plan): Expected {
  const a = abstractOf(plan)
  const descendants = Array.from({ length: plan.n }, (_, i) =>
    Array.from({ length: plan.n }, (_, j) => under(a, i + 1, j + 1)),
  )
  const { value, parentValue: p } = plan
  // The guard: both ends exist, and the parent is neither the node nor under it.
  const refused =
    !known(plan, value) || (p != null && (!known(plan, p) || p === value || under(a, value, p)))
  const intoBare = !refused && p != null && !a.hasArray.has(p)
  if (refused)
    return {
      returned: false,
      tree: keyTree(a, null),
      descendants,
      refused,
      intoBare,
      clamped: false,
    }
  // The detach: out of whichever list holds it.
  for (const list of a.kids.values()) {
    const at = list.indexOf(value)
    if (at !== -1) list.splice(at, 1)
  }
  // The landing: clamped to the new siblings with the node gone; NaN lands at the start.
  const list = a.kids.get(p)!
  const clamped = !Number.isInteger(plan.index) || plan.index < 0 || plan.index > list.length
  const clampedTo = Math.min(list.length, Math.max(0, plan.index))
  const slot = Number.isNaN(clampedTo) ? 0 : Math.trunc(clampedTo)
  list.splice(slot, 0, value)
  if (p != null) a.hasArray.add(p)
  return { returned: true, tree: keyTree(a, null), descendants, refused, intoBare, clamped }
}

// --- The driver: real nodes in the history's shape, the real calls, the result as keys. ----------

type Plain = { value: number; children?: Plain[] }
type Folder = { id: number; folders?: Folder[] }
type Node = Plain | Folder

function accessorsOf(shape: Shape): TreeAccessors<Node> | undefined {
  const id = (f: Node) => (f as Folder).id
  const set = (f: Node, c: Node[]) => void ((f as Folder).folders = c as Folder[])
  if (shape === 'plain') return undefined
  if (shape === 'custom')
    return { getKey: id, getChildren: (f) => (f as Folder).folders, setChildren: set }
  if (shape === 'defensive')
    return { getKey: id, getChildren: (f) => (f as Folder).folders ?? [], setChildren: set }
  return { getKey: id, getChildren: (f) => (f as Folder).folders?.slice(), setChildren: set }
}
function build(plan: Plan): Node[] {
  const folder = plan.shape !== 'plain'
  const nodes: Node[] = Array.from({ length: plan.n }, (_, i) =>
    folder ? { id: i + 1 } : { value: i + 1 },
  )
  const top: Node[] = []
  const list = (k: number): Node[] => {
    const node = nodes[k - 1] as Plain & Folder
    return folder ? (node.folders ??= []) : (node.children ??= [])
  }
  plan.parentOf.forEach((p, i) => (p == null ? top : list(p)).push(nodes[i]!))
  plan.bare.forEach((bare, i) => {
    if (!bare) list(i + 1)
  })
  return top
}
function readKeys(nodes: readonly Node[]): KeyTree {
  return nodes.map<KeyNode>((node) => {
    const key = 'id' in node ? node.id : node.value
    const children = 'id' in node ? node.folders : (node as Plain).children
    return children ? { key, children: readKeys(children) } : { key }
  })
}
const keysOf = (tree: KeyTree): number[] =>
  tree.flatMap((n) => [n.key, ...keysOf(n.children ?? [])]).sort((x, y) => x - y)

function driver(plan: Plan, observe: (checkpoint: string, value: unknown) => void) {
  const accessors = accessorsOf(plan.shape)
  const tree = build(plan)
  // A production error is an observation, so a crash counts against the law that reads it.
  const attempt = <R>(run: () => R): R | { threw: string } => {
    try {
      return run()
    } catch (error) {
      return { threw: String(error) }
    }
  }
  observe(
    'descendants',
    Array.from({ length: plan.n }, (_, i) =>
      Array.from({ length: plan.n }, (_, j) =>
        attempt(() => isDescendantOf(tree, i + 1, j + 1, accessors)),
      ),
    ),
  )
  observe(
    'returned',
    attempt(() =>
      moveTreeNode(
        tree,
        plan.value,
        { parentValue: plan.parentValue, index: plan.index, depth: 0 },
        accessors,
      ),
    ),
  )
  observe(
    'tree',
    attempt(() => readKeys(tree)),
  )
}
const seen = (obs: readonly { checkpoint: string; value: unknown }[], at: string) =>
  obs.find((o) => o.checkpoint === at)?.value

// --- Histories. -----------------------------------------------------------------------------------

const INDEXES = [Number.NaN, Infinity, -Infinity, 1.5, -0.5, -0]
const arbitrary: fc.Arbitrary<History> = fc.record({
  parents: fc.array(fc.nat({ max: 63 }), { minLength: 1, maxLength: MAX }),
  bare: fc.array(fc.boolean(), { minLength: MAX, maxLength: MAX }),
  value: fc.integer({ min: 1, max: MAX + 1 }),
  parent: fc.integer({ min: 0, max: MAX + 1 }),
  index: fc.oneof(fc.integer({ min: -2, max: MAX + 1 }), fc.constantFrom(...INDEXES)),
  shape: fc.constantFrom(...SHAPES),
})
const flat = (n: number) => Array.from({ length: n }, () => 0)
const allBare = Array.from({ length: MAX }, () => true)
// 1, 2, 3 at the top; 4 under 1; 5 under 4.
const nested = [0, 0, 0, 1, 4]

const constructed = [
  {
    name: 'a move into a leaf with no children array',
    enters: ['moved', 'into a bare leaf'],
    build: (base: History): History => ({
      ...base,
      parents: flat(3),
      bare: allBare,
      value: 1,
      parent: 2,
      index: 0,
    }),
  },
  {
    name: 'a folder dropped into its own grandchild',
    enters: ['refused'],
    build: (base: History): History => ({
      ...base,
      parents: nested,
      value: 1,
      parent: 5,
      index: 0,
    }),
  },
  {
    name: 'an index past the end of the new siblings',
    enters: ['moved', 'clamped'],
    build: (base: History): History => ({
      ...base,
      parents: nested,
      value: 5,
      parent: 0,
      index: MAX + 1,
    }),
  },
  {
    name: 'a NaN index',
    enters: ['moved', 'clamped'],
    build: (base: History): History => ({
      ...base,
      parents: flat(3),
      value: 3,
      parent: 0,
      index: Number.NaN,
    }),
  },
]
const histories = {
  arbitrary,
  states: ['moved', 'refused', 'into a bare leaf', 'clamped'],
  runs: 200,
  fixedSeeds: [20261203],
  constructed,
}
function reached(_plan: Plan, _trace: unknown, expected: Expected) {
  return [
    expected.refused ? 'refused' : 'moved',
    ...(expected.intoBare ? ['into a bare leaf'] : []),
    ...(expected.clamped ? ['clamped'] : []),
  ]
}

// --- The laws, one property each. -----------------------------------------------------------------

oracleProperty({
  id: 'tree-move-landing',
  law: {
    statement:
      'For every tree with unique keys, every accessor shape and every move the guard allows, moveTreeNode returns true and the tree is the old one with the node and its subtree taken out and put back among the new parent’s children at to.index, counted with the node gone and clamped to that list (NaN at the start, a fraction rounded toward zero), with a children array made on a parent that had none.',
    authority:
      'docs moveTreeNode.md, Parameters: `index` is "the node’s final slot among its new siblings, counted as if the node were already removed, and clamped to the array"; "Archive had no children array, so one is created". NaN and fractions: decision by Mini-Sylar (GitHub Mini-Sylar), 2026-12-03.',
    limits: 'Trees of up to eight nodes with unique keys; four node shapes.',
  },
  owns: ['src/composables/sortableTree.ts'],
  histories,
  resolve,
  model: (plan) => model(plan),
  reached,
  driver,
  // A move stops looking once the node is out.
  work: { ratio: 1.01 },
  check: (_plan, obs, expected) =>
    expected.refused
      ? pass
      : (differs('returned', 'landing', seen(obs, 'returned'), true) ??
        differs('tree', 'landing', seen(obs, 'tree'), expected.tree) ??
        pass),
  calibrations: [
    {
      name: 'the node lands one slot late',
      law: 'landing',
      history: { constructed: 'an index past the end of the new siblings' },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'tree' ? { ...o, value: [...(o.value as KeyTree)].reverse() } : o,
        ),
    },
  ],
})

oracleProperty({
  id: 'tree-move-refusal',
  law: {
    statement:
      'For every tree and every move to an unknown node, an unknown parent, the node itself or a node under it, moveTreeNode returns false and the tree is exactly as it was.',
    authority:
      'sortableTree.ts, moveTreeNode: "Returns false and changes nothing when the move is impossible".',
    limits: 'Trees of up to eight nodes with unique keys.',
  },
  owns: ['src/composables/sortableTree.ts'],
  histories,
  resolve,
  model: (plan) => model(plan),
  reached,
  driver,
  check: (_plan, obs, expected) =>
    expected.refused
      ? (differs('returned', 'refusal', seen(obs, 'returned'), false) ??
        differs('tree', 'refusal', seen(obs, 'tree'), expected.tree) ??
        pass)
      : pass,
  calibrations: [
    {
      name: 'a refused move reports success',
      law: 'refusal',
      history: { constructed: 'a folder dropped into its own grandchild' },
      corrupt: (trace) =>
        trace.map((o) => (o.checkpoint === 'returned' ? { ...o, value: true } : o)),
    },
  ],
})

oracleProperty({
  id: 'tree-move-keeps-every-node',
  law: {
    statement:
      'For every tree, every accessor shape (including a getChildren that returns `folders ?? []` or a copy) and every move, each node is in the tree exactly once afterwards.',
    authority:
      'docs moveTreeNode.md: `getChildren` "reads its children", `setChildren` "attaches a new children array when the new parent has none yet"; a move relocates a node, so none is lost or doubled.',
    limits: 'Trees of up to eight nodes with unique keys; four node shapes.',
  },
  owns: ['src/composables/sortableTree.ts'],
  histories,
  resolve,
  model: (plan) => model(plan),
  reached,
  driver,
  check: (_plan, obs, expected) =>
    differs(
      'tree',
      'every node once',
      keysOf(seen(obs, 'tree') as KeyTree),
      keysOf(expected.tree),
    ) ?? pass,
  calibrations: [
    {
      name: 'the moved node goes missing',
      law: 'every node once',
      history: { constructed: 'a move into a leaf with no children array' },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'tree' ? { ...o, value: (o.value as KeyTree).slice(1) } : o,
        ),
    },
  ],
})

oracleProperty({
  id: 'tree-is-descendant',
  law: {
    statement:
      'For every tree and every pair of keys a and b, isDescendantOf(a, b) is true exactly when b sits anywhere under a; a node is never its own descendant.',
    authority:
      'docs moveTreeNode.md, Returns: "`true` when `candidateValue` is anywhere under `ancestorValue`. A node is not its own descendant."',
    limits: 'Trees of up to eight nodes with unique keys.',
  },
  owns: ['src/composables/sortableTree.ts'],
  histories,
  resolve,
  model: (plan) => model(plan),
  reached,
  driver,
  check: (_plan, obs, expected) =>
    differs('descendants', 'descendants', seen(obs, 'descendants'), expected.descendants) ?? pass,
  calibrations: [
    {
      name: 'a node counts as its own descendant',
      law: 'descendants',
      history: { constructed: 'a folder dropped into its own grandchild' },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'descendants'
            ? {
                ...o,
                value: (o.value as boolean[][]).map((row, i) => row.map((v, j) => v || i === j)),
              }
            : o,
        ),
    },
  ],
})
