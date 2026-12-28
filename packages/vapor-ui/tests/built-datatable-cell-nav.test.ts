// cellNavigation in the Vapor build: one Tab stop, written to the cells, placed after the body
// draws, moved by the arrow keys, and found again when its row goes.
import { expect, test, vi } from 'vitest'
import { createVaporApp, nextTick } from 'vue'
import DataTableCellNavRoot from './fixtures/DataTableCellNavRoot.vue'

test('the built Vapor DataTable moves one Tab stop between cells', async () => {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const app = createVaporApp(DataTableCellNavRoot)
  app.mount(host)
  const cell = (row: string, index: number) =>
    host.querySelector<HTMLElement>(`[data-row-key="${row}"] > [data-cell="${index}"]`)!
  const stops = () =>
    [...host.querySelectorAll<HTMLElement>('[data-cell]')].filter((el) => el.tabIndex === 0)
  const press = async (key: string) => {
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
    await nextTick()
  }
  try {
    await vi.waitFor(() => expect(stops()).toEqual([cell('1', 0)]))
    expect(cell('1', 0).getAttribute('role')).toBe('rowheader')
    expect(cell('2', 1).classList).toContain('is-two')
    expect(host.querySelector('.ui-datatable-th')!.classList).toContain('head-a')
    expect(host.querySelector('.ui-datatable-th')!.classList).toContain('head-b')
    cell('1', 0).focus()
    await press('ArrowDown')
    await press('ArrowDown')
    await press('ArrowRight')
    expect(document.activeElement).toBe(cell('3', 1))
    expect(stops()).toEqual([cell('3', 1)])
    host.querySelector<HTMLElement>('[data-testid="drop-last"]')!.click()
    await vi.waitFor(() => expect(stops()).toEqual([cell('1', 1)]))
  } finally {
    app.unmount()
    host.remove()
  }
})
