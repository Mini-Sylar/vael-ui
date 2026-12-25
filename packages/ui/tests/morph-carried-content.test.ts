// A morph that carries a `layoutId` keeps the content holding it seen: its own `initial` must not
// play once the panel has landed (it blanked and came in again).
import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { entryOf, presenceFor } from '../src/motion/presence'
import { resting } from '../src/motion/morph'
import MorphCarriedFixture from './fixtures/MorphCarriedFixture.vue'

test('content around a carried label never blanks after the panel lands', async () => {
  await render(MorphCarriedFixture, { global: { stubs: { transition: false } } })
  document.querySelector('button')!.click()
  // A panel whose code loads as it opens hears of its content only once the opening has begun.
  await vi.waitFor(() => expect(document.querySelector('.view')).not.toBeNull())
  const view = document.querySelector('.view')!
  presenceFor(view.closest('[data-ui-presence]')!).joined!(entryOf(view)!)
  let seen = 1
  let morphed = false
  const until = performance.now() + 1500
  while (performance.now() < until) {
    await new Promise(requestAnimationFrame)
    const panel = document.querySelector('.ui-popover-panel')
    morphed ||= !!panel && getComputedStyle(panel).clipPath !== 'none'
    seen = Math.min(seen, Number(getComputedStyle(view).opacity))
  }
  expect(document.querySelector('.view')).not.toBeNull()
  expect(morphed).toBe(true)
  expect(seen).toBe(1)
})

test("the resting clip reaches past the panel's shadow", () => {
  const el = document.createElement('div')
  el.style.boxShadow = '0 24px 48px rgb(0 0 0 / 0.1)'
  document.body.append(el)
  expect(resting(el, [0, 0]).clip).toContain('-40px -40px -60px -40px')
  el.remove()
})
