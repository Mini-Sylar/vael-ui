// The virtualizer loads apart: a DataTable that doesn't virtualize never fetches it, and one that
// does draws its first rows before it arrives and keeps those same rows once it has.
import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h } from 'vue'
import DataTable from '../src/components/DataTable/DataTable.vue'
import DataTableVirtualizeFixture from './fixtures/DataTableVirtualizeFixture.vue'

const fetched = () =>
  performance.getEntriesByType('resource').some((entry) => entry.name.includes('useVirtualizer'))
const indices = (root: Element) =>
  [...root.querySelectorAll<HTMLElement>('[data-virtual-index]')].map((el) =>
    Number(el.dataset.virtualIndex),
  )

test('a table that does not virtualize never fetches the virtualizer', async () => {
  const data = Array.from({ length: 300 }, (_, i) => ({ id: i, name: `Row ${i}` }))
  const screen = await render(() =>
    h(
      DataTable as never,
      { data, rowKey: 'id' },
      { columns: ({ Column }: { Column: never }) => h(Column, { field: 'name', label: 'Name' }) },
    ),
  )
  await vi.waitFor(() => expect(screen.container.textContent).toContain('Row 9'))
  expect(fetched()).toBe(false)
  screen.unmount()
})

test('a virtualized table draws its first rows before the virtualizer arrives, then keeps them', async () => {
  const rendering = render(DataTableVirtualizeFixture, { props: { rowCount: 2000 } })
  // Before it has arrived (read at once: a cached one is quick): the top, between the two spacers.
  expect(fetched()).toBe(false)
  const early = indices(document.body)
  expect(early[0]).toBe(0)
  expect(early.length).toBeGreaterThan(0)
  expect(early.length).toBeLessThan(100)
  expect(document.querySelectorAll('.ui-datatable-tr--spacer').length).toBe(2)
  const screen = await rendering
  const firstRow = screen.container.querySelector('[data-virtual-index="0"]')

  await vi.waitFor(() => expect(fetched()).toBe(true))
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  // The same row, patched in place, not drawn again.
  expect(screen.container.querySelector('[data-virtual-index="0"]')).toBe(firstRow)
  expect(indices(screen.container).length).toBeLessThan(100)
  // Rows drawn before it arrived still report their real height to it.
  const rowHeight = firstRow!.getBoundingClientRect().height
  const scroller = screen.container.querySelector<HTMLElement>('.ui-datatable-scroll-y')!
  const body = () => scroller.querySelector('tbody')!.getBoundingClientRect().height
  expect(rowHeight).toBeLessThan(40)
  await vi.waitFor(() => expect(body()).toBeLessThan(2000 * 40))

  const scrollEl = screen.container.querySelector<HTMLElement>('.ui-datatable-scroll-y')!
  scrollEl.scrollTop = 20000
  scrollEl.dispatchEvent(new Event('scroll'))
  await vi.waitFor(() => expect(Math.max(...indices(screen.container))).toBeGreaterThan(200))
})
