import { expect, test, vi } from 'vitest'
import { createVaporApp } from 'vue'
import OwnClass from './fixtures/OwnClass.vue'

// Vue writes the whole class anew when it changes, and Vapor has no `updated` to put ours back in.
test('a class of yours that comes and goes leaves the highlight and a fixed fade', async () => {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const app = createVaporApp(OwnClass)
  app.mount(host)
  try {
    const list = host.querySelector<HTMLElement>('.list')!
    const belt = host.querySelector<HTMLElement>('.belt')!
    const whole = () => {
      expect(getComputedStyle(list).position).toBe('relative')
      expect(getComputedStyle(belt).maskImage).not.toBe('none')
    }
    await vi.waitFor(whole)
    for (const busy of [true, false]) {
      host.querySelector('button')!.click()
      await vi.waitFor(() => expect(belt.classList.contains('busy')).toBe(busy))
      await vi.waitFor(whole)
    }
  } finally {
    app.unmount()
  }
})
