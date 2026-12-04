/**
 * This oracle owns Tree's checkbox promise, "checkboxes with cascading parent/child toggles", checked
 * on every node's checked and indeterminate state and on the leaf values a click leaves in the
 * model. It owns `src/composables/treeCheck.ts`, which Tree (and TreeSelect through it) reads.
 *
 * ```ts
 * treeCheckStates(items, new Set(['a']))  // → a folder of a and b shows indeterminate
 * toggleTreeCheck(folder, checked, true)  // → every enabled leaf under the folder is checked
 * ```
 *
 * A folder whose leaves are all disabled is where it goes wrong. It can never be checked, so a
 * parent that counts it never shows checked either: clicking that parent checks its other leaves
 * and it still reads "partly checked", so the next click checks again and the leaves can never be
 * cleared from the parent. A disabled folder over enabled leaves goes wrong the other way: the
 * parent ignores it, and shows checked while one of its leaves is not.
 *
 * For every tree, every disabled node and every set of checked leaves, a node with enabled leaves
 * under it is checked when all of them are checked and indeterminate when some are; a node with
 * none goes by all its leaves the same way. A click on an enabled node turns it on unless it shows
 * checked, and then every enabled leaf under it follows and nothing else changes; a click on a
 * disabled node changes nothing.
 *
 * The model reads only the leaves under each node; it never calls production. Histories are trees
 * of up to eight nodes from parent pointers, any node disabled, any leaves checked, one click.
 *
 * Limits: unique values; only leaf values in the model ("checkbox mode only puts leaves in the
 * model", Tree.vue). Disabled leaves are counted only by a node with no enabled leaf: this oracle's
 * reading of "disabled children excluded from parent aggregate", by leaves, so a click and the
 * state it shows agree: decision by Mini-Sylar (GitHub Mini-Sylar), 2026-12-04.
 */
import fc from 'fast-check'
import { differs, oracleProperty, pass } from '@tanstack/oracles'
import { toggleTreeCheck, treeCheckStates } from '../../src/composables/treeCheck'
import type { CheckTreeNode, NodeCheckState } from '../../src/composables/treeCheck'

const MAX = 8

interface History {
  parents: number[]
  disabled: boolean[]
  checked: boolean[]
  /** A leaf drawn with an empty `children` array instead of none. */
  empty: boolean[]
  click: number
}
interface Plan {
  n: number
  parentOf: (number | null)[]
  disabled: boolean[]
  empty: boolean[]
  /** Checked leaf values. */
  checked: number[]
  click: number
}
type States = Record<number, NodeCheckState>
interface Expected {
  states: States
  after: number[]
  statesAfter: States
  mixed: boolean
  disabledFolder: boolean
  clickedDisabled: boolean
}

// Value `k` is node `k - 1`.
function resolve(h: History): Plan {
  const n = h.parents.length
  const parentOf = h.parents.map((draw, i) => {
    const p = (draw % (i + 1)) - 1
    return p < 0 ? null : p + 1
  })
  const kids = (k: number) => parentOf.filter((p) => p === k).length
  const checked: number[] = []
  for (let k = 1; k <= n; k++) if (h.checked[k - 1] && kids(k) === 0) checked.push(k)
  return {
    n,
    parentOf,
    disabled: h.disabled.slice(0, n),
    empty: h.empty.slice(0, n),
    checked,
    click: Math.min(h.click, n),
  }
}

// --- The model: leaves only. ------------------------------------------------------------------------

function childrenOf(plan: Plan, k: number) {
  return plan.parentOf.flatMap((p, i) => (p === k ? [i + 1] : []))
}
function leavesUnder(plan: Plan, k: number): number[] {
  const kids = childrenOf(plan, k)
  return kids.length ? kids.flatMap((c) => leavesUnder(plan, c)) : [k]
}
function statesOf(plan: Plan, checked: ReadonlySet<number>): States {
  const out: States = {}
  for (let k = 1; k <= plan.n; k++) {
    const leaves = leavesUnder(plan, k)
    const enabled = leaves.filter((l) => !plan.disabled[l - 1])
    const counted = enabled.length ? enabled : leaves
    const on = counted.filter((l) => checked.has(l)).length
    const all = on === counted.length
    // A leaf is never indeterminate.
    out[k] = { checked: all, indeterminate: !all && on > 0 && childrenOf(plan, k).length > 0 }
  }
  return out
}

function model(plan: Plan): Expected {
  const before = new Set(plan.checked)
  const states = statesOf(plan, before)
  const k = plan.click
  const clickedDisabled = !!plan.disabled[k - 1]
  const after = new Set(before)
  if (!clickedDisabled) {
    const on = !states[k]!.checked
    for (const leaf of leavesUnder(plan, k)) {
      if (plan.disabled[leaf - 1]) continue
      if (on) after.add(leaf)
      else after.delete(leaf)
    }
  }
  const folders = Array.from({ length: plan.n }, (_, i) => i + 1).filter(
    (f) => childrenOf(plan, f).length > 0,
  )
  return {
    states,
    after: [...after].sort((a, b) => a - b),
    statesAfter: statesOf(plan, after),
    mixed: folders.some((f) => {
      const leaves = leavesUnder(plan, f)
      return leaves.some((l) => plan.disabled[l - 1]) && leaves.some((l) => !plan.disabled[l - 1])
    }),
    disabledFolder: folders.some((f) => plan.disabled[f - 1]),
    clickedDisabled,
  }
}

// --- The driver: real nodes, the real calls, a click as Tree makes it. ------------------------------

function build(plan: Plan) {
  const nodes: (CheckTreeNode & { children?: CheckTreeNode[] })[] = Array.from(
    { length: plan.n },
    (_, i) => ({
      value: i + 1,
      ...(plan.disabled[i] ? { disabled: true } : {}),
      ...(plan.empty[i] ? { children: [] } : {}),
    }),
  )
  const top: CheckTreeNode[] = []
  plan.parentOf.forEach((p, i) =>
    (p == null ? top : (nodes[p - 1]!.children ??= [])).push(nodes[i]!),
  )
  return { top, nodes }
}
const attempt = <R>(run: () => R): R | { threw: string } => {
  try {
    return run()
  } catch (error) {
    return { threw: String(error) }
  }
}
const statesRecord = (
  map: Map<string | number, NodeCheckState>,
  n: number,
): Record<number, NodeCheckState | null> =>
  Object.fromEntries(
    Array.from({ length: n }, (_, i) => {
      const s = map.get(i + 1)
      return [i + 1, s ? { checked: s.checked, indeterminate: s.indeterminate } : null]
    }),
  )

function driver(plan: Plan, observe: (checkpoint: string, value: unknown) => void) {
  const { top, nodes } = build(plan)
  const before = new Set<string | number>(plan.checked)
  const states = attempt(() => treeCheckStates(top, before))
  observe('states', states instanceof Map ? statesRecord(states, plan.n) : states)
  // Tree's activateNode: a disabled node does nothing; otherwise on unless it shows checked.
  const node = nodes[plan.click - 1]!
  const after = node.disabled
    ? before
    : attempt(() =>
        toggleTreeCheck(
          node,
          before,
          !(states instanceof Map ? states.get(node.value)?.checked : false),
        ),
      )
  observe('after', after instanceof Set ? [...after].sort((a, b) => +a - +b) : after)
  const statesAfter =
    after instanceof Set ? attempt(() => treeCheckStates(top, after)) : (after as never)
  observe(
    'states after',
    statesAfter instanceof Map ? statesRecord(statesAfter, plan.n) : statesAfter,
  )
}
const seen = (obs: readonly { checkpoint: string; value: unknown }[], at: string) =>
  obs.find((o) => o.checkpoint === at)?.value

// --- Histories. ------------------------------------------------------------------------------------

const bools = fc.array(fc.boolean(), { minLength: MAX, maxLength: MAX })
const arbitrary: fc.Arbitrary<History> = fc.record({
  parents: fc.array(fc.nat({ max: 63 }), { minLength: 1, maxLength: MAX }),
  disabled: bools,
  checked: bools,
  empty: bools,
  click: fc.integer({ min: 1, max: MAX }),
})
const no = Array.from({ length: MAX }, () => false)
const only = (...ks: number[]) => no.map((_, i) => ks.includes(i + 1))
const constructed = [
  {
    // 1 holds leaf 2 and folder 3; 3 holds disabled leaves 4 and 5. Leaf 2 is checked.
    name: 'a parent over a folder whose leaves are all disabled',
    enters: ['mixed'],
    build: (base: History): History => ({
      ...base,
      parents: [0, 1, 1, 3, 3],
      disabled: only(4, 5),
      checked: only(2),
      empty: no,
      click: 1,
    }),
  },
  {
    // 1 holds leaf 2 and disabled folder 3 over enabled leaf 4. Leaf 2 is checked.
    name: 'a disabled folder over an enabled leaf',
    enters: ['disabled folder'],
    build: (base: History): History => ({
      ...base,
      parents: [0, 1, 1, 3],
      disabled: only(3),
      checked: only(2),
      empty: no,
      click: 1,
    }),
  },
  {
    name: 'a click on a disabled leaf',
    enters: ['clicked disabled'],
    build: (base: History): History => ({
      ...base,
      parents: [0, 1, 1],
      disabled: only(2),
      checked: no,
      empty: no,
      click: 2,
    }),
  },
]
const histories = {
  arbitrary,
  states: ['mixed', 'disabled folder', 'clicked disabled'],
  runs: 300,
  fixedSeeds: [20261204],
  constructed,
}
const reached = (_plan: Plan, _trace: unknown, expected: Expected) => [
  ...(expected.mixed ? ['mixed'] : []),
  ...(expected.disabledFolder ? ['disabled folder'] : []),
  ...(expected.clickedDisabled ? ['clicked disabled'] : []),
]

// --- The laws. -------------------------------------------------------------------------------------

const authority =
  'Tree.vue, selectionMode: "`\'checkbox\'`: checkboxes with cascading parent/child toggles"; "Model holds only leaf values; parent checked/indeterminate is derived"; "Disabled children excluded from parent aggregate". WAI-ARIA APG, tree view: a parent checkbox reflects its children (checked, mixed, or not).'

oracleProperty({
  id: 'tree-check-derived',
  law: {
    statement:
      'For every tree, every disabled node and every set of checked leaves, a node with enabled leaves under it is checked exactly when all of them are checked and indeterminate when some but not all are; a node with no enabled leaf goes by all its leaves; a leaf is checked when its value is in the model.',
    authority,
    limits: 'Trees of up to eight nodes with unique values; only leaf values in the model.',
  },
  owns: ['src/composables/treeCheck.ts#treeCheckStates'],
  histories,
  resolve,
  model,
  reached,
  driver,
  check: (_plan, obs, expected) =>
    differs('states', 'derived', seen(obs, 'states'), expected.states) ??
    differs('states after', 'derived', seen(obs, 'states after'), expected.statesAfter) ??
    pass,
  calibrations: [
    {
      name: 'a partly checked folder shown as checked',
      law: 'derived',
      history: { constructed: 'a parent over a folder whose leaves are all disabled' },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'states'
            ? {
                ...o,
                value: { ...(o.value as States), 1: { checked: false, indeterminate: false } },
              }
            : o,
        ),
    },
  ],
})

oracleProperty({
  id: 'tree-check-click',
  law: {
    statement:
      'For every tree and every click, a click on an enabled node turns it on unless it shows checked, and every enabled leaf under it (itself, for a leaf) follows while every other leaf keeps its state; a click on a disabled node changes nothing.',
    authority,
    limits: 'Trees of up to eight nodes with unique values; one click.',
  },
  owns: ['src/composables/treeCheck.ts#toggleTreeCheck'],
  histories,
  resolve,
  model,
  reached,
  driver,
  check: (_plan, obs, expected) =>
    differs('after', 'click', seen(obs, 'after'), expected.after) ?? pass,
  calibrations: [
    {
      name: 'a click that changes nothing',
      law: 'click',
      history: { constructed: 'a disabled folder over an enabled leaf' },
      corrupt: (trace) => trace.map((o) => (o.checkpoint === 'after' ? { ...o, value: [2] } : o)),
    },
  ],
})
