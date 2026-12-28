import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { expect, test, vi } from 'vitest'
import { h, nextTick, shallowRef } from 'vue'
import { render } from 'vitest-browser-vue'
import DataTableCellNavFixture from './fixtures/DataTableCellNavFixture.vue'
import DataTableFixture from './fixtures/DataTableFixture.vue'
import DataTable from '../src/components/DataTable/DataTable.vue'
import Select from '../src/components/Select/Select.vue'
import { tab } from './utils/keys'

async function renderGrid(props: Record<string, unknown> = {}) {
  const screen = await render(DataTableCellNavFixture, {
    props,
    global: { stubs: { 'transition-group': false } },
  })
  // The grid's keys load with the first table that asks for them.
  if (props.cellNavigation !== false && screen.container.querySelector('[data-cell]'))
    await vi.waitFor(() => expect(stops(screen.container)).toHaveLength(1))
  return screen
}
const cell = (root: HTMLElement, row: number, index: number) =>
  root.querySelector<HTMLElement>(`[data-row-key="${row}"] > [data-cell="${index}"]`)!
const stops = (root: HTMLElement) =>
  [...root.querySelectorAll<HTMLElement>('[data-cell]')].filter((el) => el.tabIndex === 0)
async function press(key: string) {
  await userEvent.keyboard(key)
  await nextTick()
  await nextTick()
}

test('the body is a grid with one Tab stop, on the first cell', async () => {
  const { container } = await renderGrid()
  expect(container.querySelector('table')!.getAttribute('role')).toBe('grid')
  expect(stops(container)).toEqual([cell(container, 1, 0)])
  expect(cell(container, 1, 0).getAttribute('role')).toBe('rowheader')
  // Rows aren't Tab stops, and carry no selection state.
  expect(container.querySelector('[data-row-key="1"]')!.hasAttribute('tabindex')).toBe(false)
  expect(container.querySelector('[data-row-key="1"]')!.hasAttribute('aria-selected')).toBe(false)
})

test('arrow keys, Home and End move between cells, and the Tab stop follows', async () => {
  const { container } = await renderGrid()
  cell(container, 1, 0).focus()
  await press('{ArrowRight}')
  expect(document.activeElement).toBe(cell(container, 1, 1))
  await press('{ArrowDown}')
  expect(document.activeElement).toBe(cell(container, 2, 1))
  await press('{End}')
  expect(document.activeElement).toBe(cell(container, 2, 2))
  await press('{ArrowRight}')
  expect(document.activeElement).toBe(cell(container, 2, 2))
  await press('{Home}')
  expect(document.activeElement).toBe(cell(container, 2, 0))
  await press('{Control>}{End}{/Control}')
  expect(document.activeElement).toBe(cell(container, 3, 2))
  await press('{Control>}{Home}{/Control}')
  expect(document.activeElement).toBe(cell(container, 1, 0))
  await press('{ArrowUp}')
  expect(document.activeElement).toBe(cell(container, 1, 0))
  await press('{ArrowDown}{ArrowDown}')
  expect(stops(container)).toEqual([cell(container, 3, 0)])
})

test('Enter goes into a cell, its keys stay its own, and Escape comes back out', async () => {
  const { container } = await renderGrid()
  cell(container, 2, 1).focus()
  await press('{Enter}')
  const chips = cell(container, 2, 1).querySelectorAll('button')
  expect(document.activeElement).toBe(chips[0])
  await press('{ArrowDown}')
  expect(document.activeElement).toBe(chips[0])
  await tab()
  await nextTick()
  expect(document.activeElement).toBe(chips[1])
  await press('{Escape}')
  expect(document.activeElement).toBe(cell(container, 2, 1))
  await press('{F2}')
  expect(document.activeElement).toBe(chips[0])
})

test('Escape a control inside already handled stays there', async () => {
  const { container } = await renderGrid()
  const chip = cell(container, 1, 1).querySelector('button')!
  chip.addEventListener('keydown', (event) => event.key === 'Escape' && event.preventDefault())
  chip.focus()
  await press('{Escape}')
  expect(document.activeElement).toBe(chip)
})

test('Enter on a cell with no controls does nothing', async () => {
  const { container } = await renderGrid()
  cell(container, 1, 2).focus()
  await press('{Enter}')
  expect(document.activeElement).toBe(cell(container, 1, 2))
})

test('a click on a control inside a cell moves the Tab stop to that cell', async () => {
  const { container } = await renderGrid()
  await userEvent.click(cell(container, 3, 1).querySelector('button')!)
  await nextTick()
  expect(stops(container)).toEqual([cell(container, 3, 1)])
})

test('the select column is a cell too, and rows lose their own Tab stop', async () => {
  const { container } = await renderGrid({ selectable: true, selectionMode: 'row' })
  // selectionMode 'row' renders no select column; cells start at the name.
  expect(container.querySelector('[data-row-key="1"]')!.hasAttribute('tabindex')).toBe(false)
  const checkboxGrid = await renderGrid({ selectable: true })
  const root = checkboxGrid.container
  expect(cell(root, 1, 0).classList.contains('ui-datatable-td--select')).toBe(true)
  expect(cell(root, 1, 1).getAttribute('role')).toBe('rowheader')
})

test('the split layout (scrollHeight) uses grid roles', async () => {
  const { container } = await renderGrid({ scrollHeight: '300px' })
  expect(container.querySelector('.ui-datatable-scroll-x')!.getAttribute('role')).toBe('grid')
  expect(cell(container, 1, 1).getAttribute('role')).toBe('gridcell')
  expect(cell(container, 1, 0).getAttribute('role')).toBe('rowheader')
})

test('without cellNavigation nothing changes', async () => {
  const screen = await render(DataTableFixture, {
    props: { showStatusColumn: false },
    global: { stubs: { 'transition-group': false } },
  })
  await nextTick()
  expect(screen.container.querySelector('[data-cell]')).toBeNull()
  expect(screen.container.querySelector('table')!.hasAttribute('role')).toBe(false)
})

test('a Column takes its own ui for its header and cells, by row', async () => {
  const { container } = await renderGrid()
  expect(container.querySelector('.ui-datatable-th[data-column-field="tue"]')!.classList).toContain(
    'tue-head',
  )
  expect(cell(container, 1, 2).classList).toContain('tue')
  expect(cell(container, 1, 2).classList).not.toContain('is-two')
  expect(cell(container, 2, 2).classList).toContain('is-two')
  expect(cell(container, 2, 2).style.color).toBe('red')
  expect(cell(container, 2, 1).classList).not.toContain('tue')
})

test('aria-label names the table or grid, not the box around it', async () => {
  const screen = await render(DataTableCellNavFixture, {
    attrs: { 'aria-label': 'Workload' },
    global: { stubs: { 'transition-group': false } },
  })
  await nextTick()
  const root = screen.container.querySelector('.ui-datatable')!
  expect(root.hasAttribute('aria-label')).toBe(false)
  expect(root.querySelector('table')!.getAttribute('aria-label')).toBe('Workload')
})

test('Escape in an open Select inside a cell closes the Select first, then comes back out', async () => {
  const open = shallowRef(false)
  const screen = await render({
    render: () =>
      h(
        DataTable as never,
        { data: [{ id: 1, name: 'Ada' }], rowKey: 'id', cellNavigation: true },
        {
          columns: ({ Column }: { Column: unknown }) => [
            h(Column as never, { field: 'name', label: 'Person' }),
            h(
              Column as never,
              { field: 'id', label: 'Pick' },
              {
                cell: () =>
                  h(Select as never, {
                    items: ['One', 'Two'],
                    'aria-label': 'Pick',
                    open: open.value,
                    'onUpdate:open': (v: boolean) => (open.value = v),
                  }),
              },
            ),
          ],
        },
      ),
  })
  await nextTick()
  const root = screen.container as HTMLElement
  const control = root.querySelector<HTMLElement>('[role="combobox"]')!
  control.focus()
  await press('{ArrowDown}')
  await vi.waitFor(() => expect(open.value).toBe(true))
  await press('{Escape}')
  await vi.waitFor(() => expect(open.value).toBe(false))
  expect(document.activeElement).toBe(control)
  await press('{Escape}')
  expect(document.activeElement).toBe(cell(root, 1, 1))
})

test("a click on a popup trigger or other control in a row is its own, not the row's", async () => {
  const clicks: unknown[] = []
  const screen = await render({
    render: () =>
      h(
        DataTable as never,
        {
          data: [{ id: 1, name: 'Ada' }],
          rowKey: 'id',
          onRowClick: (row: unknown) => clicks.push(row),
        },
        {
          columns: ({ Column }: { Column: unknown }) => [
            h(
              Column as never,
              { field: 'name', label: 'Person' },
              {
                cell: () => [
                  h('span', { class: 'popup', 'aria-haspopup': 'menu' }, 'More'),
                  h('span', { class: 'plain' }, 'Ada'),
                ],
              },
            ),
          ],
        },
      ),
  })
  await nextTick()
  await userEvent.click(screen.container.querySelector('.popup')!)
  expect(clicks).toHaveLength(0)
  await userEvent.click(screen.container.querySelector('.plain')!)
  expect(clicks).toHaveLength(1)
})

test('a ui part given a class array, as :class takes, adds its classes', async () => {
  const screen = await render({
    render: () =>
      h(
        DataTable as never,
        {
          data: [{ id: 1, name: 'Ada' }],
          rowKey: 'id',
          ui: { th: ['head-a', { 'head-b': true, 'head-c': false }] },
        },
        {
          columns: ({ Column }: { Column: unknown }) => [
            h(Column as never, {
              field: 'name',
              label: 'Person',
              ui: { td: () => ['cell-a', { 'cell-b': true }] },
            }),
          ],
        },
      ),
  })
  await nextTick()
  const th = screen.container.querySelector('.ui-datatable-th')!
  expect([...th.classList]).toEqual(expect.arrayContaining(['head-a', 'head-b']))
  expect(th.classList.contains('head-c')).toBe(false)
  const td = screen.container.querySelector('.ui-datatable-td')!
  expect([...td.classList]).toEqual(expect.arrayContaining(['cell-a', 'cell-b']))
})

test("when the Tab stop's row goes, the stop moves to the first row drawn, and stays single", async () => {
  const data = shallowRef([
    { id: 1, name: 'Ada' },
    { id: 2, name: 'Bo' },
  ])
  const screen = await render({
    render: () =>
      h(
        DataTable as never,
        { data: data.value, rowKey: 'id', cellNavigation: true },
        {
          columns: ({ Column }: { Column: unknown }) => [
            h(Column as never, { field: 'id', label: 'Id' }),
            h(Column as never, { field: 'name', label: 'Person' }),
          ],
        },
      ),
  })
  await nextTick()
  const root = screen.container as HTMLElement
  cell(root, 2, 1).focus()
  await nextTick()
  expect(stops(root)).toEqual([cell(root, 2, 1)])
  data.value = [{ id: 1, name: 'Ada' }]
  await nextTick()
  await nextTick()
  expect(stops(root)).toEqual([cell(root, 1, 1)])
})

test('cell-keydown gives the row and field for keys the grid leaves alone', async () => {
  const onCell = vi.fn()
  const { container } = await renderGrid({ onCell })
  cell(container, 2, 2).focus()
  await press(' ')
  expect(onCell).toHaveBeenLastCalledWith(' ', 2, 'tue')
  // Enter on a cell with no controls is left to you.
  await press('{Enter}')
  expect(onCell).toHaveBeenLastCalledWith('Enter', 2, 'tue')
  onCell.mockClear()
  // Moves, and Enter into a cell's controls, are the grid's.
  await press('{ArrowLeft}{Enter}')
  expect(onCell).not.toHaveBeenCalled()
  // Keys inside a cell's controls are theirs.
  await press('x')
  expect(onCell).not.toHaveBeenCalled()
})

test('cell-keydown skips the select cell when it counts columns', async () => {
  const onCell = vi.fn()
  const { container } = await renderGrid({ onCell, selectable: true })
  cell(container, 1, 0).focus()
  await press('a')
  expect(onCell).toHaveBeenLastCalledWith('a', 1, undefined)
  cell(container, 1, 1).focus()
  await press('a')
  expect(onCell).toHaveBeenLastCalledWith('a', 1, 'name')
})

test('Tab from a cell passes over the controls in other cells and leaves the table', async () => {
  const before = document.createElement('button')
  const after = document.createElement('button')
  document.body.prepend(before)
  const { container } = await renderGrid()
  document.body.append(after)
  cell(container, 2, 0).focus()
  await tab()
  await nextTick()
  expect(document.activeElement).toBe(after)
  // The stop is where it was, not on the control Tab left from.
  expect(stops(container)).toEqual([cell(container, 2, 0)])
  cell(container, 2, 0).focus()
  await tab({ shift: true })
  await nextTick()
  expect(document.activeElement).toBe(before)
  before.remove()
  after.remove()
})

test('PageDown and PageUp move by the rows in view, in a grid of cells and in one of rows', async () => {
  const { container, rerender } = await renderGrid({ scrollHeight: '110px' })
  cell(container, 1, 1).focus()
  await press('{PageDown}')
  const reached = Number(document.activeElement!.parentElement!.dataset.rowKey)
  expect(reached).toBeGreaterThan(1)
  expect(document.activeElement).toBe(cell(container, reached, 1))
  await press('{PageDown}{PageDown}')
  expect(document.activeElement).toBe(cell(container, 3, 1))
  await press('{PageUp}{PageUp}{PageUp}')
  expect(document.activeElement).toBe(cell(container, 1, 1))
  await rerender({ scrollHeight: undefined })
})

test('PageDown moves the focus between selectable rows', async () => {
  const rows = Array.from({ length: 100 }, (_, id) => ({ id, name: `Row ${id}` }))
  const { container } = await render(DataTable, {
    props: {
      data: rows,
      rowKey: 'id',
      selectable: true,
      selectionMode: 'row',
      scrollHeight: '300px',
      virtualize: true,
    },
    slots: { columns: ({ Column }: any) => h(Column, { field: 'name', label: 'Name' }) },
  })
  const at = () => Number((document.activeElement as HTMLElement).dataset.rowKey)
  await vi.waitFor(() => expect(container.querySelector('[data-row-key="0"]')).not.toBeNull())
  container.querySelector<HTMLElement>('[data-row-key="0"]')!.focus()
  await press('{PageDown}')
  await vi.waitFor(() => expect(at()).toBeGreaterThan(2))
  const page = at()
  expect(page).toBeLessThan(12)
  await press('{PageDown}')
  await vi.waitFor(() => expect(at()).toBe(page * 2))
  await press('{PageUp}{PageUp}')
  await vi.waitFor(() => expect(at()).toBe(0))
})
