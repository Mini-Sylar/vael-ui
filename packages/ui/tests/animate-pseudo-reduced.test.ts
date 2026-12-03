// `animate()` on a pseudo-element under reduced motion: movement lands at once; only the fade plays.
import { expect, test, vi } from 'vitest'
import { animate } from '../src/motion/animate'

vi.mock('../src/composables/dom', async (original) => ({
  ...(await original<typeof import('../src/composables/dom')>()),
  prefersReducedMotion: () => true,
}))

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

test('a pseudo-element’s move lands at once under reduced motion, and its fade still plays', async () => {
  const sheet = document.createElement('style')
  sheet.textContent =
    '.dot { position: relative; width: 40px; height: 40px } .dot::after { content: ""; position: absolute; inset: 0; opacity: 0 }'
  document.head.append(sheet)
  const el = document.createElement('div')
  el.className = 'dot'
  document.body.append(el)
  const run = animate(
    el,
    { x: 50, opacity: 1 },
    { duration: 400, easing: 'linear', pseudoElement: '::after' },
  )
  await wait(150)
  const after = getComputedStyle(el, '::after')
  expect(after.translate).toBe('50px')
  expect(Number(after.opacity)).toBeGreaterThan(0)
  expect(Number(after.opacity)).toBeLessThan(1)
  await run
  expect(getComputedStyle(el, '::after').opacity).toBe('1')
})
