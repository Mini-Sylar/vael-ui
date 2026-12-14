// useScrollVelocity: how fast a container (or the page) scrolls, in px/s, settling to 0.
import { expect, test, vi } from 'vitest'
import { effectScope, nextTick, shallowRef } from 'vue'
import { useScrollVelocity } from '../src/motion/useScrollProgress'

const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))

test('signed px/s while it scrolls, then 0 once it stops', async () => {
  const box = document.createElement('div')
  box.style.cssText = 'height: 100px; width: 100px; overflow: auto'
  box.append(Object.assign(document.createElement('div'), { style: 'height: 5000px' }))
  document.body.append(box)
  const scope = effectScope()
  const velocity = scope.run(() => useScrollVelocity(shallowRef(box)))!
  await nextTick()
  expect(velocity.value).toBe(0)

  const peak = { down: 0, up: 0 }
  for (let i = 0; i < 12; i++) {
    box.scrollTop += 40
    await frame()
    peak.down = Math.max(peak.down, velocity.value)
  }
  expect(peak.down).toBeGreaterThan(500)
  await vi.waitFor(() => expect(velocity.value).toBe(0), { timeout: 1000 })

  for (let i = 0; i < 12; i++) {
    box.scrollTop -= 40
    await frame()
    peak.up = Math.min(peak.up, velocity.value)
  }
  expect(peak.up).toBeLessThan(-500)
  scope.stop()
  box.remove()
})
