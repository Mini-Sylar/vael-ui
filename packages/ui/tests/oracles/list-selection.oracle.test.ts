/**
 * This oracle owns two promises Select and Combobox build their lists and chips on, checked on what
 * each returns. `groupSections` turns `items` (options and `{ label, items }` groups) into the
 * matching options and the runs the list draws under each heading; `useRememberedSelection` gives
 * the chosen items, from the options when they're there and as last seen when a search has
 * replaced them. It owns `src/composables/selectGroups.ts` and
 * `src/composables/useRememberedSelection.ts`.
 *
 * ```ts
 * groupSections([a, { label: 'Fruit', items: [b, c] }, d], matchAll)
 * // → items [a, b, c, d]; sections [0,1) loose, [1,3) "Fruit", [3,4) loose
 * // options [Ghana, Togo], chosen {GH}; options become [Mali] → [Ghana] still, as last seen
 * ```
 *
 * For every list of options and groups and every filter: the items are the matching options in
 * order, groups flattened; the sections cover them end to end; each group with a match has one
 * section holding exactly its matches, under its label and object; each run of loose options
 * between groups is one section; a group with no match has none; `flattenOptions` is every option.
 * For every run of option lists and choices: the result is, for each chosen value, the option with
 * it when the options have one (in the options' order), else the item last seen with it while it
 * was chosen (in the choice's order); a value never seen while chosen is left out.
 *
 * The model walks the entries and keeps its own memory of what it has seen; it shares no code with
 * production.
 *
 * Limits: option values are unique within a list; groups don't nest; up to eight entries.
 */
import fc from 'fast-check'
import { effectScope, shallowRef } from 'vue'
import { differs, oracleProperty, pass } from '@tanstack/oracles'
import { flattenOptions } from '../../src/composables/selectGroups'
import { groupSections } from '../../src/composables/selectSections'
import { useRememberedSelection } from '../../src/composables/useRememberedSelection'

type Option = { label: string; value: string | number | null; disabled?: boolean }
type Group = { label: string; items: Option[]; extra?: string }
type Entry = Option | Group

const attempt = <R>(run: () => R): R | { threw: string } => {
  try {
    return run()
  } catch (error) {
    return { threw: String(error) }
  }
}
const seen = (obs: readonly { checkpoint: string; value: unknown }[], at: string) =>
  obs.find((o) => o.checkpoint === at)?.value

// --- groupSections ------------------------------------------------------------------------------

interface GroupHistory {
  shape: { group: boolean; size: number; label: number }[]
  keep: boolean[]
}
interface GroupPlan {
  entries: Entry[]
  keep: Set<string | number | null>
}
const LABELS = ['Fruit', '', 'Veg', 'Fruit']
function resolveGroups(h: GroupHistory): GroupPlan {
  let next = 0
  const option = (): Option => {
    const n = next++
    return { label: `o${n}`, value: n === 0 ? null : n % 3 === 0 ? `v${n}` : n }
  }
  const entries: Entry[] = h.shape.map((s) =>
    s.group
      ? {
          label: LABELS[s.label % LABELS.length]!,
          items: Array.from({ length: s.size }, option),
          extra: 'x',
        }
      : option(),
  )
  const all = entries.flatMap((e) => ('items' in e ? e.items : [e]))
  return { entries, keep: new Set(all.filter((_, i) => h.keep[i] ?? true).map((o) => o.value)) }
}
type Section = { label?: string; group?: string; start: number; end: number }
function modelGroups(plan: GroupPlan) {
  const items: (string | number | null)[] = []
  const sections: Section[] = []
  let loose: Section | null = null
  plan.entries.forEach((entry, index) => {
    if ('items' in entry) {
      const hits = entry.items.filter((o) => plan.keep.has(o.value))
      // A group with no match drops out, so the loose options either side are one run.
      if (!hits.length) return
      loose = null
      sections.push({
        label: entry.label,
        group: `entry ${index}`,
        start: items.length,
        end: items.length + hits.length,
      })
      items.push(...hits.map((o) => o.value))
    } else if (plan.keep.has(entry.value)) {
      if (!loose) sections.push((loose = { start: items.length, end: items.length }))
      items.push(entry.value)
      loose.end = items.length
    }
  })
  const flat = plan.entries.flatMap((e) => ('items' in e ? e.items.map((o) => o.value) : [e.value]))
  return { items, sections, flat }
}
function driveGroups(plan: GroupPlan, observe: (checkpoint: string, value: unknown) => void) {
  observe(
    'sections',
    attempt(() => {
      const out = groupSections(plan.entries, (o) => plan.keep.has(o.value))
      return {
        items: out.items.map((o) => o.value),
        sections: out.sections.map((s) => ({
          ...(s.label !== undefined ? { label: s.label } : {}),
          ...(s.group ? { group: `entry ${plan.entries.indexOf(s.group as Entry)}` } : {}),
          start: s.start,
          end: s.end,
        })),
      }
    }),
  )
  observe(
    'flat',
    attempt(() => flattenOptions(plan.entries).map((o) => o.value)),
  )
}
const groupArbitrary: fc.Arbitrary<GroupHistory> = fc.record({
  shape: fc.array(
    fc.record({ group: fc.boolean(), size: fc.nat({ max: 3 }), label: fc.nat({ max: 3 }) }),
    { minLength: 0, maxLength: 8 },
  ),
  keep: fc.array(fc.boolean(), { minLength: 32, maxLength: 32 }),
})
const all = Array.from({ length: 32 }, () => true)
oracleProperty({
  id: 'select-group-sections',
  law: {
    statement:
      'For every list of options and groups and every filter: the items are the matching options in order; each group with a match has one section of exactly its matches under its label and object; each run of loose options between groups is one section; empty groups drop out; flattenOptions is every option.',
    authority:
      'selectGroups.ts: "The options that match, in order, plus each group’s run of them; a group with no match drops out"; SelectGroupData ("A titled group of options … shown under its label"); 0.4.8 changelog (groups render like <optgroup>).',
    limits: 'Unique option values; no nested groups; up to eight entries.',
  },
  owns: ['src/composables/selectGroups.ts'],
  histories: {
    arbitrary: groupArbitrary,
    states: ['empty group', 'empty label', 'loose between groups'],
    runs: 400,
    fixedSeeds: [20261204],
    constructed: [
      {
        name: 'loose, group, loose',
        enters: ['loose between groups'],
        build: (): GroupHistory => ({
          shape: [
            { group: false, size: 0, label: 0 },
            { group: true, size: 2, label: 0 },
            { group: false, size: 0, label: 0 },
          ],
          keep: all,
        }),
      },
      {
        name: 'a group titled "" then a loose option',
        enters: ['empty label'],
        build: (): GroupHistory => ({
          shape: [
            { group: true, size: 1, label: 1 },
            { group: false, size: 0, label: 0 },
          ],
          keep: all,
        }),
      },
      {
        name: 'a group with no match between loose options',
        enters: ['empty group', 'loose between groups'],
        build: (): GroupHistory => ({
          shape: [
            { group: false, size: 0, label: 0 },
            { group: true, size: 1, label: 2 },
            { group: false, size: 0, label: 0 },
          ],
          keep: [true, false, ...all.slice(2)],
        }),
      },
    ],
  },
  resolve: resolveGroups,
  model: modelGroups,
  reached: (plan) => {
    const groups = plan.entries.filter((e): e is Group => 'items' in e)
    return [
      ...(groups.some((g) => !g.items.some((o) => plan.keep.has(o.value))) ? ['empty group'] : []),
      ...(groups.some((g) => g.label === '' && g.items.length) ? ['empty label'] : []),
      ...(plan.entries.some(
        (e, i) => !('items' in e) && i > 0 && plan.entries.slice(0, i).some((p) => 'items' in p),
      )
        ? ['loose between groups']
        : []),
    ]
  },
  driver: driveGroups,
  check: (_plan, obs, expected) =>
    differs('sections', 'sections', seen(obs, 'sections'), {
      items: expected.items,
      sections: expected.sections,
    }) ??
    differs('flat', 'sections', seen(obs, 'flat'), expected.flat) ??
    pass,
  calibrations: [
    {
      name: 'the loose option after a group joins its section',
      law: 'sections',
      history: { constructed: 'loose, group, loose' },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'sections'
            ? {
                ...o,
                value: {
                  items: [null, 1, 2, 'v3'],
                  sections: [
                    { start: 0, end: 1 },
                    { label: 'Fruit', group: 'entry 1', start: 1, end: 4 },
                  ],
                },
              }
            : o,
        ),
    },
  ],
})

// --- useRememberedSelection ---------------------------------------------------------------------

const VALUES = ['GH', 'TG', 'ML', 'NG', null] as const
type V = (typeof VALUES)[number]
type Act =
  | { kind: 'options'; values: number[]; rename: boolean }
  | { kind: 'choose'; values: number[] }
interface MemoryHistory {
  initial: number[]
  acts: Act[]
}
interface MemoryPlan {
  initial: V[]
  acts: ({ kind: 'options'; values: V[]; rename: boolean } | { kind: 'choose'; values: V[] })[]
}
const pickValues = (ids: number[]) => [...new Set(ids.map((i) => VALUES[i % VALUES.length]!))]
function resolveMemory(h: MemoryHistory): MemoryPlan {
  return {
    initial: pickValues(h.initial),
    acts: h.acts.map((a) =>
      a.kind === 'options'
        ? { kind: 'options', values: pickValues(a.values), rename: a.rename }
        : { kind: 'choose', values: pickValues(a.values) },
    ),
  }
}
const labelOf = (v: V, round: number, rename: boolean) => `${String(v)}${rename ? `#${round}` : ''}`
function modelMemory(plan: MemoryPlan) {
  let options: { value: V; label: string }[] = []
  let chosen: V[] = plan.initial
  const memory = new Map<V, string>()
  const results: { value: V; label: string }[][] = []
  const remember = () => {
    if (!chosen.length) return memory.clear()
    for (const o of options) if (chosen.includes(o.value)) memory.set(o.value, o.label)
    for (const v of memory.keys()) if (!chosen.includes(v)) memory.delete(v)
  }
  remember()
  plan.acts.forEach((act, round) => {
    if (act.kind === 'options')
      options = act.values.map((value) => ({ value, label: labelOf(value, round, act.rename) }))
    else chosen = act.values
    remember()
    const found = options.filter((o) => chosen.includes(o.value))
    const kept = chosen
      .filter((v) => !found.some((o) => o.value === v) && memory.has(v))
      .map((v) => ({ value: v, label: memory.get(v)! }))
    results.push([...found, ...kept])
  })
  return { results }
}
function driveMemory(plan: MemoryPlan, observe: (checkpoint: string, value: unknown) => void) {
  const scope = effectScope()
  try {
    const options = shallowRef<{ value: V; label: string }[]>([])
    const chosen = shallowRef<ReadonlySet<V>>(new Set(plan.initial))
    const result = scope.run(() =>
      useRememberedSelection(
        () => options.value,
        () => chosen.value,
      ),
    )!
    const results: unknown[] = []
    plan.acts.forEach((act, round) => {
      try {
        if (act.kind === 'options')
          options.value = act.values.map((value) => ({
            value,
            label: labelOf(value, round, act.rename),
          }))
        else chosen.value = new Set(act.values)
        results.push(result.value.map((o) => ({ value: o.value, label: o.label })))
      } catch (error) {
        results.push({ threw: String(error) })
      }
    })
    observe('results', results)
  } finally {
    scope.stop()
  }
}
const ids = fc.array(fc.nat({ max: 4 }), { maxLength: 4 })
const memoryArbitrary: fc.Arbitrary<MemoryHistory> = fc.record({
  initial: ids,
  acts: fc.array(
    fc.oneof(
      fc.record({ kind: fc.constant('options' as const), values: ids, rename: fc.boolean() }),
      fc.record({ kind: fc.constant('choose' as const), values: ids }),
    ),
    { minLength: 1, maxLength: 6 },
  ),
})
oracleProperty({
  id: 'remembered-selection',
  law: {
    statement:
      'For every run of option lists and choices, the chosen items are, for each chosen value, the option with it when the options have one (in their order), else the item last seen with it while chosen (in the choice’s order); a value never seen while chosen is left out.',
    authority:
      'useRememberedSelection.ts: "The selected items: from options when they’re in it, else as they were when last seen there … A value that was never in options stays unresolved."',
    limits:
      'Five values (null among them), up to four options and six changes; values unique in a list.',
  },
  owns: ['src/composables/useRememberedSelection.ts'],
  histories: {
    arbitrary: memoryArbitrary,
    states: ['kept after search', 'renamed', 'never seen', 'null value'],
    runs: 400,
    fixedSeeds: [20261204],
    constructed: [
      {
        name: 'Ghana kept when a search replaces the options',
        enters: ['kept after search'],
        build: (): MemoryHistory => ({
          initial: [],
          acts: [
            { kind: 'options', values: [0, 1], rename: false },
            { kind: 'choose', values: [0] },
            { kind: 'options', values: [2], rename: false },
          ],
        }),
      },
      {
        name: 'a value chosen before any options',
        enters: ['never seen'],
        build: (): MemoryHistory => ({
          initial: [3],
          acts: [{ kind: 'options', values: [2], rename: false }],
        }),
      },
      {
        name: 'Unassigned (null) kept',
        enters: ['null value', 'kept after search', 'renamed'],
        build: (): MemoryHistory => ({
          initial: [4],
          acts: [
            { kind: 'options', values: [4, 0], rename: true },
            { kind: 'options', values: [1], rename: false },
          ],
        }),
      },
    ],
  },
  resolve: resolveMemory,
  model: modelMemory,
  reached: (plan) => {
    const out = modelMemory(plan).results
    const opts = plan.acts.filter((a) => a.kind === 'options')
    return [
      ...(out.some((r, i) =>
        r.some((o) => {
          const act = plan.acts
            .slice(0, i + 1)
            .filter((a) => a.kind === 'options')
            .at(-1)
          return !act?.values.includes(o.value)
        }),
      )
        ? ['kept after search']
        : []),
      ...(opts.some((a) => a.kind === 'options' && a.rename) ? ['renamed'] : []),
      ...(plan.initial.some((v) => !opts.some((a) => a.values.includes(v))) ? ['never seen'] : []),
      ...(out.some((r) => r.some((o) => o.value === null)) ? ['null value'] : []),
    ]
  },
  driver: driveMemory,
  check: (_plan, obs, expected) =>
    differs('results', 'remembered', seen(obs, 'results'), expected.results) ?? pass,
  calibrations: [
    {
      name: 'Ghana dropped by the search',
      law: 'remembered',
      history: { constructed: 'Ghana kept when a search replaces the options' },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'results'
            ? { ...o, value: [[], [{ value: 'GH', label: 'GH' }], []] }
            : o,
        ),
    },
  ],
})
