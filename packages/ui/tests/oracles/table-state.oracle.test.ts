/**
 * This oracle owns DataTable's paging, its select-all box and its column order, checked on the
 * rows a page shows, the header box's state and the selection a click on it leaves, and the
 * columns in the order they're drawn. It owns `src/composables/tableState.ts`.
 *
 * ```ts
 * pageRows(rows, 5, clampPage(9, pageCount(25, 5)))    // → rows 21–25, the last page
 * toggleAll(keys, chosen)                              // → every key in, or all out when all were
 * orderColumns(columns, ['b', 'a'])                    // → b, a, then the rest as registered
 * ```
 *
 * The edges are where it goes wrong: a page past the end after the data shrinks, a selection that
 * still holds keys of rows that left, and a saved column order with fields the table doesn't have
 * or the same field twice.
 *
 * For every row count, page size and page, the rows shown are the clamped page's rows, every row
 * on exactly one page, at least one page. For every set of keys and selection, the box is checked
 * when every key is selected and mixed when some are; a click selects every key unless all are,
 * then clears them, and keys of rows not in the table stay as they were. For every column order,
 * each registered column is drawn once: those named in the order first, by their first mention,
 * then the rest as registered; a move puts the column at the clamped index.
 *
 * The model chunks rows into pages and works on plain arrays; it never calls production.
 *
 * Limits: whole-number page sizes and pages; keys and fields are small integers.
 */
import fc from 'fast-check'
import { differs, oracleProperty, pass } from '@tanstack/oracles'
import {
  clampPage,
  moveField,
  orderColumns,
  pageCount,
  pageRows,
  selectAllState,
  toggleAll,
} from '../../src/composables/tableState'

interface History {
  total: number
  perPage: number
  page: number
  keys: number[]
  chosen: number[]
  columns: number
  order: number[]
  move: number
  to: number
}
type Plan = History

// --- The model. ------------------------------------------------------------------------------------

interface Expected {
  pages: number
  shown: number[]
  state: { all: boolean; some: boolean }
  afterAll: number[]
  drawn: number[]
  moved: number[] | null
  states: string[]
}
function model(p: Plan): Expected {
  const rows = Array.from({ length: p.total }, (_, i) => i)
  const chunks: number[][] = []
  if (p.perPage)
    for (let i = 0; i < rows.length; i += p.perPage) chunks.push(rows.slice(i, i + p.perPage))
  else chunks.push(rows)
  if (!chunks.length) chunks.push([])
  const at = p.page < 1 ? 0 : Math.min(p.page, chunks.length) - 1
  const keys = new Set(p.keys)
  const chosen = new Set(p.chosen)
  const all = keys.size > 0 && [...keys].every((k) => chosen.has(k))
  const some = [...keys].some((k) => chosen.has(k))
  const afterAll = [...new Set([...chosen, ...keys])].filter((k) => !all || !keys.has(k))
  const fields = Array.from({ length: p.columns }, (_, i) => i)
  const named = [...new Set(p.order)].filter((f) => f < p.columns)
  const drawn = p.order.length ? [...named, ...fields.filter((f) => !named.includes(f))] : fields
  let moved: number[] | null = null
  if (drawn.includes(p.move)) {
    const rest = drawn.filter((f) => f !== p.move)
    const to = Math.min(Math.max(p.to, 0), rest.length)
    moved = [...rest.slice(0, to), p.move, ...rest.slice(to)]
  }
  const states = [
    ...(p.page > chunks.length ? ['page past the end'] : []),
    ...(p.page < 1 ? ['page before the first'] : []),
    ...(!p.perPage ? ['no paging'] : []),
    ...(all ? ['all selected'] : []),
    ...(p.chosen.some((k) => !keys.has(k)) ? ['stale keys'] : []),
    ...(p.order.length !== new Set(p.order).size ? ['field named twice'] : []),
    ...(p.order.some((f) => f >= p.columns) ? ['unknown field'] : []),
    ...(moved === null ? ['move of an absent column'] : []),
  ]
  return {
    pages: chunks.length,
    shown: chunks[at]!,
    state: { all, some },
    afterAll: afterAll.sort((a, b) => a - b),
    drawn,
    moved,
    states,
  }
}

// --- The driver. -----------------------------------------------------------------------------------

const attempt = <R>(run: () => R): R | { threw: string } => {
  try {
    return run()
  } catch (error) {
    return { threw: String(error) }
  }
}
function driver(p: Plan, observe: (checkpoint: string, value: unknown) => void) {
  const rows = Array.from({ length: p.total }, (_, i) => i)
  const pages = attempt(() => pageCount(rows.length, p.perPage))
  observe('pages', pages)
  observe(
    'shown',
    attempt(() => pageRows(rows, p.perPage, clampPage(p.page, pages as number))),
  )
  const keys = new Set<string | number>(p.keys)
  const chosen = new Set<string | number>(p.chosen)
  observe(
    'state',
    attempt(() => selectAllState(keys, chosen)),
  )
  observe(
    'after all',
    attempt(() => [...toggleAll(keys, chosen)].sort((a, b) => +a - +b)),
  )
  const columns = Array.from({ length: p.columns }, (_, field) => ({ field }))
  const drawn = attempt(() => orderColumns(columns, p.order).map((c) => c.field))
  observe('drawn', drawn)
  observe(
    'moved',
    attempt(() => moveField(drawn as number[], p.move, p.to)),
  )
}
const seen = (obs: readonly { checkpoint: string; value: unknown }[], at: string) =>
  obs.find((o) => o.checkpoint === at)?.value

// --- Histories. ------------------------------------------------------------------------------------

const arbitrary: fc.Arbitrary<History> = fc.record({
  total: fc.nat({ max: 30 }),
  perPage: fc.nat({ max: 8 }),
  page: fc.integer({ min: -1, max: 9 }),
  keys: fc.array(fc.nat({ max: 7 }), { maxLength: 6 }),
  chosen: fc.array(fc.nat({ max: 9 }), { maxLength: 6 }),
  columns: fc.nat({ max: 5 }),
  order: fc.array(fc.nat({ max: 6 }), { maxLength: 6 }),
  move: fc.nat({ max: 6 }),
  to: fc.integer({ min: -2, max: 7 }),
})
const base: History = {
  total: 25,
  perPage: 5,
  page: 2,
  keys: [1, 2, 3],
  chosen: [1],
  columns: 4,
  order: [],
  move: 0,
  to: 2,
}
const constructed = [
  {
    // 25 rows, 5 a page: page 9 shows the last page.
    name: 'a page past the end',
    enters: ['page past the end'],
    build: (): History => ({ ...base, page: 9 }),
  },
  {
    name: 'a page before the first, no paging',
    enters: ['page before the first', 'no paging'],
    build: (): History => ({ ...base, page: -1, perPage: 0 }),
  },
  {
    // Keys 1–3 all chosen, plus 8 from a row that left: a click clears 1–3 and keeps 8.
    name: 'all selected with a stale key',
    enters: ['all selected', 'stale keys'],
    build: (): History => ({ ...base, chosen: [1, 2, 3, 8] }),
  },
  {
    // A saved order naming column 2 twice and a column 6 the table doesn't have.
    name: 'an order with a field twice and an unknown one',
    enters: ['field named twice', 'unknown field'],
    build: (): History => ({ ...base, order: [2, 6, 2, 0] }),
  },
  {
    name: 'a move of a column that is not there',
    enters: ['move of an absent column'],
    build: (): History => ({ ...base, move: 6 }),
  },
]
const histories = {
  arbitrary,
  states: [
    'page past the end',
    'page before the first',
    'no paging',
    'all selected',
    'stale keys',
    'field named twice',
    'unknown field',
    'move of an absent column',
  ],
  runs: 400,
  fixedSeeds: [20261204],
  constructed,
}
const reached = (_p: Plan, _t: unknown, e: Expected) => e.states
const shared = { histories, resolve: (h: History) => h, model, reached, driver }

// --- The laws. -------------------------------------------------------------------------------------

oracleProperty({
  id: 'table-paging',
  law: {
    statement:
      'For every row count, page size and page, there is at least one page, every row is on exactly one page, and the rows shown are those of the page clamped to the first and the last.',
    authority:
      'DataTable.vue: `rows` "Rows per page"; the page is kept within 1 and the page count ("watch(totalPages)" moves a page past the end back to the last); WAI-ARIA APG, grid: a paged grid shows one page of rows.',
    limits: 'Whole-number page sizes and pages; not `lazy` (a lazy table is handed one page).',
  },
  owns: [
    'src/composables/tableState.ts#pageCount',
    'src/composables/tableState.ts#clampPage',
    'src/composables/tableState.ts#pageRows',
  ],
  ...shared,
  check: (_p, obs, e) =>
    differs('pages', 'paging', seen(obs, 'pages'), e.pages) ??
    differs('shown', 'paging', seen(obs, 'shown'), e.shown) ??
    pass,
  calibrations: [
    {
      name: 'the first page shown for a page past the end',
      law: 'paging',
      history: { constructed: 'a page past the end' },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'shown' ? { ...o, value: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] } : o,
        ),
    },
  ],
})

oracleProperty({
  id: 'table-select-all',
  law: {
    statement:
      'For every set of row keys and selection, the select-all box is checked when every key is selected and there is one, and mixed when some are; a click selects every key unless all are, then clears them, and leaves every other selected key as it was.',
    authority:
      'DataTable.vue: "Computed from sortedData not data: app owns bulk-selection policy, DataTable owns mechanism"; WAI-ARIA APG, checkbox (mixed): a select-all box is checked when all are, mixed when some are, and a click checks all unless all are checked.',
    limits: 'Keys are small integers; up to six rows.',
  },
  owns: ['src/composables/tableState.ts#selectAllState', 'src/composables/tableState.ts#toggleAll'],
  ...shared,
  check: (_p, obs, e) =>
    differs('state', 'select-all', seen(obs, 'state'), e.state) ??
    differs('after all', 'select-all', seen(obs, 'after all'), e.afterAll) ??
    pass,
  calibrations: [
    {
      name: 'a stale key dropped by the click',
      law: 'select-all',
      history: { constructed: 'all selected with a stale key' },
      corrupt: (trace) =>
        trace.map((o) => (o.checkpoint === 'after all' ? { ...o, value: [] } : o)),
    },
  ],
})

oracleProperty({
  id: 'table-column-order',
  law: {
    statement:
      'For every set of columns and saved order, each registered column is drawn exactly once: those the order names first, by their first mention, then the rest as registered; a move puts the column at the index given, clamped to the ends, and a move of a column that is not there changes nothing.',
    authority:
      'DataTable.vue: `columnOrder` "Column `field`s in display order. When empty, columns follow their `<Column>` order"; "Anything registered but not in the saved order keeps its DOM position".',
    limits: 'Up to five columns; fields are small integers.',
  },
  owns: ['src/composables/tableState.ts#orderColumns', 'src/composables/tableState.ts#moveField'],
  ...shared,
  check: (_p, obs, e) =>
    differs('drawn', 'columns', seen(obs, 'drawn'), e.drawn) ??
    differs('moved', 'columns', seen(obs, 'moved'), e.moved) ??
    pass,
  calibrations: [
    {
      name: 'a column left out',
      law: 'columns',
      history: { constructed: 'a move of a column that is not there' },
      corrupt: (trace) =>
        trace.map((o) => (o.checkpoint === 'drawn' ? { ...o, value: [0, 1, 2] } : o)),
    },
  ],
})
