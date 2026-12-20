// Run `pnpm build` before this test. Input's attrs reach its <input> through their own patch in the
// Vapor build: your id wins, Input's own keys stay its, listeners fire, and attrs come and go.
import { expect, test } from 'vitest'
import { createVaporApp, nextTick } from 'vue'
import InputAttrsRoot from './fixtures/InputAttrsRoot.vue'

test('the built Vapor Input forwards attrs to its input and keeps its own keys', async () => {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const events: string[] = []
  const control: { set?: (next: Record<string, unknown>) => void } = {}
  const app = createVaporApp(InputAttrsRoot, {
    log: () => (e: string) => events.push(e),
    control: () => control,
  })
  app.mount(host)
  try {
    const input = host.querySelector('input')!
    expect(input.id).toBe('mine')
    expect(input.name).toBe('q')
    expect(input.hasAttribute('aria-invalid')).toBe(false)
    expect(input.value).toBe('a')
    input.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true }))
    expect(events).toEqual(['keydown'])
    control.set!({ autocomplete: 'off' })
    await nextTick()
    expect(input.getAttribute('autocomplete')).toBe('off')
    expect(input.hasAttribute('name')).toBe(false)
    expect(input.id).not.toBe('mine')
    input.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true }))
    expect(events).toEqual(['keydown'])
    control.set!({})
    await nextTick()
    expect(input.hasAttribute('autocomplete')).toBe(false)
  } finally {
    app.unmount()
    host.remove()
  }
})
