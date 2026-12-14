import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, nextTick, shallowRef } from 'vue'
import DataTable from '../src/components/DataTable/DataTable.vue'
import Column from '../src/components/Column.vue'

// The virtualizer's code is held back, so the table shows its estimate while it loads.
const gate = vi.hoisted(() => {
  let open = () => {}
  const ready = new Promise<void>((resolve) => (open = resolve))
  return { ready, open: () => open() }
})
vi.mock('../src/composables/useVirtualizer', async (importOriginal) => {
  await gate.ready
  return importOriginal()
})

const data = Array.from({ length: 1000 }, (_, i) => ({ id: i, name: `Row ${i}` }))
const columns = {
  columns: ({ columnData }: { columnData: unknown }) => [
    h(Column as never, { data: columnData, field: 'name', label: 'Name' }),
  ],
}
const cell = (text: string) =>
  [...document.querySelectorAll('.ui-datatable-td')].find((td) => td.textContent?.trim() === text)

test('a table whose stackedBreakpoint changes after mounting stacks or unstacks with it', async () => {
  const breakpoint = shallowRef('1px')
  const screen = await render(() =>
    h(
      DataTable as never,
      { data: data.slice(0, 2), rowKey: 'id', stackedBreakpoint: breakpoint.value },
      columns,
    ),
  )
  await nextTick()
  const root = screen.container.querySelector<HTMLElement>('.ui-datatable')!
  expect(root.hasAttribute('data-stacked')).toBe(false)
  breakpoint.value = '99999px'
  await vi.waitFor(() => expect(root.hasAttribute('data-stacked')).toBe(true))
  breakpoint.value = '1px'
  await vi.waitFor(() => expect(root.hasAttribute('data-stacked')).toBe(false))
  screen.unmount()
})

test('a hovered row lets go of its highlight when the table stacks', async () => {
  const breakpoint = shallowRef('1px')
  const screen = await render(() =>
    h(
      DataTable as never,
      { data: data.slice(0, 3), rowKey: 'id', stackedBreakpoint: breakpoint.value },
      columns,
    ),
  )
  await userEvent.hover(cell('Row 1')!)
  await vi.waitFor(() => expect(document.querySelector('[data-indicated]')).not.toBeNull())
  breakpoint.value = '99999px'
  await vi.waitFor(() => expect(document.querySelector('[data-indicated]')).toBeNull())
  screen.unmount()
})

test('a virtualized table scrolled before its virtualizer loads shows the rows in view', async () => {
  const screen = await render(() =>
    h(
      DataTable as never,
      { data, rowKey: 'id', scrollHeight: '300px', virtualize: { itemSize: 36 } },
      columns,
    ),
  )
  await vi.waitFor(() => expect(cell('Row 0')).toBeTruthy())
  const body = screen.container.querySelector<HTMLElement>('.ui-datatable-scroll-y')!
  body.scrollTop = 500 * 36
  await vi.waitFor(() => expect(cell('Row 502')).toBeTruthy())
  expect(cell('Row 0')).toBeFalsy()
  gate.open()
})
