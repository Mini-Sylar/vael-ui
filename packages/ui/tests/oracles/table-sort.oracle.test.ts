/**
 * This oracle owns DataTable's promise that a sorted column puts its rows in order, checked on the
 * order of row ids `sortRows` returns, which is what the table draws. It owns
 * `src/composables/tableSort.ts`.
 *
 * ```ts
 * sortRows(rows, 'amount', 'asc')  // → 1, 2, 3, then the empty cells
 * sortRows(rows, 'name', 'asc')    // → "item 2" before "item 10", "a" and "A" side by side
 * ```
 *
 * A number that isn't one is where it goes wrong. `NaN - 2` is `NaN`, which `sort` reads as
 * "equal to everything", so one `NaN` cell (a `parseFloat` of an empty field) can leave 3 above 1
 * in the rest of the column. An invalid `Date` does the same.
 *
 * For every column of numbers, text, booleans or dates with empty cells among them, ascending puts
 * the values in order (numbers and dates by value, false before true, text as the collator reads
 * it, numerals by number) and the empty cells after them; descending reverses the values and keeps
 * the empty cells last; rows with equal values keep their order either way. A `null`, an
 * `undefined`, a `NaN` and an invalid date are all empty cells.
 *
 * The model splits the empty cells off and sorts the rest by a key of its own; text goes through
 * the platform's collator with DataTable's options, the order the code claims.
 *
 * Limits: ten rows; a column of several types orders dates with dates and numbers with numbers,
 * everything else as text. Empty cells stay last both ways: decision by Mini-Sylar (GitHub
 * Mini-Sylar), 2026-12-04.
 */
import fc from 'fast-check'
import { differs, oracleProperty, pass } from '@tanstack/oracles'
import { sortRows } from '../../src/composables/tableSort'

const KINDS = ['number', 'text', 'boolean', 'date', 'mixed'] as const
type Kind = (typeof KINDS)[number]
interface History {
  kind: Kind
  cells: number[]
  dir: 'asc' | 'desc'
}
type Row = { id: number; v: unknown }
interface Plan {
  kind: Kind
  rows: Row[]
  dir: 'asc' | 'desc'
}

// Each kind's cells, drawn by index; the last four are empty cells of every sort.
const TEXT = ['a', 'A', 'b', 'item 2', 'item 10', 'é', 'e', '10', '9']
const POOLS: Record<Kind, unknown[]> = {
  number: [-3, 0, 1, 2, 2, 10, 1.5, Number.NaN, null, undefined, -10, 1.25],
  text: [...TEXT, null, undefined],
  boolean: [true, false, null, undefined],
  date: [
    new Date(Date.UTC(2027, 0, 1)),
    new Date(Date.UTC(2026, 5, 1)),
    new Date(Date.UTC(2026, 5, 1)),
    new Date(Number.NaN),
    null,
    undefined,
  ],
  // A column of several types: dates with dates and numbers with numbers by value, the rest as text.
  mixed: [new Date(Date.UTC(2027, 0, 1)), new Date(Date.UTC(2026, 0, 1)), 'a', 5, 30, true, null],
}
function resolve(h: History): Plan {
  const pool = POOLS[h.kind]
  return {
    kind: h.kind,
    dir: h.dir,
    rows: h.cells.map((c, id) => ({ id, v: pool[c % pool.length] })),
  }
}

// --- The model. ------------------------------------------------------------------------------------

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
const empty = (v: unknown) =>
  v == null ||
  (typeof v === 'number' && Number.isNaN(v)) ||
  (v instanceof Date && Number.isNaN(v.getTime()))
function order(kind: Kind, a: unknown, b: unknown) {
  if (kind === 'number' || (typeof a === 'number' && typeof b === 'number'))
    return Math.sign(Number(a) - Number(b))
  if (a instanceof Date && b instanceof Date) return Math.sign(a.getTime() - b.getTime())
  if (kind === 'boolean') return Number(a) - Number(b)
  return collator.compare(String(a), String(b))
}
function model(plan: Plan): { ids: number[]; hasEmpty: boolean; hasBroken: boolean } {
  const values = plan.rows.filter((r) => !empty(r.v))
  const empties = plan.rows.filter((r) => empty(r.v))
  const sign = plan.dir === 'asc' ? 1 : -1
  // Stable: equal values by row id.
  values.sort((x, y) => order(plan.kind, x.v, y.v) * sign || x.id - y.id)
  const ids = [...values, ...empties].map((r) => r.id)
  return {
    ids,
    hasEmpty: empties.length > 0,
    hasBroken: plan.rows.some(
      (r) => (typeof r.v === 'number' && Number.isNaN(r.v)) || (r.v instanceof Date && empty(r.v)),
    ),
  }
}

// --- The driver. -----------------------------------------------------------------------------------

function driver(plan: Plan, observe: (checkpoint: string, value: unknown) => void) {
  try {
    observe(
      'ids',
      sortRows(plan.rows, 'v', plan.dir).map((r) => r.id),
    )
  } catch (error) {
    observe('ids', { threw: String(error) })
  }
}
const seen = (obs: readonly { checkpoint: string; value: unknown }[], at: string) =>
  obs.find((o) => o.checkpoint === at)?.value

// --- Histories. ------------------------------------------------------------------------------------

const arbitrary: fc.Arbitrary<History> = fc.record({
  kind: fc.constantFrom(...KINDS),
  cells: fc.array(fc.nat({ max: 13 }), { minLength: 0, maxLength: 10 }),
  dir: fc.constantFrom('asc' as const, 'desc' as const),
})
const constructed = [
  {
    // 10, NaN, 1, 2, 2, -3: the NaN sits between the numbers it should not split.
    name: 'a NaN among the numbers',
    enters: ['broken value', 'empty cells'],
    build: (): History => ({ kind: 'number', cells: [5, 7, 2, 3, 4, 0], dir: 'asc' }),
  },
  {
    name: 'an invalid date among the dates',
    enters: ['broken value', 'empty cells'],
    build: (): History => ({ kind: 'date', cells: [0, 3, 1, 2, 0], dir: 'desc' }),
  },
  {
    name: 'numerals and accents in text',
    enters: ['empty cells'],
    build: (): History => ({ kind: 'text', cells: [4, 3, 9, 1, 0, 5, 6, 10], dir: 'asc' }),
  },
]
const histories = {
  arbitrary,
  states: ['broken value', 'empty cells'],
  runs: 400,
  fixedSeeds: [20261204],
  constructed,
}
const reached = (_plan: Plan, _trace: unknown, expected: ReturnType<typeof model>) => [
  ...(expected.hasBroken ? ['broken value'] : []),
  ...(expected.hasEmpty ? ['empty cells'] : []),
]

// --- The law. --------------------------------------------------------------------------------------

oracleProperty({
  id: 'table-sort-order',
  law: {
    statement:
      'For every column of numbers, text, booleans or dates with empty cells among them, ascending puts the values in order and the empty cells after them, descending reverses the values with the empty cells still last, and rows with equal values keep their order; null, undefined, NaN and an invalid date are empty cells.',
    authority:
      'DataTable.vue: "A data grid with sorting" (docs description); the comparator orders numbers, booleans and dates by value and text through Intl.Collator({ numeric: true, sensitivity: "base" }), "empty last" (null and undefined); Array.prototype.sort is stable (ECMA-262).',
    limits:
      'Up to ten rows; a mixed column orders a date against a date and a number against a number by value, anything else as text. Empty cells stay last both ways: decision by Mini-Sylar (GitHub Mini-Sylar), 2026-12-04.',
  },
  owns: ['src/composables/tableSort.ts'],
  histories,
  resolve,
  model,
  reached,
  driver,
  check: (_plan, obs, expected) => differs('ids', 'order', seen(obs, 'ids'), expected.ids) ?? pass,
  calibrations: [
    {
      name: 'the rows left as they came',
      law: 'order',
      history: { constructed: 'a NaN among the numbers' },
      corrupt: (trace) =>
        trace.map((o) => (o.checkpoint === 'ids' ? { ...o, value: [0, 1, 2, 3, 4, 5] } : o)),
    },
  ],
})
