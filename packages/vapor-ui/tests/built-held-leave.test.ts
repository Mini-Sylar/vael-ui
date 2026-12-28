// Vapor: a look `animate` holds stays on while the panel around it closes; it went back to rest at
// once, and a menu closed two levels down showed its first level on the way out.
import { expect, test, vi } from 'vitest'
import { createVaporApp } from 'vue'
import HeldLeaveVaporRoot from './fixtures/HeldLeaveVaporRoot.vue'

const frame = () => new Promise(requestAnimationFrame)

test('Vapor: a held look stays put while its panel fades out', async () => {
  const host = document.body.appendChild(document.createElement('div'))
  const app = createVaporApp(HeldLeaveVaporRoot)
  const root = app.mount(host) as unknown as { open: boolean; deep: boolean }
  const strip = () => document.querySelector('.strip')
  const along = () => getComputedStyle(strip()!).translate
  await vi.waitFor(() => expect(strip()).not.toBeNull())
  await new Promise((resolve) => setTimeout(resolve, 400))
  root.deep = true
  await vi.waitFor(() => expect(along()).toBe('-100%'), 3000)
  await new Promise((resolve) => setTimeout(resolve, 400))
  root.open = false
  const seen = new Set<string>()
  const until = performance.now() + 2000
  for (; strip() && performance.now() < until; await frame()) seen.add(along())
  expect(strip()).toBeNull()
  expect([...seen]).toEqual(['-100%'])
  app.unmount()
  host.remove()
})
