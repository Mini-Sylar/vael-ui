import { afterEach, expect, test, vi } from 'vitest'
import { animate } from '../src/motion'
import type { MotionValues } from '../src/motion'

// One call, x and y each on their own timing: both play, and both ends stay.
const boxes: HTMLElement[] = []
function box() {
  const el = document.createElement('div')
  el.style.cssText = 'position: absolute; left: 100px; top: 100px; width: 40px; height: 40px'
  document.body.append(el)
  boxes.push(el)
  return el
}
afterEach(() => boxes.splice(0).forEach((el) => el.remove()))

/** Where it is `time` ms in, from where it started. */
async function at(el: HTMLElement, time: number, pseudo?: string) {
  await vi.waitFor(() => expect(el.getAnimations({ subtree: true }).length).toBeGreaterThan(0))
  for (const run of el.getAnimations({ subtree: true })) {
    run.pause()
    run.currentTime = time
  }
  const parts = getComputedStyle(el, pseudo).translate.split(' ').map(Number.parseFloat)
  return [Math.round(parts[0] || 0), Math.round(parts[1] || 0)]
}
const APART: Record<string, MotionValues> = {
  'their own easings': {
    x: { value: [0, 100], easing: 'linear' },
    y: { value: [0, -40, 200], times: [0, 0.5, 1], easing: ['linear', 'linear'] },
  },
  'the other way round': {
    y: { value: [0, -40, 200], times: [0, 0.5, 1], easing: ['linear', 'linear'] },
    x: { value: [0, 100], easing: 'linear' },
  },
  'one through keyframes': {
    x: { value: 100, easing: 'linear' },
    y: [0, -40, 200],
  },
  'the same timing, one through keyframes': { x: 100, y: [0, -40, 200] },
}
for (const [name, values] of Object.entries(APART))
  test(`x and y in one animate(): ${name}`, async () => {
    const el = box()
    const run = animate(el, values, { duration: 1000, easing: 'linear' })
    expect(await at(el, 500)).toEqual([50, -40])
    expect(await at(el, 999.9)).toEqual([100, 200])
    run.finish()
    await run
    expect(el.style.translate).toBe('100px 200px')
  })

test('one starts after the other has moved', async () => {
  const el = box()
  const run = animate(
    el,
    { x: { value: 100, easing: 'linear' }, y: { value: 80, easing: 'linear', delay: 1 } },
    { duration: 1000 },
  )
  expect(await at(el, 500)).toEqual([50, 0])
  expect(await at(el, 1500)).toEqual([100, 40])
  run.finish()
  await run
  expect(el.style.translate).toBe('100px 80px')
})

test('from where it already is, one ends before the other', async () => {
  const el = box()
  el.style.translate = '20px 10px'
  const run = animate(el, {
    x: { value: 120, duration: 40 },
    y: { value: 60, duration: 160 },
  })
  await run
  expect(el.style.translate).toBe('120px 60px')
})

test('on a pseudo-element', async () => {
  const el = box()
  const sheet = document.createElement('style')
  sheet.textContent = '.axes::after { content: ""; position: absolute; inset: 0 }'
  document.head.append(sheet)
  el.className = 'axes'
  void animate(el, APART['their own easings']!, { duration: 1000, pseudoElement: '::after' })
  expect(await at(el, 500, '::after')).toEqual([50, -40])
  sheet.remove()
})
