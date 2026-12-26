import '../src/style.css'
import { afterEach, expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, shallowRef } from 'vue'
import DataTable from '../src/components/DataTable/DataTable.vue'
import Column from '../src/components/Column.vue'

afterEach(() => {
  document.body.innerHTML = ''
  scrollTo(0, 0)
})

const people = Array.from({ length: 300 }, (_, i) => ({ id: `p${i}`, name: `Person ${i}` }))
type Table = { scrollToRow: (key: string | number, align?: string) => Promise<void> }

async function mount(props: Record<string, unknown>) {
  const table = shallowRef<Table | null>(null)
  await render(() =>
    h(
      DataTable as never,
      {
        ref: (el: unknown) => (table.value = el as Table | null),
        data: people,
        rowKey: 'id',
        ...props,
      },
      { columns: () => h(Column as never, { field: 'name', label: 'Name' }) },
    ),
  )
  return table.value!
}
const rowOf = (key: string) =>
  document.querySelector<HTMLElement>(`.ui-datatable-tbody [data-row-key="${key}"]`)
/** Whether the row is whole inside the scrolling body, or the window without one. */
function inView(key: string) {
  const row = rowOf(key)?.getBoundingClientRect()
  if (!row) return false
  const body = document.querySelector('.ui-datatable-tbody')!.closest('table')!.parentElement!
  const box = body.scrollHeight > body.clientHeight + 1 ? body.getBoundingClientRect() : null
  const top = Math.max(box?.top ?? 0, 0)
  const bottom = Math.min(box?.bottom ?? innerHeight, innerHeight)
  return row.top >= top - 1 && row.bottom <= bottom + 1
}

test('scrollToRow brings a row into view, in a box, a virtual list and the page', async () => {
  for (const props of [
    { scrollHeight: '300px' },
    { scrollHeight: '300px', virtualize: true },
    { scrollHeight: '300px', virtualize: { itemSize: 40 } },
    {},
  ]) {
    const table = await mount(props)
    expect(inView('p240'), JSON.stringify(props)).toBe(false)
    await table.scrollToRow('p240')
    await expect.poll(() => inView('p240'), { message: JSON.stringify(props) }).toBe(true)
    await table.scrollToRow('p3', 'center')
    await expect.poll(() => inView('p3')).toBe(true)
    document.body.innerHTML = ''
  }
})

test('scrollToRow turns to the row its sort puts on another page', async () => {
  const pages: number[] = []
  const table = await mount({
    rows: 10,
    'onUpdate:page': (page: number) => pages.push(page),
  })
  expect(rowOf('p47')).toBeNull()
  await table.scrollToRow('p47')
  expect(pages).toEqual([5])
  await expect.poll(() => inView('p47')).toBe(true)
  // Already there, and a key that isn't in the data: nothing changes.
  await table.scrollToRow('p41')
  await table.scrollToRow('nobody')
  expect(pages).toEqual([5])
})

test('scrollToRow leaves Tab at the row it went to', async () => {
  const table = await mount({ scrollHeight: '300px', selectable: true, selectionMode: 'row' })
  await table.scrollToRow('p120')
  await expect.poll(() => rowOf('p120')!.tabIndex).toBe(0)
  expect(rowOf('p0')!.tabIndex).toBe(-1)
})
