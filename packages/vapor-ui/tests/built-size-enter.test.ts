/** `v-animate.size` with an `initial`, in the built Vapor build. Run `pnpm build` first. */
import { expect, test, vi } from 'vitest'
import { createVaporApp } from 'vue'
import SizeEnterVaporRoot from './fixtures/SizeEnterVaporRoot.vue'

test('Vapor: v-animate.size with an `initial` of its own comes in with it, and still follows its content', async () => {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const app = createVaporApp(SizeEnterVaporRoot)
  app.mount(host)
  const next = host.querySelector<HTMLElement>('[data-testid="next"]')!
  const pill = () => host.querySelector<HTMLElement>('[data-testid="pill"]')!
  try {
    next.click()
    await vi.waitFor(() => expect(pill().getAnimations().length).toBeGreaterThan(0))
    expect(Number(getComputedStyle(pill()).opacity)).toBeLessThan(0.5)
    await new Promise((r) => setTimeout(r, 400))
    expect(getComputedStyle(pill()).opacity).toBe('1')
    next.click()
    await vi.waitFor(() =>
      expect(
        pill()
          .getAnimations()
          .some((run) => run.id === 'ui-size'),
      ).toBe(true),
    )
  } finally {
    app.unmount()
    host.remove()
  }
})
