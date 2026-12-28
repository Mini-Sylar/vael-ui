// A radio group is one Tab stop, the checked radio: that's where a dialog's focus starts, and where
// Tab turns back at its end.
import { h, ref } from 'vue'
import { afterEach, expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import Dialog from '../src/components/Dialog/Dialog.vue'
import Radio from '../src/components/Radio/Radio.vue'
import RadioGroup from '../src/components/RadioGroup/RadioGroup.vue'
import { tab } from './utils/keys'

afterEach(() => document.body.replaceChildren())

const focused = () => (document.activeElement as HTMLInputElement | null)?.value

async function open(value: string | undefined, lead?: () => unknown) {
  const picked = ref(value)
  render({
    render: () => [
      h('button', 'Before'),
      h(Dialog, { open: true, showClose: false, motion: false, 'aria-label': 'Arrive' }, {
        default: () => [
          lead?.(),
          h(
            RadioGroup,
            { modelValue: picked.value, 'aria-label': 'Time' },
            { default: () => ['12', '13', '14'].map((at) => h(Radio, { value: at, label: at })) },
          ),
        ],
      } as never),
      h('button', 'After'),
    ],
  })
  await vi.waitFor(() => expect(document.activeElement?.closest('.ui-dialog-panel')).toBeTruthy())
}

test('focus starts on the checked radio', async () => {
  await open('13')
  await vi.waitFor(() => expect(focused()).toBe('13'))
})

test('with none checked it starts on the first', async () => {
  await open(undefined)
  await vi.waitFor(() => expect(focused()).toBe('12'))
})

test('Tab stays inside when the group is last', async () => {
  await open('13', () => h('input', { value: 'name' }))
  await vi.waitFor(() => expect(focused()).toBe('name'))
  await tab()
  expect(focused()).toBe('13')
  await tab()
  expect(focused()).toBe('name')
})
