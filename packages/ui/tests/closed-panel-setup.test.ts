// A closed Select, Combobox, TreeSelect or DatePicker starts its panel's watchers at the first
// touch or open: opened from outside with neither, it is still placed and still closes on Escape
// and outside clicks.
import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, shallowRef } from 'vue'
import Combobox from '../src/components/Combobox/Combobox.vue'
import DatePicker from '../src/components/DatePicker/DatePicker.vue'
import Select from '../src/components/Select/Select.vue'
import TreeSelect from '../src/components/TreeSelect/TreeSelect.vue'

const items = ['Apple', 'Banana', 'Cherry']
const cases = [
  ['Select', Select, { items }],
  ['Combobox', Combobox, { items }],
  ['TreeSelect', TreeSelect, { items: [{ label: 'Apple', value: 'apple' }] }],
  ['DatePicker', DatePicker, {}],
] as const

function mountOpenedFromOutside(C: unknown, props: object) {
  const open = shallowRef(false)
  render({
    render: () => [
      h('p', { class: 'outside', style: 'height: 40px' }, 'outside'),
      h(C as never, {
        ...props,
        open: open.value,
        'onUpdate:open': (v: boolean) => (open.value = v),
      }),
    ],
  })
  open.value = true
  return open
}
const placed = () =>
  vi.waitFor(() => {
    const positioner = document.querySelector<HTMLElement>('.ui-select-positioner')
    expect(positioner).not.toBeNull()
    expect(positioner!.style.visibility).not.toBe('hidden')
  })

for (const [name, C, props] of cases) {
  test(`${name} opened by v-model:open alone is placed and closes on Escape`, async () => {
    const open = mountOpenedFromOutside(C, props)
    await placed()
    await userEvent.keyboard('{Escape}')
    await vi.waitFor(() => expect(open.value).toBe(false))
  })

  test(`${name} opened by v-model:open alone closes on an outside click`, async () => {
    const open = mountOpenedFromOutside(C, props)
    await placed()
    await userEvent.click(document.querySelector('.outside')!)
    await vi.waitFor(() => expect(open.value).toBe(false))
  })
}
