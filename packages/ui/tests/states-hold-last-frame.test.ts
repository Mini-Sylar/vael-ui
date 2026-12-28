// Keyframes in a state stay on their last frame while the state is on, then ease back (as Motion's).
import '../src/style.css'
import { afterEach, beforeAll, expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, nextTick, shallowRef, withDirectives } from 'vue'
import Button from '../src/components/Button/Button.vue'
import Input from '../src/components/Input/Input.vue'
import type { ButtonMotion, InputMotion } from '../src/motion/types'
import { vAnimate } from '../src/motion/vAnimate'
import { settled } from '../src/motion'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const sheet = document.createElement('style')
sheet.textContent =
  '.spot { position: relative } .spot::before { content: ""; position: absolute; inset: 0; opacity: 1 }'
document.head.append(sheet)
afterEach(() => {
  document.body.innerHTML = ''
})
beforeAll(() => import('../src/motion/states'))

const pointer = (el: Element, type: string) =>
  el.dispatchEvent(new PointerEvent(type, { bubbles: true, button: 0, pointerType: 'mouse' }))
const release = () => window.dispatchEvent(new PointerEvent('pointerup', { button: 0 }))
const states = (el: Element) => el.getAnimations().filter((run) => run.id === 'ui-state')

test('a press array holds its last frame while pressed and eases back on release', async () => {
  const motion: ButtonMotion = {
    states: { active: { root: { opacity: { value: [1, 0.4], duration: 80 } } } },
  }
  render(() => h(Button, { motion }, () => 'Save'))
  const button = document.querySelector<HTMLElement>('.ui-button')!
  await wait(300)
  pointer(button, 'pointerdown')
  await settled()
  await wait(150)
  expect(getComputedStyle(button).opacity).toBe('0.4')
  release()
  await vi.waitFor(() => expect(getComputedStyle(button).opacity).toBe('1'))
  await vi.waitFor(() => expect(states(button)).toHaveLength(0))
})

test('an array that ends at rest leaves nothing behind when its state ends', async () => {
  const invalid = shallowRef(false)
  const motion: InputMotion = {
    states: { invalid: { root: { x: { value: [0, 6, 0], duration: 80 } } } },
  }
  render({ setup: () => () => h(Input, { invalid: invalid.value, motion }) })
  const root = document.querySelector<HTMLElement>('.ui-input')!
  await wait(100)
  invalid.value = true
  await settled()
  await wait(100)
  expect(getComputedStyle(root).translate).toMatch(/^(none|0px)$/)
  invalid.value = false
  await nextTick()
  // Already home: no run to ease it back.
  await vi.waitFor(() => expect(states(root)).toHaveLength(0))
})

test('a held look under a state array comes back when the state ends', async () => {
  const motion: ButtonMotion = {
    states: {
      hover: { root: { opacity: 0.8 } },
      active: { root: { opacity: { value: [0.8, 0.3], duration: 60 } } },
    },
  }
  // Out of the real cursor's reach: only the events sent here hover it.
  render(() => h(Button, { motion, style: 'pointer-events: none' }, () => 'Save'))
  const button = document.querySelector<HTMLElement>('.ui-button')!
  await wait(300)
  pointer(button, 'pointerenter')
  await vi.waitFor(() => expect(getComputedStyle(button).opacity).toBe('0.8'))
  pointer(button, 'pointerdown')
  await settled()
  await wait(120)
  expect(getComputedStyle(button).opacity).toBe('0.3')
  release()
  await vi.waitFor(() => expect(getComputedStyle(button).opacity).toBe('0.8'))
})

test("a pseudo-element's array holds its last frame while on, even hidden and shown", async () => {
  render(() =>
    withDirectives(h('div', { class: 'spot' }, 'Card'), [
      [vAnimate, { states: { active: { '::before': { opacity: [1, 0] } } }, duration: 60 }],
    ]),
  )
  const el = document.querySelector<HTMLElement>('.spot')!
  const before = () => getComputedStyle(el, '::before').opacity
  await wait(200)
  pointer(el, 'pointerdown')
  await settled()
  await wait(120)
  expect(before()).toBe('0')
  // Chrome makes the pseudo-element again on show: the last frame must survive it.
  el.style.display = 'none'
  void el.offsetWidth
  el.style.display = ''
  await wait(50)
  expect(before()).toBe('0')
  release()
  await vi.waitFor(() => expect(before()).toBe('1'))
})

test('a quick tap plays the array to its end, then eases back', async () => {
  const motion: ButtonMotion = {
    states: { active: { root: { opacity: { value: [1, 0.2], duration: 200, easing: 'linear' } } } },
  }
  render(() => h(Button, { motion }, () => 'Save'))
  const button = document.querySelector<HTMLElement>('.ui-button')!
  await wait(300)
  pointer(button, 'pointerdown')
  await wait(30)
  release()
  // Released early: it still reaches its last frame before going back.
  // It's down there for about 25ms: looked for more often than waitFor's own 50.
  await vi.waitFor(() => expect(Number(getComputedStyle(button).opacity)).toBeLessThan(0.3), {
    interval: 5,
  })
  await vi.waitFor(() => expect(getComputedStyle(button).opacity).toBe('1'))
  await vi.waitFor(() => expect(states(button)).toHaveLength(0))
})
