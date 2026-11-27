// useOverlayState through the BUILT vapor bundle: a Vapor Dialog and Select count.
import '../../ui/src/style.css'
import { expect, test, vi } from 'vitest'
import { createVaporApp } from 'vue'
import OverlayStateVaporRoot from './fixtures/OverlayStateVaporRoot.vue'

test('Vapor: useOverlayState follows a modal Dialog and a Select, with the count', async () => {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const app = createVaporApp(OverlayStateVaporRoot)
  app.mount(host)
  const toggle = (id: string) => host.querySelector<HTMLElement>(`[data-testid="${id}"]`)!.click()
  const state = () => host.querySelector('[data-testid="state"]')!.textContent
  try {
    expect(state()).toBe('false false 0')
    toggle('select')
    await vi.waitFor(() => expect(state()).toBe('true false 1'))
    toggle('select')
    await vi.waitFor(() => expect(state()).toBe('false false 0'))
    toggle('dialog')
    await vi.waitFor(() => expect(state()).toBe('true true 1'))
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await vi.waitFor(() => expect(state()).toBe('false false 0'))
  } finally {
    app.unmount()
    host.remove()
  }
})
