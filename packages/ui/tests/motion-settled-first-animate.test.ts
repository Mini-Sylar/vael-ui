// settled() with no element waits for a first-ever animate(), whose player is still loading.
import '../src/style.css'
import { expect, test } from 'vitest'
import { animate } from '../src/motion/animate'
import { settled } from '../src/motion/settled'

const MS = 300

test('settled() waits for the first animate() call while its motion code loads', async () => {
  const el = document.createElement('div')
  document.body.appendChild(el)
  const start = performance.now()
  animate(el, { x: [0, 100] }, { duration: MS })
  await settled()
  expect(performance.now() - start).toBeGreaterThanOrEqual(MS - 40)
  el.remove()
})
