import { expect, test } from 'vitest'
import { userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-vue'
import { h } from 'vue'
import Button from '../src/components/Button/Button.vue'
import Card from '../src/components/Card/Card.vue'
import Checkbox from '../src/components/Checkbox/Checkbox.vue'
import Chip from '../src/components/Chip/Chip.vue'
import Switch from '../src/components/Switch/Switch.vue'

const SAFARI = CSS.supports('font', '-apple-system-body')
const PARTS = [
  '.ui-button-inner',
  '.ui-checkbox-box',
  '.ui-switch-thumb',
  '.ui-chip-remove',
  '.ui-card--interactive',
]

function screen() {
  return render({
    render: () =>
      h('div', { style: 'display:grid;gap:40px;padding:40px' }, [
        h(Button, null, () => 'Save'),
        h(Checkbox, { modelValue: true, label: 'Done' }),
        h(Switch, { modelValue: true, label: 'On' }),
        h(Chip, { label: 'Design', removable: true }),
        h(Card, { interactive: true }, () => 'Plan'),
      ]),
  })
}

// Dozens of these in a list, each on its own layer, and Safari paints a fast scroll too late.
// Nor on hover: one made in a row still arriving was never painted, its label gone until the mouse moved.
test('in Safari a control has no layer at rest or hovered', async () => {
  const { container } = await screen()
  for (const part of PARTS) {
    const el = container.querySelector<HTMLElement>(part)!
    expect(getComputedStyle(el).willChange, part).toBe(SAFARI ? 'auto' : 'transform')
    await userEvent.hover(el, { force: true })
    expect(getComputedStyle(el).willChange, part).toBe(SAFARI ? 'auto' : 'transform')
    await userEvent.unhover(el)
  }
})

test('hovering moves nothing placed inside a button', async () => {
  const { container } = await render({
    render: () =>
      h('div', { style: 'padding:40px' }, [
        h(Button, null, () => ['Save', h('i', { style: 'position:absolute;inset:0' })]),
      ]),
  })
  const mark = container.querySelector('i')!
  const rest = mark.getBoundingClientRect().toJSON()
  await userEvent.hover(container.querySelector('.ui-button')!)
  expect(mark.getBoundingClientRect().toJSON()).toEqual(rest)
})
