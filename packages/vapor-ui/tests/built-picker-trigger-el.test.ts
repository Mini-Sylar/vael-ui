// Run `pnpm build` before this test — it consumes the built output, not source.
import { expect, test, vi } from 'vitest'
import { createVaporApp } from 'vue'
import OutsidePickerRoot from './fixtures/OutsidePickerRoot.vue'

const PANELS = {
  select: '[role="listbox"]',
  tree: '.ui-tree-select-panel',
  cascade: '[role="menu"]',
  date: '.ui-date-picker-panel',
  color: '.ui-color-picker-panel',
}

for (const [kind, panel] of Object.entries(PANELS)) {
  test(`${kind} opens from a button outside and gives focus back`, async () => {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const app = createVaporApp(OutsidePickerRoot, { kind })
    try {
      app.mount(host)
      const button = host.querySelector<HTMLButtonElement>('[aria-label="Pick for two"]')!
      expect(document.querySelector('[role="combobox"], .ui-color-picker-swatch')).toBeNull()
      button.focus()
      button.click()
      await vi.waitFor(() => {
        const box = document.querySelector(panel)
        expect(box && getComputedStyle(box).visibility).toBe('visible')
        if (kind !== 'color') expect(box!.contains(document.activeElement)).toBe(true)
      })
      button.click()
      await vi.waitFor(() => expect(document.querySelector(panel)).toBeNull())
      expect(document.activeElement).toBe(button)
    } finally {
      app.unmount()
      host.remove()
    }
  })
}
