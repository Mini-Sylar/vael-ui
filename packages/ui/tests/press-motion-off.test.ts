import '../src/style.css'
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, nextTick, shallowRef } from 'vue'
import { userEvent } from 'vitest/browser'
import Button from '../src/components/Button/Button.vue'
import Checkbox from '../src/components/Checkbox/Checkbox.vue'
import ConfigProvider from '../src/components/ConfigProvider/ConfigProvider.vue'
import Dial from '../src/components/Dial/Dial.vue'
import Knob from '../src/components/Knob/Knob.vue'
import Slider from '../src/components/Slider/Slider.vue'

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
// Space holds :active on a focused button or checkbox until it's let go.
async function scaleWhileSpaceHeld(focus: HTMLElement, read: HTMLElement) {
  focus.focus()
  await userEvent.keyboard('{ >}')
  await sleep(250)
  const scale = getComputedStyle(read).scale
  await userEvent.keyboard('{/ }')
  return scale
}

test('motion off: a checkbox stays still when pressed, from its prop or a ConfigProvider', async () => {
  const screen = await render(() => [
    h(Checkbox, { 'data-testid': 'own', motion: false }, () => 'Own'),
    h(ConfigProvider, { motion: false }, () => h(Checkbox, { 'data-testid': 'app' }, () => 'App')),
    h(Checkbox, { 'data-testid': 'moves' }, () => 'Moves'),
  ])
  for (const [id, still] of [
    ['own', true],
    ['app', true],
    ['moves', false],
  ] as const) {
    const root = screen.getByTestId(id).element() as HTMLElement
    const input = (root.matches('input') ? root : root.querySelector('input'))!
    const box = input.parentElement!.querySelector<HTMLElement>('.ui-checkbox-box')!
    const scale = await scaleWhileSpaceHeld(input, box)
    if (still) expect(scale === 'none' || scale === '1').toBe(true)
    else expect(scale).toBe('0.94')
  }
})

test('motion off: a dial, a knob and a slider thumb stay still when pressed', async () => {
  const screen = await render(() => [
    h(Dial as never, { 'data-testid': 'dial', modelValue: 2, motion: false, 'aria-label': 'Dial' }),
    h(Knob as never, {
      'data-testid': 'knob',
      modelValue: 20,
      motion: false,
      'aria-label': 'Knob',
    }),
    h(Slider as never, {
      'data-testid': 'slider',
      modelValue: 20,
      motion: false,
      'aria-label': 'Slider',
    }),
  ])
  await nextTick()
  const pressed = async (handle: HTMLElement, face: HTMLElement) => {
    handle.setAttribute('data-active', '')
    await sleep(250)
    const scale = getComputedStyle(face).scale
    handle.removeAttribute('data-active')
    return scale
  }
  const q = (id: string, sel: string) =>
    (screen.getByTestId(id).element() as HTMLElement)
      .closest('[data-motion]')!
      .querySelector<HTMLElement>(sel) ?? document.querySelector<HTMLElement>(sel)!
  expect(
    (screen.getByTestId('dial').element() as HTMLElement).closest('[data-motion="off"]'),
  ).not.toBeNull()
  expect(
    (screen.getByTestId('knob').element() as HTMLElement).closest('[data-motion="off"]'),
  ).not.toBeNull()
  for (const [id, handle, face] of [
    ['dial', '.ui-dial-dial', '.ui-dial-face'],
    ['knob', '.ui-knob-dial', '.ui-knob-face'],
    ['slider', '.ui-slider-thumb', '.ui-slider-thumb'],
  ] as const) {
    const scale = await pressed(q(id, handle), q(id, face))
    expect(scale === 'none' || scale === '1', `${id}: ${scale}`).toBe(true)
  }
})

test('motion off: a button switches its loading look at once, nothing eases', async () => {
  const loading = shallowRef(false)
  await render(() =>
    h(Button, { loading: loading.value, loader: 'inline', motion: false }, () =>
      loading.value ? 'Saving…' : 'Save as draft',
    ),
  )
  await sleep(100)
  const button = document.querySelector<HTMLElement>('.ui-button')!
  loading.value = true
  await nextTick()
  await new Promise(requestAnimationFrame)
  // The loading look's own motion only: a hover's colour fade (the pointer left over from another
  // test) isn't part of it.
  const moving = button
    .getAnimations({ subtree: true })
    .filter((a) =>
      a instanceof CSSTransition
        ? /opacity|scale|translate|width|filter/.test(a.transitionProperty)
        : !(a instanceof CSSAnimation),
    )
  expect(moving.map((a) => (a instanceof CSSTransition ? a.transitionProperty : 'script'))).toEqual(
    [],
  )
  expect(getComputedStyle(button.querySelector('.ui-button-loader')!).opacity).toBe('1')
})
