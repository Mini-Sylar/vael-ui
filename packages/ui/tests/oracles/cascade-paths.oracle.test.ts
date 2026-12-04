/**
 * This oracle owns CascadeSelect's paths: which leaf a selected value names and the path to it,
 * which rows in the levels show as on a selected path, which leaves a search lists, and the value
 * a pick leaves. It owns `src/composables/cascadePaths.ts`, which CascadeSelect reads.
 *
 * ```ts
 * findLeaves(items, ['b'])          // → [{ item: b, path: ['a', 'b'] }]
 * cascadeLevels(items, [['a', 'b']]) // → a and b marked, nothing else
 * searchLeaves(items, textMatcher('north e'))  // → leaves with both words along their path
 * ```
 *
 * The edges are where it goes wrong: a value two leaves share, a folder whose value is selected, a
 * leaf drawn with an empty `children`, a disabled branch, and a query with accents, case or a word
 * that only an ancestor's label holds.
 *
 * For every tree, selection, query and pick: each selected value names the first leaf with it in
 * tree order, and a value no leaf has names nothing; a row is marked exactly when its path starts
 * a selected leaf's path; a search lists, in tree order, every leaf not under a disabled branch
 * whose path's labels hold every word of the query, case and accents aside; a pick sets the leaf
 * alone, or with `multiple` adds it to the list or takes it out.
 *
 * The model walks the tree in its own pre-order and folds case and accents itself; it never calls
 * production. Histories are trees of up to eight nodes from parent pointers, values drawn from a
 * small pool so some repeat.
 *
 * Limits: labels and queries from a pool whose folding is lower case plus dropped marks and ø.
 */
import fc from 'fast-check'
import { differs, oracleProperty, pass } from '@tanstack/oracles'
import {
  cascadeLevels,
  findLeaves,
  pickValue,
  searchLeaves,
  textMatcher,
} from '../../src/composables/cascadePaths'
import type { CascadeEntry, CascadeNode } from '../../src/composables/cascadePaths'

const MAX = 8
const LABELS = ['North', 'nörth side', 'East', 'WEST', 'Øst', 'Sam Taylor', 'Alex Morgan', 'Side']
const QUERIES = ['north', 'NORTH', 'ost', 'side east', 'west n', 'e', '  ', 'xyz', 'taylor sam']

interface History {
  parents: number[]
  values: number[]
  labels: number[]
  disabled: boolean[]
  empty: boolean[]
  selected: number[]
  query: number
  pick: number
  multiple: boolean
}
type Plan = History

// --- The model. ------------------------------------------------------------------------------------

const fold = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ø/g, 'o')
interface Node {
  i: number
  value: number
  label: string
  disabled: boolean
  kids: Node[]
}
function treeOf(p: Plan): Node[] {
  const n = p.parents.length
  const nodes: Node[] = Array.from({ length: n }, (_, i) => ({
    i,
    value: p.values[i]!,
    label: LABELS[p.labels[i]! % LABELS.length]!,
    disabled: p.disabled[i]!,
    kids: [],
  }))
  const top: Node[] = []
  p.parents.forEach((draw, i) => {
    const parent = (draw % (i + 1)) - 1
    ;(parent < 0 ? top : nodes[parent]!.kids).push(nodes[i]!)
  })
  return top
}
/** Pre-order with each node's chain of ancestors. */
function preorder(top: Node[]): { node: Node; above: Node[] }[] {
  const out: { node: Node; above: Node[] }[] = []
  const go = (level: Node[], above: Node[]) => {
    for (const node of level) {
      out.push({ node, above })
      go(node.kids, [...above, node])
    }
  }
  go(top, [])
  return out
}
type Found = { value: number; label: string; path: number[]; above: number[] }
interface Expected {
  found: Found[]
  marked: number[][]
  levels: Found[]
  search: Found[]
  picked: number | number[]
  states: string[]
}
function model(p: Plan): Expected {
  const all = preorder(treeOf(p))
  const leaves = all.filter((e) => e.node.kids.length === 0)
  const pathOf = (e: { node: Node; above: Node[] }) => [...e.above, e.node].map((x) => x.value)
  const wanted = new Set(p.selected)
  const taken = new Set<number>()
  const found: Found[] = []
  for (const leaf of leaves)
    if (wanted.has(leaf.node.value) && !taken.has(leaf.node.value)) {
      taken.add(leaf.node.value)
      found.push({
        value: leaf.node.value,
        label: leaf.node.label,
        path: pathOf(leaf),
        above: leaf.above.map((a) => a.value),
      })
    }
  const startsAPath = (path: number[]) =>
    found.some((f) => path.length <= f.path.length && path.every((v, k) => f.path[k] === v))
  const marked = all.filter((e) => startsAPath(pathOf(e))).map(pathOf)
  const row = (e: { node: Node; above: Node[] }): Found => ({
    value: e.node.value,
    label: e.node.label,
    path: pathOf(e),
    above: e.above.map((a) => a.value),
  })
  const levels = all.map(row)
  const words = fold(QUERIES[p.query % QUERIES.length]!)
    .split(/\s+/)
    .filter(Boolean)
  const search = leaves
    .filter((e) => !e.above.some((a) => a.disabled))
    .filter((e) => {
      const text = fold([...e.above, e.node].map((x) => x.label).join(' '))
      return words.every((w) => text.includes(w))
    })
    .map(row)
  const current = found.map((f) => f.value)
  const picked = !p.multiple
    ? p.pick
    : current.includes(p.pick)
      ? current.filter((v) => v !== p.pick)
      : [...current, p.pick]
  const values = leaves.map((e) => e.node.value)
  const folderValues = all.filter((e) => e.node.kids.length > 0).map((e) => e.node.value)
  return {
    found,
    marked,
    levels,
    search,
    picked,
    states: [
      ...(values.length !== new Set(values).size ? ['shared value'] : []),
      ...(p.selected.some((v) => folderValues.includes(v) && !values.includes(v))
        ? ['folder value selected']
        : []),
      ...(leaves.some((e) => e.above.some((a) => a.disabled)) ? ['under a disabled branch'] : []),
      ...(p.multiple && current.includes(p.pick) ? ['unpick'] : []),
    ],
  }
}

// --- The driver. -----------------------------------------------------------------------------------

function build(p: Plan): CascadeNode[] {
  const n = p.parents.length
  const nodes: (CascadeNode & { children?: CascadeNode[] })[] = Array.from(
    { length: n },
    (_, i) => ({
      label: LABELS[p.labels[i]! % LABELS.length]!,
      value: p.values[i]!,
      ...(p.disabled[i] ? { disabled: true } : {}),
      ...(p.empty[i] ? { children: [] } : {}),
    }),
  )
  const top: CascadeNode[] = []
  p.parents.forEach((draw, i) => {
    const parent = (draw % (i + 1)) - 1
    ;(parent < 0 ? top : (nodes[parent]!.children ??= [])).push(nodes[i]!)
  })
  return top
}
const attempt = <R>(run: () => R): R | { threw: string } => {
  try {
    return run()
  } catch (error) {
    return { threw: String(error) }
  }
}
type Row = { item: CascadeNode; path: (string | number)[]; ancestors: CascadeNode[] }
const rowOf = (r: Row) => ({
  value: r.item.value,
  label: r.item.label,
  path: r.path,
  above: r.ancestors.map((a) => a.value),
})
function flat(entries: CascadeEntry<CascadeNode>[], out: CascadeEntry<CascadeNode>[] = []) {
  for (const e of entries) {
    out.push(e)
    if (e.children) flat(e.children, out)
  }
  return out
}
function driver(p: Plan, observe: (checkpoint: string, value: unknown) => void) {
  const items = build(p)
  // Reading the rows can throw too: every read is an observation.
  const found = attempt(() => findLeaves(items, p.selected))
  observe(
    'found',
    attempt(() => (found as Row[]).map(rowOf)),
  )
  const paths = attempt(() => (found as Row[]).map((f) => f.path))
  const levels = attempt(() => flat(cascadeLevels(items, paths as (string | number)[][])))
  observe(
    'marked',
    attempt(() =>
      (levels as CascadeEntry<CascadeNode>[]).filter((e) => e.onPath).map((e) => e.path),
    ),
  )
  observe(
    'levels',
    attempt(() => (levels as CascadeEntry<CascadeNode>[]).map(rowOf)),
  )
  const rows = attempt(() => searchLeaves(items, textMatcher(QUERIES[p.query % QUERIES.length]!)))
  observe(
    'search',
    attempt(() => (rows as Row[]).map(rowOf)),
  )
  const current = attempt(() => (found as Row[]).map((f) => f.item.value))
  observe(
    'picked',
    attempt(() => pickValue(current as (string | number)[], p.pick, p.multiple)),
  )
}
const seen = (obs: readonly { checkpoint: string; value: unknown }[], at: string) =>
  obs.find((o) => o.checkpoint === at)?.value

// --- Histories. ------------------------------------------------------------------------------------

const bools = fc.array(fc.boolean(), { minLength: MAX, maxLength: MAX })
const nats = (max: number) => fc.array(fc.nat({ max }), { minLength: MAX, maxLength: MAX })
const arbitrary: fc.Arbitrary<History> = fc.record({
  parents: fc.array(fc.nat({ max: 63 }), { minLength: 1, maxLength: MAX }),
  values: nats(9),
  labels: nats(LABELS.length - 1),
  disabled: bools,
  empty: bools,
  selected: fc.array(fc.nat({ max: 10 }), { maxLength: 3 }),
  query: fc.nat({ max: QUERIES.length - 1 }),
  pick: fc.nat({ max: 10 }),
  multiple: fc.boolean(),
})
const pad = (xs: number[]) => [...xs, ...Array.from({ length: MAX - xs.length }, () => 0)]
const no = Array.from({ length: MAX }, () => false)
const only = (...ks: number[]) => no.map((_, i) => ks.includes(i))
const constructed = [
  {
    // Folder 0 (North) holds leaves 1 and 2, both value 7; leaf 3 at the top is value 7 too.
    name: 'a value two leaves share',
    enters: ['shared value', 'unpick'],
    build: (b: History): History => ({
      ...b,
      parents: [0, 1, 1, 0],
      values: pad([1, 7, 7, 7]),
      labels: pad([0, 2, 3, 4]),
      disabled: no,
      empty: no,
      selected: [7],
      query: 0,
      pick: 7,
      multiple: true,
    }),
  },
  {
    // Value 1 is a folder's: it names no leaf.
    name: 'a folder value selected',
    enters: ['folder value selected'],
    build: (b: History): History => ({
      ...b,
      parents: [0, 1, 1],
      values: pad([1, 2, 3]),
      labels: pad([0, 1, 2]),
      disabled: no,
      empty: no,
      selected: [1, 3],
      query: 3,
      pick: 2,
      multiple: false,
    }),
  },
  {
    // Disabled folder 0 (North) over leaf 1; leaf 2 (nörth side) at the top; search "north".
    name: 'a search past a disabled branch',
    enters: ['under a disabled branch'],
    build: (b: History): History => ({
      ...b,
      parents: [0, 1, 0],
      values: pad([1, 2, 3]),
      labels: pad([0, 2, 1]),
      disabled: only(0),
      empty: only(2),
      selected: [],
      query: 1,
      pick: 3,
      multiple: true,
    }),
  },
]
const histories = {
  arbitrary,
  states: ['shared value', 'folder value selected', 'under a disabled branch', 'unpick'],
  runs: 400,
  fixedSeeds: [20261204],
  constructed,
}
const reached = (_p: Plan, _t: unknown, e: Expected) => e.states
const shared = { histories, resolve: (h: History) => h, model, reached, driver }
const authority =
  'CascadeSelect.vue: `CascadeSelectItem` "A node with no `children` (or an empty array) is a leaf, the only kind of node that can become the model value"; `CascadeSelectPath` "Root-to-leaf sequence of `value`s"; "First leaf per value, in tree order"; "Rows on a selected path get `data-cascade-selected`"; search: "A disabled branch hides its leaves"; normalizeText: "Diacritic- and case-insensitive".'

// --- The laws. -------------------------------------------------------------------------------------

oracleProperty({
  id: 'cascade-selected',
  law: {
    statement:
      "For every tree and selection, each selected value names the first leaf with it in tree order and its root-to-leaf path, a value no leaf has names nothing, and a row is marked exactly when its path starts a named leaf's path.",
    authority,
    limits: 'Trees of up to eight nodes; values from a pool of ten.',
  },
  owns: [
    'src/composables/cascadePaths.ts#findLeaves',
    'src/composables/cascadePaths.ts#cascadeLevels',
  ],
  ...shared,
  check: (_p, obs, e) =>
    differs('found', 'selected', seen(obs, 'found'), e.found) ??
    differs('marked', 'selected', seen(obs, 'marked'), e.marked) ??
    differs('levels', 'selected', seen(obs, 'levels'), e.levels) ??
    pass,
  calibrations: [
    {
      name: 'the second leaf of a shared value',
      law: 'selected',
      history: { constructed: 'a value two leaves share' },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'found'
            ? { ...o, value: [{ value: 7, label: 'Øst', path: [7], above: [] }] }
            : o,
        ),
    },
  ],
})

oracleProperty({
  id: 'cascade-search',
  law: {
    statement:
      "For every tree and query, a search lists in tree order every leaf not under a disabled branch whose path's labels hold every word of the query, case and accents aside.",
    authority,
    limits: 'Labels and queries from a pool; a disabled leaf is listed (it shows disabled).',
  },
  owns: [
    'src/composables/cascadePaths.ts#searchLeaves',
    'src/composables/cascadePaths.ts#textMatcher',
  ],
  ...shared,
  check: (_p, obs, e) => differs('search', 'search', seen(obs, 'search'), e.search) ?? pass,
  calibrations: [
    {
      name: 'a leaf under the disabled branch listed',
      law: 'search',
      history: { constructed: 'a search past a disabled branch' },
      corrupt: (trace) => trace.map((o) => (o.checkpoint === 'search' ? { ...o, value: [] } : o)),
    },
  ],
})

oracleProperty({
  id: 'cascade-pick',
  law: {
    statement:
      'For every selection and pick, a pick sets the leaf alone, or with `multiple` adds it to the list, or takes it out when it is there, leaving the rest in order.',
    authority:
      'CascadeSelect.vue: `v-model` "Selected leaf value, or an array of leaf values with `multiple`"; `select` "Fires when a leaf is picked or unpicked".',
    limits: 'The list is the selection as named by the tree.',
  },
  owns: ['src/composables/cascadePaths.ts#pickValue'],
  ...shared,
  check: (_p, obs, e) => differs('picked', 'pick', seen(obs, 'picked'), e.picked) ?? pass,
  calibrations: [
    {
      name: 'an unpick that keeps the leaf',
      law: 'pick',
      history: { constructed: 'a value two leaves share' },
      corrupt: (trace) => trace.map((o) => (o.checkpoint === 'picked' ? { ...o, value: [7] } : o)),
    },
  ],
})
