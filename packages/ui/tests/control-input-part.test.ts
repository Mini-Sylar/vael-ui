import '../src/style.css'
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h } from 'vue'
import Checkbox from '../src/components/Checkbox/Checkbox.vue'
import Radio from '../src/components/Radio/Radio.vue'
import RadioGroup from '../src/components/RadioGroup/RadioGroup.vue'
import Switch from '../src/components/Switch/Switch.vue'

test.each([
  ['Checkbox', Checkbox, 'ui-checkbox-input'],
  ['Radio', Radio, 'ui-radio-input'],
  ['Switch', Switch, 'ui-switch-input'],
] as const)('%s: ui.input reaches the native input', async (_, component, base) => {
  const control = () =>
    h(component as never, {
      label: 'Notify me',
      value: 'a',
      ui: { input: { class: 'my-hit', style: { inset: '-6px' } } },
    })
  const screen = await render(() =>
    component === Radio ? h(RadioGroup, { label: 'Pick' }, { default: control }) : control(),
  )
  const input = screen.container.querySelector('input')!
  expect(input.classList).toContain(base)
  expect(input.classList).toContain('my-hit')
  expect(input.style.inset).toBe('-6px')
})
