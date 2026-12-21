import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import CheckboxFixture from './fixtures/CheckboxFixture.vue'
import Checkbox from '../src/components/Checkbox/Checkbox.vue'
import { h, nextTick, ref, shallowRef } from 'vue'
import { clickAndFocus } from './utils/keys'

test('click toggles the boolean model; label click toggles it too', async () => {
  const screen = await render(CheckboxFixture, {})
  const input = screen.container.querySelector<HTMLInputElement>(
    '[data-testid="basic"] .ui-checkbox-input',
  )!
  await expect.element(screen.getByTestId('bool-value')).toHaveTextContent('false')

  await userEvent.click(input)
  await expect.element(screen.getByTestId('bool-value')).toHaveTextContent('true')

  await userEvent.click(screen.getByText('Subscribe'))
  await expect.element(screen.getByTestId('bool-value')).toHaveTextContent('false')
})

test('Space toggles a focused checkbox', async () => {
  const screen = await render(CheckboxFixture, {})
  const input = screen.container.querySelector<HTMLInputElement>(
    '[data-testid="basic"] .ui-checkbox-input',
  )!
  input.focus()
  await userEvent.keyboard(' ')
  await expect.element(screen.getByTestId('bool-value')).toHaveTextContent('true')
})

test('array model reflects membership via the value prop', async () => {
  const screen = await render(CheckboxFixture, {})
  const a = screen.container.querySelector<HTMLInputElement>(
    '[data-testid="opt-a"] .ui-checkbox-input',
  )!
  const b = screen.container.querySelector<HTMLInputElement>(
    '[data-testid="opt-b"] .ui-checkbox-input',
  )!

  await userEvent.click(a)
  await expect.element(screen.getByTestId('group-value')).toHaveTextContent('["a"]')
  await userEvent.click(b)
  await expect.element(screen.getByTestId('group-value')).toHaveTextContent('["a","b"]')
  await userEvent.click(a)
  await expect.element(screen.getByTestId('group-value')).toHaveTextContent('["b"]')
})

test('indeterminate sets and clears the native property, not an attribute', async () => {
  const screen = await render(Checkbox, { props: { indeterminate: true } })
  const input = screen.container.querySelector<HTMLInputElement>('.ui-checkbox-input')!
  await vi.waitFor(() => expect(input.indeterminate).toBe(true))
  expect(input.hasAttribute('indeterminate')).toBe(false)

  await screen.rerender({ indeterminate: false })
  await vi.waitFor(() => expect(input.indeterminate).toBe(false))
})

test('disabled blocks interaction', async () => {
  const screen = await render(Checkbox, { props: { disabled: true, label: 'Off' } })
  const input = screen.container.querySelector<HTMLInputElement>('.ui-checkbox-input')!
  expect(input.disabled).toBe(true)
})

test('form participation: FormData carries the name for a checked box', async () => {
  const screen = await render(CheckboxFixture, {})
  const form = screen.container.querySelector<HTMLFormElement>('[data-testid="form"]')!
  const input = screen.container.querySelector<HTMLInputElement>(
    '[data-testid="form-check"] .ui-checkbox-input',
  )!
  expect(input.checked).toBe(true)
  const data = new FormData(form)
  expect(data.get('agree')).toBe('on')
})

test('no draw animation on initial checked mount; transitions resume right after', async () => {
  // render()'s own async completion (a trace-mark round-trip) now takes long enough that awaiting
  // it first lets the first-paint mark's own nextTick removal fire before we ever see it - the actual
  // mount (and onMounted's synchronous class application) still happens the instant render() is
  // called, before its internal await, so check the DOM through that unawaited call instead.
  const pending = render(Checkbox, { props: { modelValue: true, label: 'Pre-checked' } })
  const root = document.querySelector<HTMLElement>('.ui-checkbox')!
  expect(root).toHaveAttribute('data-fresh')
  expect(getComputedStyle(root.querySelector('.ui-checkbox-check path')!).transitionProperty).toBe(
    'none',
  )
  await pending
  await vi.waitFor(() => expect(root).not.toHaveAttribute('data-fresh'))
  expect(
    getComputedStyle(root.querySelector('.ui-checkbox-check path')!).transitionProperty,
  ).not.toBe('none')
})

test('motion=false keeps the no-anim class permanently, past first paint', async () => {
  const screen = await render(Checkbox, { props: { motion: false, label: 'No motion' } })
  const root = screen.container.querySelector<HTMLElement>('.ui-checkbox')!
  // Long enough for the sibling test's own first-paint guard to have
  // resolved by now — the class staying past that point is motion's doing.
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  expect(root).toHaveClass('ui-checkbox--no-anim')
})

test('id and aria-* reach the native input, so an outside label or aria-label names it', async () => {
  const screen = await render({
    components: { Checkbox },
    template: `<div><label for="terms">Terms</label><Checkbox id="terms" data-testid="root" /><Checkbox aria-label="Select row" /></div>`,
  })
  await expect
    .element(screen.getByRole('checkbox', { name: 'Terms' }))
    .toHaveAttribute('id', 'terms')
  await expect.element(screen.getByRole('checkbox', { name: 'Select row' })).toBeInTheDocument()
  await expect.element(screen.getByTestId('root')).toHaveClass('ui-checkbox')
  expect(document.querySelectorAll('[aria-label="Select row"]')).toHaveLength(1)
})

test('Checkbox: ui.check styles the mark; #indicator replaces it and gets the state', async () => {
  const checked = shallowRef(false)
  const screen = await render(() => [
    h(Checkbox, { label: 'Built-in', ui: { check: 'my-check' } }),
    h(
      Checkbox,
      {
        label: 'Own',
        indeterminate: false,
        modelValue: checked.value,
        'onUpdate:modelValue': (value: unknown) => (checked.value = value as boolean),
      },
      {
        indicator: ({ checked: on }: { checked: boolean; indeterminate: boolean }) =>
          h('svg', { class: 'own-mark', 'data-on': String(on) }),
      },
    ),
  ])
  const [builtIn, own] = Array.from(screen.container.querySelectorAll<HTMLElement>('.ui-checkbox'))
  expect(builtIn!.querySelector('svg')!.classList.contains('my-check')).toBe(true)
  expect(builtIn!.querySelector('svg')!.classList.contains('ui-checkbox-check')).toBe(true)
  expect(own!.querySelector('.ui-checkbox-check')).toBeNull()
  expect(own!.querySelector('.own-mark')!.getAttribute('data-on')).toBe('false')
  await userEvent.click(own!.querySelector('input')!)
  await vi.waitFor(() =>
    expect(own!.querySelector('.own-mark')!.getAttribute('data-on')).toBe('true'),
  )
  // The custom mark draws the indeterminate state itself: no built-in dash.
  expect(getComputedStyle(own!.querySelector('.ui-checkbox-box')!, '::after').content).toBe('none')
  await screen.unmount()
})

test('Checkbox: a consumer @click fires once per toggle, with the MouseEvent', async () => {
  const onClick = vi.fn()
  const screen = await render(() => h(Checkbox, { label: 'Subscribe', onClick }))
  await userEvent.click(screen.getByText('Subscribe'))
  expect(onClick).toHaveBeenCalledTimes(1)
  expect(onClick.mock.calls[0]![0]).toBeInstanceOf(MouseEvent)
  await clickAndFocus(screen.container.querySelector('input')!)
  expect(onClick).toHaveBeenCalledTimes(2)
  await userEvent.keyboard(' ')
  expect(onClick).toHaveBeenCalledTimes(3)
  await screen.unmount()
})

test('dragging across boxes that share a name ticks them; going back undoes; the trailing click is not a toggle', async () => {
  const picked = ref<string[]>(['d'])
  const other = ref(false)
  const screen = await render({
    setup: () => () =>
      h('div', [
        ...['a', 'b', 'c', 'd'].map((value) =>
          h(Checkbox, {
            name: 'subtasks',
            value,
            label: value,
            modelValue: picked.value,
            'onUpdate:modelValue': (next: unknown) => (picked.value = next as string[]),
          }),
        ),
        h(Checkbox, {
          label: 'alone',
          modelValue: other.value,
          'onUpdate:modelValue': (next: unknown) => (other.value = next as boolean),
        }),
      ]),
  })
  const inputs = [...screen.container.querySelectorAll<HTMLInputElement>('input')]
  const at = (el: Element, type: string) =>
    el.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        pointerId: 41,
        button: 0,
        buttons: type === 'pointerup' ? 0 : 1,
        pointerType: 'mouse',
      }),
    )
  at(inputs[0]!, 'pointerdown')
  // The first press on a named box loads the drag code.
  await vi.waitFor(() => import('../src/composables/checkDrag'))
  await new Promise((r) => setTimeout(r))
  at(inputs[1]!, 'pointermove')
  at(inputs[2]!, 'pointermove')
  await vi.waitFor(() => expect([...picked.value].sort()).toEqual(['a', 'b', 'c', 'd']))
  // Back over b: c goes back to how it was.
  at(inputs[1]!, 'pointermove')
  await vi.waitFor(() => expect([...picked.value].sort()).toEqual(['a', 'b', 'd']))
  // Moving off the boxes changes nothing; the release and its click don't toggle again.
  at(screen.container, 'pointermove')
  at(inputs[1]!, 'pointerup')
  inputs[1]!.click()
  await nextTick()
  expect([...picked.value].sort()).toEqual(['a', 'b', 'd'])
  // A plain click is one toggle, as always.
  await new Promise((r) => setTimeout(r))
  await userEvent.click(inputs[3]!)
  expect([...picked.value].sort()).toEqual(['a', 'b'])
  // A box with no name of its own isn't in any group.
  at(inputs[4]!, 'pointerdown')
  at(inputs[3]!, 'pointermove')
  at(inputs[4]!, 'pointerup')
  await nextTick()
  expect(other.value).toBe(false)
  expect([...picked.value].sort()).toEqual(['a', 'b'])
})
