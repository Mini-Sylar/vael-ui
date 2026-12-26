import '../src/style.css'
import { beforeAll, expect, test, vi } from 'vitest'
import { nextTick, h } from 'vue'
import { render } from 'vitest-browser-vue'
import { loadSortableEngine } from '../src/composables/useLazySortable'
import type { RenderResult } from 'vitest-browser-vue'
import DataTableFixture from './fixtures/DataTableFixture.vue'
import DataTableDynamicColumns from './fixtures/DataTableDynamicColumns.vue'
import DataTableCellToggle from './fixtures/DataTableCellToggle.vue'

// DataTable loads the drag engine on demand. Loading it up front means a test can drag as soon as
// the table renders.
beforeAll(() => loadSortableEngine())

async function renderTable(props: Record<string, unknown> = {}) {
  const screen = await render(DataTableFixture, {
    props: { reorderableColumns: true, showStatusColumn: false, ...props },
    global: { stubs: { 'transition-group': false } },
  })
  await nextTick()
  return screen
}
function headerFields(screen: RenderResult<unknown>): string[] {
  return Array.from(
    screen.container.querySelectorAll<HTMLElement>('.ui-datatable-th[data-column-field]'),
  ).map((th) => th.dataset.columnField!)
}

/**
 * Horizontal synthetic drag from one header to past another's midpoint.
 * Driven by real geometry — a fixed pixel delta silently under-shoots
 * whenever the columns lay out wider than assumed.
 */
function dragHeaderOver(th: HTMLElement, target: HTMLElement, pointerId = 21) {
  const box = th.getBoundingClientRect()
  const dest = target.getBoundingClientRect()
  const y = box.top + box.height / 2
  const toX = dest.left + dest.width * 0.75
  th.dispatchEvent(
    new PointerEvent('pointerdown', {
      bubbles: true,
      pointerId,
      button: 0,
      clientX: box.left + 8,
      clientY: y,
    }),
  )
  window.dispatchEvent(
    new PointerEvent('pointermove', { bubbles: true, pointerId, clientX: toX, clientY: y }),
  )
  return () => window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId }))
}
function headerEls(screen: RenderResult<unknown>): HTMLElement[] {
  return Array.from(
    screen.container.querySelectorAll<HTMLElement>('.ui-datatable-th[data-column-field]'),
  )
}

test('reorderableColumns marks headers as draggable for assistive tech', async () => {
  const screen = await renderTable()
  const th = screen.container.querySelector<HTMLElement>('.ui-datatable-th[data-column-field]')!
  expect(th.getAttribute('aria-roledescription')).toBe('draggable column')
})

test('columns are not draggable unless opted in', async () => {
  const screen = await renderTable({ reorderableColumns: false })
  const th = screen.container.querySelector<HTMLElement>('.ui-datatable-th[data-column-field]')!
  expect(th.getAttribute('aria-roledescription')).toBeNull()
  const release = dragHeaderOver(th, th, 22)
  expect(document.querySelector('[data-sortable-preview]')).toBeNull()
  release()
})

test('dragging a header sideways reorders the columns and emits the new order', async () => {
  const screen = await renderTable()
  expect(headerFields(screen)).toEqual(['name', 'age'])

  const first = screen.container.querySelector<HTMLElement>('.ui-datatable-th[data-column-field]')!
  const [, second] = headerEls(screen)
  const release = dragHeaderOver(first, second!, 23)
  expect(document.querySelector('[data-sortable-preview]')).not.toBeNull()
  release()

  await vi.waitFor(() => expect(headerFields(screen)).toEqual(['age', 'name']))
  expect(screen.container.querySelector('[data-testid="column-order"]')!.textContent).toBe(
    'age,name',
  )
})

test('the reordered columns survive a re-render rather than snapping back to DOM order', async () => {
  const screen = await renderTable()
  const [first, second] = headerEls(screen)
  dragHeaderOver(first!, second!, 24)()
  await vi.waitFor(() => expect(headerFields(screen)).toEqual(['age', 'name']))

  // resortColumnsByDom runs on every update; a manual order must outrank it.
  await nextTick()
  await nextTick()
  expect(headerFields(screen)).toEqual(['age', 'name'])
})

test('body cells follow the reordered header, not the declaration order', async () => {
  const screen = await renderTable()
  const [firstTh, secondTh] = headerEls(screen)
  dragHeaderOver(firstTh!, secondTh!, 25)()
  await vi.waitFor(() => expect(headerFields(screen)).toEqual(['age', 'name']))

  const firstRow = screen.container.querySelector('.ui-datatable-tbody .ui-datatable-tr')!
  const cells = Array.from(firstRow.querySelectorAll('.ui-datatable-td'))
  // Age is numeric, name is text — the first cell must now be the age.
  expect(cells[0]!.textContent!.trim()).toMatch(/^\d+$/)
})

test('a grip affordance renders only on reorderable columns', async () => {
  const on = await renderTable()
  expect(on.container.querySelectorAll('.ui-datatable-th-grip').length).toBe(2)

  const off = await renderTable({ reorderableColumns: false })
  expect(off.container.querySelectorAll('.ui-datatable-th-grip').length).toBe(0)
})

test('canDrop rejecting a target blocks the reorder, on top of the built-in pinned-column check', async () => {
  const screen = await renderTable({ canDrop: () => false })
  const [first, second] = headerEls(screen)
  dragHeaderOver(first!, second!, 26)()
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  expect(headerFields(screen)).toEqual(['name', 'age'])
})

test('beforeDrop rejecting cancels the reorder and fires drop-error', async () => {
  const screen = await renderTable({ beforeDrop: () => Promise.reject(new Error('boom')) })
  const [first, second] = headerEls(screen)
  dragHeaderOver(first!, second!, 29)()
  await vi.waitFor(() =>
    expect(screen.container.querySelector('[data-testid="drop-error-count"]')!.textContent).toBe(
      '1',
    ),
  )
  expect(headerFields(screen)).toEqual(['name', 'age'])
})

test('previewMode "clone" (the default) floats a separate copy, real header hidden until drop', async () => {
  const screen = await renderTable({ previewMode: 'clone' })
  const [first, second] = headerEls(screen)
  const release = dragHeaderOver(first!, second!, 30)
  const preview = document.querySelector<HTMLElement>('[data-sortable-preview]')
  expect(preview).not.toBeNull()
  expect(getComputedStyle(preview!).position).toBe('fixed')
  expect(getComputedStyle(first!).visibility).toBe('hidden')
  release()
})

// Not a recommended combination (see previewMode's own doc comment on this
// prop) — only asserting the one thing that's actually safe about it: the
// real header does lift mid-drag, same as it would on Sortable/Tree.
test('previewMode "element" lifts the real header itself mid-drag', async () => {
  const screen = await renderTable({ previewMode: 'element' })
  const [first, second] = headerEls(screen)
  const release = dragHeaderOver(first!, second!, 28)
  expect(document.querySelector('[data-sortable-preview]')).toBeNull()
  expect(getComputedStyle(first!).position).toBe('fixed')
  release()
})

test('dragging the middle of three columns shifts the far one by the dragged width, not double it', async () => {
  // Regression: dragging a column that originally sat between the two other
  // remaining columns used to double-count its width in the shift, sliding
  // the far column's text into its neighbour's.
  const screen = await renderTable({ showStatusColumn: true })
  const [name, age, status] = headerEls(screen)
  expect(headerFields(screen)).toEqual(['name', 'age', 'status'])

  // The drag ends near the table's scrollable edge, so autoscroll may move the content sideways.
  const scrolledX = () => {
    let total = 0
    for (let node = name!.parentElement; node; node = node.parentElement) total += node.scrollLeft
    return total
  }
  const nameRectBefore = name!.getBoundingClientRect()
  const scrolledBefore = scrolledX()
  const ageWidth = age!.getBoundingClientRect().width
  const release = dragHeaderOver(age!, status!, 26)
  await vi.waitFor(() => expect(status!.style.translate).not.toBe(''))
  // The shift is spring-driven, not instant — read it once it has come to rest.
  await vi.waitFor(async () => {
    const moving = status!.style.translate
    await new Promise(requestAnimationFrame)
    await new Promise(requestAnimationFrame)
    expect(status!.style.translate).toBe(moving)
  })

  // Untouched — must not have moved at all.
  expect(name!.getBoundingClientRect().left + scrolledX() - scrolledBefore).toBeCloseTo(
    nameRectBefore.left,
    0,
  )
  // Status closes the gap age left behind — by age's own width (plus a
  // near-zero border gap), never by roughly double that.
  const shifted = -parseFloat(status!.style.translate)
  expect(shifted).toBeGreaterThan(ageWidth - 5)
  expect(shifted).toBeLessThan(ageWidth + 5)

  release()
})

test('columnGripVisibility defaults to always — visible at rest', async () => {
  const always = await renderTable()
  const grip = always.container.querySelector<HTMLElement>('.ui-datatable-th-grip')!
  expect(getComputedStyle(grip).opacity).toBe('1')
})

test('columnGripVisibility="hover" is invisible until interacted with', async () => {
  const hover = await renderTable({ columnGripVisibility: 'hover' })
  const grip = hover.container.querySelector<HTMLElement>('.ui-datatable-th-grip')!
  expect(getComputedStyle(grip).opacity).toBe('0')
})

test('body cells follow their header while a column drags, then settle back to rest', async () => {
  const screen = await renderTable({ showStatusColumn: true })
  const [, age, status] = headerEls(screen)
  const cellsOf = (field: string) =>
    Array.from(
      screen.container.querySelectorAll<HTMLElement>(
        `.ui-datatable-tbody .ui-datatable-td[data-column-field="${field}"]`,
      ),
    )
  const release = dragHeaderOver(age!, status!, 31)
  // The neighbour's body cells mirror its header's shift…
  await vi.waitFor(() => {
    expect(status!.style.translate).not.toBe('')
    expect(cellsOf('status')[0]!.style.translate).toBe(status!.style.translate)
  })
  // …and the dragged column's cells travel with the floating preview.
  const preview = document.querySelector<HTMLElement>('[data-sortable-preview]')!
  await vi.waitFor(() => {
    const cell = cellsOf('age')[0]!
    expect(cell.hasAttribute('data-column-dragging')).toBe(true)
    expect(cell.getBoundingClientRect().left).toBeCloseTo(preview.getBoundingClientRect().left, 0)
  })
  release()
  await vi.waitFor(
    () => {
      for (const cell of [...cellsOf('age'), ...cellsOf('status')]) {
        expect(cell.style.translate).toBe('')
        expect(cell.hasAttribute('data-column-dragging')).toBe(false)
      }
    },
    { timeout: 3000 },
  )
})

test('with scrollHeight, dragging a column to the edge autoscrolls the head strip and the body follows', async () => {
  const screen = await renderTable({
    rowCount: 20,
    showStatusColumn: true,
    scrollHeight: '160px',
    ui: { root: { style: 'width: 200px' } },
  })
  const head = screen.container.querySelector<HTMLElement>('.ui-datatable-head-scroll')!
  const body = screen.container.querySelector<HTMLElement>('.ui-datatable-scroll-y')!
  await vi.waitFor(() => expect(body.scrollWidth).toBeGreaterThan(body.clientWidth))
  const [name] = headerEls(screen)
  const box = name!.getBoundingClientRect()
  const edge = head.getBoundingClientRect().right - 4
  const y = box.top + box.height / 2
  const init = { bubbles: true, pointerId: 31, button: 0, clientY: y }
  name!.dispatchEvent(new PointerEvent('pointerdown', { ...init, clientX: box.left + 8 }))
  window.dispatchEvent(new PointerEvent('pointermove', { ...init, clientX: box.left + 40 }))
  window.dispatchEvent(new PointerEvent('pointermove', { ...init, clientX: edge }))
  await vi.waitFor(() => expect(head.scrollLeft).toBeGreaterThan(20))
  await vi.waitFor(() => expect(Math.abs(body.scrollLeft - head.scrollLeft)).toBeLessThan(1))
  window.dispatchEvent(new PointerEvent('pointerup', init))
})

test('a Column removed after the columns were reordered leaves the table', async () => {
  const screen = await render(DataTableDynamicColumns, { props: { cols: ['a', 'b', 'c'] } })
  await screen.rerender({ cols: ['c', 'b', 'a'] })
  await vi.waitFor(() => expect(headerFields(screen)).toEqual(['c', 'b', 'a']))
  await screen.rerender({ cols: ['c', 'b'] })
  await vi.waitFor(() => expect(headerFields(screen)).toEqual(['c', 'b']))
})

test('a #cell or #header slot added or removed later shows straight away', async () => {
  const screen = await render(DataTableCellToggle, { props: { custom: false } })
  const text = () => screen.container.querySelector('table')!.textContent!
  expect(text()).toContain('Ada')
  expect(text()).not.toContain('Custom')
  await screen.rerender({ custom: true })
  await vi.waitFor(() => expect(text()).toContain('Custom Ada'))
  expect(text()).toContain('Custom header')
  await screen.rerender({ custom: false })
  await vi.waitFor(() => expect(text()).not.toContain('Custom'))
})

test('DataTable: a fill column takes what is left and ends a long value in an ellipsis', async () => {
  const DataTable = (await import('../src/components/DataTable/DataTable.vue')).default
  const rows = [
    { id: 1, name: 'a-very-long-unbreakable-email-address-for-testing@example.com', role: 'Admin' },
  ]
  const screen = await render(
    () =>
      h('div', { class: 'box', style: 'inline-size: 320px' }, [
        h(
          DataTable as never,
          { data: rows, rowKey: 'id' },
          {
            columns: ({ Column }: { Column: unknown }) => [
              h(Column as never, { field: 'name', label: 'Name', fill: true }),
              h(Column as never, { field: 'role', label: 'Role', width: 90 }),
            ],
          },
        ),
      ]),
    { global: { stubs: { 'transition-group': false } } },
  )
  const table = await vi.waitFor(() => {
    const t = screen.container.querySelector<HTMLElement>('table')!
    expect(t?.querySelector('td')).toBeTruthy()
    return t
  })
  expect(table.getBoundingClientRect().width).toBeLessThanOrEqual(321)
  const cell = table.querySelector<HTMLElement>('td')!
  expect(getComputedStyle(cell).textOverflow).toBe('ellipsis')
})

test('DataTable: a fill column with a minWidth stops there, and the table scrolls', async () => {
  const DataTable = (await import('../src/components/DataTable/DataTable.vue')).default
  const screen = await render(() =>
    h('div', { style: 'inline-size: 260px' }, [
      h(
        DataTable as never,
        { data: [{ id: 1, name: 'Alex Morgan', role: 'Admin', team: 'Design' }], rowKey: 'id' },
        {
          columns: ({ Column }: { Column: unknown }) => [
            h(Column as never, { field: 'name', fill: true, minWidth: '10rem' }),
            h(Column as never, { field: 'role', width: 120 }),
            h(Column as never, { field: 'team', width: 120 }),
          ],
        },
      ),
    ]),
  )
  const cell = await vi.waitFor(() => {
    const el = screen.container.querySelector<HTMLElement>('td')
    expect(el).toBeTruthy()
    return el!
  })
  expect(cell.offsetWidth).toBe(160)
})
