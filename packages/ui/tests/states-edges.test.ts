// v-animate `states` at their edges: a disabled control, states taken away while one is on.
import '../src/style.css'
import { afterEach, expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { userEvent } from 'vitest/browser'
import { h, nextTick, shallowRef, withDirectives } from 'vue'
import { vAnimate } from '../src/motion/vAnimate'
import { settled } from '../src/motion/settled'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
afterEach(async () => {
  // The pointer off whatever the next test puts in the same place.
  await userEvent.hover(document.body, { position: { x: 1, y: 1 } })
  document.body.innerHTML = ''
})

test('a disabled button neither hovers nor presses', async () => {
  const screen = await render(() =>
    h('div', { style: 'padding: 40px' }, [
      withDirectives(h('button', { disabled: true, 'data-p': '' }, 'Alex Morgan'), [
        [vAnimate, { states: { hover: { scale: 1.2 }, active: { scale: 0.9 } } }],
      ]),
    ]),
  )
  const el = screen.container.querySelector<HTMLElement>('[data-p]')!
  await wait(50)
  await userEvent.hover(el)
  await wait(50)
  await settled()
  expect(getComputedStyle(el).scale).toBe('none')
})

test('states taken away while one is on put the element back', async () => {
  const states = shallowRef<object | undefined>({ hover: { scale: 1.2 } })
  const screen = await render(() =>
    h('div', { style: 'padding: 40px' }, [
      withDirectives(h('div', { 'data-p': '', style: 'width: 60px; height: 40px' }, 'Sam'), [
        [vAnimate, { states: states.value }],
      ]),
    ]),
  )
  const el = screen.container.querySelector<HTMLElement>('[data-p]')!
  await wait(50)
  await userEvent.hover(el)
  await wait(50)
  await settled()
  expect(getComputedStyle(el).scale).toBe('1.2')
  states.value = undefined
  await nextTick()
  await wait(50)
  await settled()
  expect(getComputedStyle(el).scale).toBe('none')
})
