// Rows leaving or arriving slide the rest, and the table's box eases its height with them: a group
// folding never leaves its rows hanging past a box that already shrank, where they'd be clipped.
import '../src/style.css'
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, shallowRef } from 'vue'
import type { Component } from 'vue'
import DataTable from '../src/components/DataTable/DataTable.vue'
import { isWebKit } from './utils/keys'
import { inLastMoment } from './utils/lastMoment'

const all = Array.from({ length: 8 }, (_, i) => ({ id: i, name: `Person ${i}` }))

// Safari reads a row's place a millisecond off the box's: up to 4px at full speed.
const slack = isWebKit ? 5 : 2

async function watchEdge(change: () => void) {
  let worst = -Infinity
  change()
  for (let frame = 0; frame < 30; frame++) {
    await new Promise(requestAnimationFrame)
    // The scroll strip clips the rows.
    const table = document.querySelector<HTMLElement>('.ui-datatable-scroll-x')!
    const rows = [...table.querySelectorAll<HTMLElement>('tbody tr')].filter(
      (row) => getComputedStyle(row).display !== 'none',
    )
    const last = rows.at(-1)!
    if (inLastMoment(last)) continue
    worst = Math.max(
      worst,
      last.getBoundingClientRect().bottom - table.getBoundingClientRect().bottom,
    )
  }
  return worst
}

test('a group folding and unfolding keeps its last row inside the table', async () => {
  const data = shallowRef(all)
  render(
    () =>
      h(
        DataTable as Component,
        { data: data.value, rowKey: (row: { id: number }) => row.id, 'aria-label': 'People' },
        {
          columns: ({ Column }: { Column: Component }) => [
            h(Column, { field: 'name', label: 'Name' }),
          ],
        },
      ),
    // Real row transitions: the slide and the leaving rows are what's measured.
    { global: { stubs: { transition: false, 'transition-group': false } } },
  )
  await new Promise((r) => setTimeout(r, 300))
  // Rows 1 to 3 fold away (a group), the rest slide up.
  expect(
    await watchEdge(() => (data.value = all.filter((row) => row.id === 0 || row.id > 3))),
  ).toBeLessThan(slack)
  await new Promise((r) => setTimeout(r, 300))
  // And open again: no empty band under rows sliding down, and nothing past the edge.
  expect(await watchEdge(() => (data.value = all))).toBeLessThan(slack)
})

test('rows sliding over rows that just arrived cover them, not show through them', async () => {
  const data = shallowRef(all.filter((row) => row.id === 0 || row.id > 3))
  render(
    () =>
      h(
        DataTable as Component,
        { data: data.value, rowKey: (row: { id: number }) => row.id, 'aria-label': 'People' },
        {
          columns: ({ Column }: { Column: Component }) => [
            h(Column, { field: 'name', label: 'Name' }),
          ],
        },
      ),
    { global: { stubs: { transition: false, 'transition-group': false } } },
  )
  await new Promise((r) => setTimeout(r, 300))
  data.value = all
  let sliding = 0
  for (let frame = 0; frame < 20; frame++) {
    await new Promise(requestAnimationFrame)
    for (const row of document.querySelectorAll<HTMLElement>('.ui-datatable-row-move')) {
      sliding++
      expect(getComputedStyle(row).backgroundColor).not.toBe('rgba(0, 0, 0, 0)')
    }
  }
  expect(sliding).toBeGreaterThan(0)
})
