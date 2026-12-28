// A look held by `v-animate`'s `animate` under reduced motion: it's where the element belongs, so
// it gets there at once instead of not at all. Only fades and colours play.
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, nextTick, shallowRef, withDirectives } from 'vue'
import { settled } from '../src/motion/settled'
import { vAnimate } from '../src/motion/vAnimate'
import type { AnimateDirectiveValue } from '../src/motion/types'

vi.mock('../src/composables/dom', async (original) => ({
  ...(await original<typeof import('../src/composables/dom')>()),
  prefersReducedMotion: () => true,
}))

const frame = () => new Promise(requestAnimationFrame)
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

async function box(first: AnimateDirectiveValue) {
  const value = shallowRef(first)
  render({
    setup: () => () =>
      withDirectives(
        h('div', { class: 'box', style: 'position: fixed; top: 0; left: 0; width: 40px' }),
        [[vAnimate, value.value]],
      ),
  })
  const el = document.querySelector<HTMLElement>('.box')!
  const at = () => {
    const { top, height } = el.getBoundingClientRect()
    return [Math.round(top), Math.round(height)]
  }
  return { el, value, at }
}

test('it is there from the first frame and stays there', async () => {
  const { at } = await box({ animate: { y: 120, height: '60px' } })
  const seen: string[] = []
  for (let i = 0; i < 20; i++) {
    seen.push(at().join())
    await frame()
  }
  expect([...new Set(seen)]).toEqual(['120,60'])
})

test('a new look lands at once, with its own timing too, while its fade plays', async () => {
  const { el, value, at } = await box({ animate: { y: 0, height: '20px', opacity: 1 } })
  await wait(100)
  await settled()
  value.value = {
    animate: { y: { value: 200, duration: 800 }, height: '80px', opacity: 0.2 },
    duration: 400,
  }
  await nextTick()
  const seen = new Set<string>()
  const fades: number[] = []
  for (let i = 0; i < 12; i++) {
    await frame()
    seen.add(at().join())
    fades.push(Number(getComputedStyle(el).opacity))
  }
  expect([...seen].filter((each) => each !== '0,20')).toEqual(['200,80'])
  expect(fades.some((each) => each > 0.25 && each < 0.98)).toBe(true)
  await settled()
  expect([...at(), getComputedStyle(el).opacity]).toEqual([200, 80, '0.2'])
})

test('keyframes land on their last, and a loop holds still', async () => {
  const one = await box({ animate: { y: [0, 90] } })
  await wait(100)
  await settled()
  expect(one.at()[0]).toBe(90)
  one.value.value = { animate: { y: { value: [0, 50], repeat: Infinity } } }
  await wait(100)
  expect(one.at()[0]).toBe(0)
})
