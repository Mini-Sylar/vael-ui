<template>
  <div class="bt">
    <p class="bt-caption" :id="captionId">{{ caption }}</p>
    <div class="bt-scroll">
      <table :aria-describedby="captionId">
        <thead>
          <tr>
            <th scope="col" class="bt-label">{{ labelTitle }}</th>
            <th v-for="col in columns" :key="col.id" scope="col" :data-ours="col.ours || undefined">
              {{ col.label }}
            </th>
            <th v-if="verdict" scope="col" class="bt-verdict">
              {{ t('benchmarks.verdictTitle') }}
            </th>
          </tr>
        </thead>
        <tbody v-for="(group, g) in groups" :key="group.label ?? g">
          <tr v-if="group.label" class="bt-group">
            <th :colspan="columns.length + (verdict ? 2 : 1)" scope="colgroup">
              {{ group.label }}
            </th>
          </tr>
          <tr v-for="row in group.rows" :key="row.label" :data-ours-row="row.ours || undefined">
            <th scope="row" class="bt-label">
              {{ row.label
              }}<span v-if="row.mark" class="bt-mark" aria-hidden="true">{{
                row.mark === true ? '*' : row.mark
              }}</span>
            </th>
            <td
              v-for="col in columns"
              :key="col.id"
              :data-ours="col.ours || undefined"
              :data-best="isBest(row, col.id) || undefined"
            >
              {{ row.values[col.id] == null ? '–' : (col.format ?? format)(row.values[col.id]!) }}
            </td>
            <td v-if="verdict" class="bt-verdict" :data-good="verdictOf(row)?.good || undefined">
              {{ verdictOf(row)?.text ?? '–' }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useId } from 'vue'
import { useI18n } from 'vue-i18n'

export interface BenchColumn {
  id: string
  label: string
  ours?: boolean
  /** This column's own direction and format, in a table whose rows are libraries. */
  higherWins?: boolean
  format?: (value: number) => string
}
export interface BenchRow {
  label: string
  values: Partial<Record<string, number>>
  /** Footnoted with an asterisk. */
  /** A footnote mark after the label: `true` is `*`. */
  mark?: boolean | string
  /** Our row, in a table whose rows are libraries. */
  ours?: boolean
}

const props = defineProps<{
  caption: string
  labelTitle: string
  columns: BenchColumn[]
  groups: { label?: string; rows: BenchRow[] }[]
  format: (value: number) => string
  higherWins?: boolean
  /** Compares this column with the best of the columns not marked `ours`. */
  verdict?: string
  /** Wording for the verdict: speed says faster/slower, size smaller/larger. */
  verdictWords?: 'speed' | 'size'
  /** `column` when rows are libraries: the best is marked down each column. */
  bestAcross?: 'row' | 'column'
}>()

const { t, locale } = useI18n()
const captionId = useId()

const better = (a: number, b: number) => (props.higherWins ? a > b : a < b)
function best(row: BenchRow) {
  let winner: string | undefined
  for (const col of props.columns) {
    const value = row.values[col.id]
    if (value != null && (winner == null || better(value, row.values[winner]!))) winner = col.id
  }
  return winner
}

function bestInColumn(id: string) {
  const values = props.groups.flatMap((group) => group.rows.map((row) => row.values[id]))
  const present = values.filter((value) => value != null)
  if (!present.length) return undefined
  const higher = props.columns.find((col) => col.id === id)?.higherWins ?? props.higherWins
  return higher ? Math.max(...present) : Math.min(...present)
}
const isBest = (row: BenchRow, id: string) =>
  props.bestAcross === 'column'
    ? row.values[id] != null && row.values[id] === bestInColumn(id)
    : best(row) === id

// Ours against the best of the rest, as a multiple; within 5% is a tie.
function verdictOf(row: BenchRow) {
  if (!props.verdict) return null
  const ours = row.values[props.verdict]
  const rest = props.columns
    .filter((col) => !col.ours)
    .map((col) => row.values[col.id])
    .filter((value) => value != null)
  if (ours == null || !rest.length) return null
  const theirs = props.higherWins ? Math.max(...rest) : Math.min(...rest)
  const ratio = props.higherWins ? ours / theirs : theirs / ours
  const x = `${new Intl.NumberFormat(locale.value, { maximumFractionDigits: 1 }).format(ratio >= 1 ? ratio : 1 / ratio)}×`
  if (Math.abs(ratio - 1) < 0.05) return { good: false, text: t('benchmarks.tie') }
  const size = props.verdictWords === 'size'
  return ratio > 1
    ? { good: true, text: t(size ? 'benchmarks.smallerShort' : 'benchmarks.fasterShort', { x }) }
    : { good: false, text: t(size ? 'benchmarks.largerShort' : 'benchmarks.slowerShort', { x }) }
}
</script>

<style scoped>
.bt-caption {
  margin: 0 0 0.6rem;
  font-size: 0.8125rem;
  color: var(--ui-text-muted);
}

.bt-scroll {
  overflow-x: auto;
  border-block: 1px solid var(--ui-border);
}

.bt table {
  inline-size: 100%;
  margin: 0;
  border-collapse: collapse;
  font-size: 0.875rem;
  font-variant-numeric: tabular-nums;
}

.bt :is(th, td) {
  padding: 0.65rem 0.9rem;
  border: 0;
  background: none;
  text-align: end;
  white-space: nowrap;
  vertical-align: baseline;
}

.bt thead th {
  padding-block: 0.8rem 0.6rem;
  font-size: 0.75rem;
  font-weight: 500;
  color: var(--ui-text-muted);
}

.bt tbody tr + tr :is(th, td) {
  border-block-start: 1px solid color-mix(in oklch, var(--ui-border) 55%, transparent);
}

/* The scenario column reads left to right and stays put while the numbers scroll on a phone. */
.bt .bt-label {
  position: sticky;
  inset-inline-start: 0;
  z-index: 1;
  padding-inline-start: 0;
  text-align: start;
  font-weight: 400;
  color: var(--ui-text);
  background: var(--ui-surface);
}

.bt-mark {
  margin-inline-start: 0.1rem;
  color: var(--ui-text-muted);
}

.bt .bt-group th {
  padding-block: 1.5rem 0.5rem;
  padding-inline-start: 0;
  border: 0;
  text-align: start;
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.01em;
  color: var(--ui-text);
}

.bt td {
  color: var(--ui-text-muted);
}

/* Ours: a tinted column from header to last row. */
.bt [data-ours] {
  font-weight: 600;
  color: var(--ui-text);
  background: color-mix(in oklch, var(--docs-accent, var(--ui-primary)) 6%, transparent);
}

.bt thead [data-ours] {
  color: var(--ui-text);
}

/* Ours, in a table whose rows are libraries: the row is tinted instead. */
.bt [data-ours-row] :is(th, td) {
  font-weight: 600;
  color: var(--ui-text);
  background: color-mix(in oklch, var(--docs-accent, var(--ui-primary)) 6%, transparent);
}

/* The best in each row: the accent dot before the number. */
.bt td[data-best]::before {
  content: '';
  display: inline-block;
  inline-size: 0.4rem;
  block-size: 0.4rem;
  margin-inline-end: 0.4rem;
  border-radius: 50%;
  vertical-align: 0.1em;
  background: var(--docs-accent, var(--ui-primary));
}

.bt td[data-best] {
  color: var(--ui-text);
}

.bt .bt-verdict {
  padding-inline-end: 0;
  min-inline-size: 7rem;
}

.bt td.bt-verdict {
  font-weight: 500;
}

.bt td.bt-verdict[data-good] {
  color: var(--docs-accent-ink, var(--ui-text));
}
</style>
