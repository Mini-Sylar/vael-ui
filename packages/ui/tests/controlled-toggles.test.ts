// A parent that declines a toggle: the native input goes back to what the model says.
import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, shallowRef } from 'vue'
import Checkbox from '../src/components/Checkbox/Checkbox.vue'
import Switch from '../src/components/Switch/Switch.vue'
import RadioGroup from '../src/components/RadioGroup/RadioGroup.vue'
import Radio from '../src/components/Radio/Radio.vue'

const declined = (comp: typeof Checkbox | typeof Switch, extra: Record<string, unknown> = {}) =>
  defineComponent(() => {
    const on = shallowRef(false)
    const allow = shallowRef(false)
    return () =>
      h('div', [
        h(comp as never, {
          modelValue: on.value,
          label: 'Toggle',
          ...extra,
          'onUpdate:modelValue': (v: boolean) => {
            if (allow.value) on.value = v
          },
        }),
        h('button', { 'data-testid': 'allow', onClick: () => (allow.value = true) }, 'allow'),
      ])
  })

test('Checkbox: a declined toggle leaves the native input unchecked', async () => {
  const screen = await render(declined(Checkbox))
  const input = screen.container.querySelector<HTMLInputElement>('.ui-checkbox-input')!
  await userEvent.click(input)
  expect(input.checked).toBe(false)
  expect(input.closest('.ui-checkbox')!.getAttribute('data-state')).toBe('unchecked')
  // The next click still asks for checked.
  await userEvent.click(screen.getByTestId('allow'))
  await userEvent.click(input)
  expect(input.checked).toBe(true)
  expect(input.closest('.ui-checkbox')!.getAttribute('data-state')).toBe('checked')
})

test('Checkbox: a declined click keeps it indeterminate', async () => {
  const screen = await render(declined(Checkbox, { indeterminate: true }))
  const input = screen.container.querySelector<HTMLInputElement>('.ui-checkbox-input')!
  expect(input.indeterminate).toBe(true)
  await userEvent.click(input)
  expect(input.checked).toBe(false)
  expect(input.indeterminate).toBe(true)
})

test('Checkbox: a @click parent that decides, with a no-op update listener, stays on its value', async () => {
  const screen = await render(
    defineComponent(() => {
      const on = shallowRef(false)
      return () =>
        h(Checkbox, {
          modelValue: on.value,
          label: 'Toggle',
          'onUpdate:modelValue': () => {},
          onClick: () => {},
        })
    }),
  )
  const input = screen.container.querySelector<HTMLInputElement>('.ui-checkbox-input')!
  await userEvent.click(input)
  expect(input.checked).toBe(false)
  expect(input.closest('.ui-checkbox')!.getAttribute('data-state')).toBe('unchecked')
})

test('Switch: a declined toggle leaves the native input off', async () => {
  const screen = await render(declined(Switch))
  const input = screen.container.querySelector<HTMLInputElement>('.ui-switch-input')!
  await userEvent.click(input)
  expect(input.checked).toBe(false)
  expect(input.closest('.ui-switch')!.getAttribute('data-state')).toBe('unchecked')
})

test('Radio: a declined selection keeps the native radios on the model', async () => {
  const screen = await render(
    defineComponent(() => {
      const value = shallowRef('a')
      return () =>
        h(
          RadioGroup,
          { modelValue: value.value, 'onUpdate:modelValue': () => {}, 'aria-label': 'Pick' },
          () => [h(Radio, { value: 'a', label: 'A' }), h(Radio, { value: 'b', label: 'B' })],
        )
    }),
  )
  const [a, b] = screen.container.querySelectorAll<HTMLInputElement>('.ui-radio-input')
  await userEvent.click(b!)
  expect(b!.checked).toBe(false)
  expect(a!.checked).toBe(true)
})
