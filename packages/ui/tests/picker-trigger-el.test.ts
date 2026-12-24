// Every picker with a panel opens from your own button (`triggerEl`), so one can serve many rows.
import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import OutsidePickerFixture from './fixtures/OutsidePickerFixture.vue'

const PICKERS = [
  { kind: 'select', panel: '[role="listbox"]', option: '[role="option"]', takesFocus: true },
  { kind: 'tree', panel: '.ui-tree-select-panel', option: '[role="treeitem"]', takesFocus: true },
  { kind: 'cascade', panel: '[role="menu"]', option: '[role^="menuitem"]', takesFocus: true },
  {
    kind: 'date',
    panel: '.ui-date-picker-panel',
    option: '.ui-calendar-cell:not([disabled])',
    takesFocus: true,
  },
  {
    kind: 'color',
    panel: '.ui-color-picker-panel',
    option: '[aria-label="#00ff00"]',
    takesFocus: false,
  },
]

for (const { kind, panel, option, takesFocus } of PICKERS) {
  const shown = () => document.querySelector<HTMLElement>(panel)
  const inside = () => !!shown()?.contains(document.activeElement)
  const opened = () =>
    vi.waitFor(() => {
      const box = shown()
      expect(box && getComputedStyle(box).visibility).toBe('visible')
      if (takesFocus) expect(inside()).toBe(true)
    })
  const closed = () => vi.waitFor(() => expect(shown()).toBeNull())

  test(`${kind}: only the buttons show, and a pick is for the row that opened it`, async () => {
    const screen = await render(OutsidePickerFixture, { props: { kind } })
    expect(document.querySelector('[role="combobox"], .ui-color-picker-swatch')).toBeNull()
    expect(document.querySelectorAll('button')).toHaveLength(3)
    const two = screen.getByRole('button', { name: 'Pick for two' })
    await two.click()
    await opened()
    const at = two.element().getBoundingClientRect()
    expect(shown()!.getBoundingClientRect().top).toBeGreaterThanOrEqual(at.bottom)
    await userEvent.click(shown()!.querySelector(option)!)
    await vi.waitFor(() => expect(two.element().textContent?.trim()).not.toBe('None'))
    const one = screen.getByRole('button', { name: 'Pick for one' })
    expect(one.element().textContent?.trim()).toBe('b')
  })

  test(`${kind}: the same button closes it, and Escape gives focus back`, async () => {
    const screen = await render(OutsidePickerFixture, { props: { kind } })
    const one = screen.getByRole('button', { name: 'Pick for one' })
    await one.click()
    await opened()
    await one.click()
    await closed()
    ;(one.element() as HTMLElement).focus()
    await userEvent.keyboard('{Enter}')
    await opened()
    if (!takesFocus) await userEvent.keyboard('{Tab}')
    await vi.waitFor(() => expect(inside()).toBe(true))
    await userEvent.keyboard('{Escape}')
    await closed()
    expect(document.activeElement).toBe(one.element())
  })
}
