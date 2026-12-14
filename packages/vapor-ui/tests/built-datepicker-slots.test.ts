// DatePicker's #start, #end and #display, through the BUILT vapor bundle.
import '../../ui/src/style.css'
import { expect, test, vi } from 'vitest'
import { createVaporApp } from 'vue'
import Root from './fixtures/DatePickerSlotsVaporRoot.vue'

test('Vapor: DatePicker forwards #start, #end and #display', async () => {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const app = createVaporApp(Root)
  app.mount(host)
  try {
    const root = host.querySelector('.ui-input')!
    expect(root.contains(host.querySelector('[data-testid="start"]'))).toBe(true)
    expect(root.contains(host.querySelector('[data-testid="end"]'))).toBe(true)
    await vi.waitFor(() => {
      const shown = host.querySelector<HTMLElement>('.shown')!
      expect(shown.textContent).toBe(host.querySelector('input')!.value)
      expect(shown.dataset.day).toBe('15')
    })
  } finally {
    app.unmount()
    host.remove()
  }
})
