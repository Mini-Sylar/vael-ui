import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, nextTick, ref } from 'vue'
import Input from '../src/components/Input/Input.vue'
import Select from '../src/components/Select/Select.vue'
import Combobox from '../src/components/Combobox/Combobox.vue'
import { tab } from './utils/keys'

function clearableInput(initial: string, props: Record<string, unknown> = {}) {
  const model = ref(initial)
  const onClear = vi.fn()
  const Wrapper = defineComponent({
    setup: () => () =>
      h(Input, {
        clearable: true,
        'aria-label': 'Search',
        ...props,
        modelValue: model.value,
        'onUpdate:modelValue': (value: string) => (model.value = value),
        onClear,
      }),
  })
  return { Wrapper, model, onClear }
}

test('clearable: a clear button shows while there is text, named from input.clear', async () => {
  const { Wrapper, model } = clearableInput('')
  const screen = await render(Wrapper)
  const clear = () => screen.container.querySelector<HTMLButtonElement>('.ui-input-clear')
  expect(clear()).toBeNull()
  model.value = 'milk'
  await nextTick()
  expect(clear()!.getAttribute('aria-label')).toBe('Clear')
  expect(clear()!.type).toBe('button')
})

test('clearable: pressing clear empties the input, emits clear and keeps focus in the input', async () => {
  const { Wrapper, model, onClear } = clearableInput('milk')
  const screen = await render(Wrapper)
  const input = screen.container.querySelector<HTMLInputElement>('input')!
  input.focus()
  await userEvent.click(screen.getByRole('button', { name: 'Clear' }))
  expect(model.value).toBe('')
  expect(onClear).toHaveBeenCalledTimes(1)
  expect(document.activeElement).toBe(input)
})

test('clearable: from the keyboard, focus goes back to the input', async () => {
  const { Wrapper, model } = clearableInput('milk')
  const screen = await render(Wrapper)
  const input = screen.container.querySelector<HTMLInputElement>('input')!
  input.focus()
  await tab()
  expect(document.activeElement).toBe(screen.container.querySelector('.ui-input-clear'))
  await userEvent.keyboard('{Enter}')
  expect(model.value).toBe('')
  await vi.waitFor(() => expect(document.activeElement).toBe(input))
})

test('clearable: no clear button while disabled or read-only', async () => {
  const off = await render(clearableInput('milk', { disabled: true }).Wrapper)
  expect(off.container.querySelector('.ui-input-clear')).toBeNull()
  const readonly = await render(clearableInput('milk', { readonly: true }).Wrapper)
  expect(readonly.container.querySelector('.ui-input-clear')).toBeNull()
})

test("Input clearable: the clear button is named 'Clear', not Select's wording", async () => {
  render(() => h(Input as never, { modelValue: 'hello', clearable: true, 'aria-label': 'Name' }))
  const clear = await vi.waitFor(() => document.querySelector('.ui-input-clear')!)
  expect(clear.getAttribute('aria-label')).toBe('Clear')
})

for (const [name, comp, clearClass, empty, value] of [
  ['Input', Input, '.ui-input-clear', '', 'milk'],
  ['Select', Select, '.ui-select-clear', undefined, 'a'],
  ['Combobox', Combobox, '.ui-combobox-clear', undefined, 'a'],
] as const)
  test(`${name}: a clear button there from the start shows as it is; one that comes later enters`, async () => {
    const model = ref<string | undefined>(value)
    const Wrapper = defineComponent({
      setup: () => () =>
        h(comp as never, {
          clearable: true,
          'aria-label': 'Field',
          items: [{ label: 'A', value: 'a' }],
          modelValue: model.value,
        }),
    })
    // Real transitions: the test renderer stubs them by default.
    const options = { global: { stubs: { transition: false } } }
    const screen = await render(Wrapper, options)
    const clear = () => screen.container.querySelector<HTMLElement>(clearClass)
    expect(clear()).not.toBeNull()
    expect(clear()!.className).not.toContain('ui-clear-enter')
    screen.unmount()

    model.value = empty
    const later = await render(Wrapper, options)
    expect(later.container.querySelector(clearClass)).toBeNull()
    model.value = value
    await vi.waitFor(() => expect(later.container.querySelector(clearClass)).not.toBeNull())
    expect(later.container.querySelector(clearClass)!.className).toContain('ui-clear-enter')
  })

// The browser's cross sits at the field's end and empties it when pressed.
test('clearable: a search field shows one cross, not the browser’s as well', async () => {
  const { Wrapper, model } = clearableInput('milk', { type: 'search' })
  const screen = await render(Wrapper, { global: { stubs: { transition: false } } })
  const input = screen.container.querySelector('input')!
  const cross = screen.container.querySelector('.ui-input-clear')!
  await Promise.all(cross.getAnimations({ subtree: true }).map((run) => run.finished))
  const box = input.getBoundingClientRect()
  for (const inset of [10, 14])
    await userEvent.click(input, { position: { x: box.width - inset, y: box.height / 2 } })
  expect(model.value).toBe('milk')
})
