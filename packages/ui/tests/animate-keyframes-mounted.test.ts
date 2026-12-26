// An element that mounts with keyframes in `animate` shows the look they rest in, their last frame.
import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, shallowRef, withDirectives } from 'vue'
import { vAnimate } from '../src/motion/vAnimate'
import type { AnimateDirectiveValue } from '../src/motion/types'

const frame = () => new Promise(requestAnimationFrame)
async function opacities(value: AnimateDirectiveValue, frames = 30) {
  const screen = await render(() => withDirectives(h('div', { class: 'box' }), [[vAnimate, value]]))
  const el = screen.container.querySelector<HTMLElement>('.box')!
  const seen = new Set<string>()
  for (let i = 0; i < frames; i++) {
    seen.add(getComputedStyle(el).opacity)
    await frame()
  }
  return seen
}

test('mounted with keyframes, it shows their last frame and stays there', async () => {
  expect([...(await opacities({ animate: { opacity: [0.25, 0] } }))]).toEqual(['0'])
})

test('a value with timing of its own does too', async () => {
  const value = { animate: { opacity: { value: [0.25, 0.5], duration: 100 } } }
  expect([...(await opacities(value))]).toEqual(['0.5'])
})

test('a loop still plays from the start', async () => {
  const value = { animate: { opacity: [0.2, 1] }, duration: 200, repeat: Infinity }
  expect((await opacities(value)).size).toBeGreaterThan(5)
})

test('a changed replay plays them, and it rests on the last frame again', async () => {
  const round = shallowRef(0)
  const screen = await render(() =>
    withDirectives(h('div', { class: 'box' }), [
      [vAnimate, { animate: { opacity: [1, 0.3] }, duration: 600, replay: round.value }],
    ]),
  )
  const el = screen.container.querySelector<HTMLElement>('.box')!
  const opacity = () => Number(getComputedStyle(el).opacity)
  await vi.waitFor(() => expect(opacity()).toBeCloseTo(0.3))
  round.value++
  await vi.waitFor(() => expect(opacity()).toBeGreaterThan(0.6))
  await new Promise((resolve) => setTimeout(resolve, 900))
  expect(opacity()).toBeCloseTo(0.3)
})
