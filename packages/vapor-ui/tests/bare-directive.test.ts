import { expect, test, vi } from 'vitest'
import { createVaporApp } from 'vue'
import BareDirectiveFixture from './fixtures/BareDirectiveFixture.vue'

test('bare v-scroll-mask / v-tooltip (no value at all) does not crash', () => {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const app = createVaporApp(BareDirectiveFixture)
  expect(() => app.mount(host)).not.toThrow()
  try {
    expect(host.querySelector('[data-testid="bare-scroll-mask"]')).not.toBeNull()
    expect(host.querySelector('[data-testid="bare-tooltip"]')).not.toBeNull()
  } finally {
    app.unmount()
  }
})

test('a modifier with no value still applies: v-scroll-mask.x fades across', async () => {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const app = createVaporApp(BareDirectiveFixture)
  app.mount(host)
  try {
    const row = host.querySelector<HTMLElement>('[data-testid="bare-scroll-mask-x"]')!
    await vi.waitFor(() => expect(row.classList.contains('scroll-fade-x')).toBe(true))
    expect(row.classList.contains('scroll-fade')).toBe(false)
  } finally {
    app.unmount()
  }
})
