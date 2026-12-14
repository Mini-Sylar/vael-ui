import '../src/style.css'
import { h } from 'vue'
import { userEvent } from 'vitest/browser'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import RadioGroupFixture from './fixtures/RadioGroupFixture.vue'
import Field from '../src/components/Field/Field.vue'
import RadioGroup from '../src/components/RadioGroup/RadioGroup.vue'
import Radio from '../src/components/Radio/Radio.vue'

test('click selects; model updates and change fires once per distinct selection', async () => {
  const screen = await render(RadioGroupFixture, {})
  const free = screen.container.querySelector<HTMLInputElement>('input[value="free"]')!

  await userEvent.click(free)
  await expect.element(screen.getByTestId('value')).toHaveTextContent('free')
  await expect.element(screen.getByTestId('changes')).toHaveTextContent('1')

  // Re-clicking the already-selected option is a native no-op — no re-fire.
  await userEvent.click(free)
  await expect.element(screen.getByTestId('changes')).toHaveTextContent('1')
})

test('arrow keys move selection natively and skip the disabled option', async () => {
  const screen = await render(RadioGroupFixture, {})
  const free = screen.container.querySelector<HTMLInputElement>('input[value="free"]')!
  free.focus()

  await userEvent.keyboard('{ArrowDown}')
  await expect.element(screen.getByTestId('value')).toHaveTextContent('pro')

  // "enterprise" is disabled: native roving never selects it. Chromium wraps back to "free";
  // Safari's native radios stay on "pro". Either way, the disabled one is skipped.
  await userEvent.keyboard('{ArrowDown}')
  await new Promise((resolve) => setTimeout(resolve, 100))
  expect(screen.getByTestId('value').element().textContent).not.toContain('enterprise')
  if (navigator.userAgent.includes('Chrome'))
    await expect.element(screen.getByTestId('value')).toHaveTextContent('free')
})

test('group disabled blocks every radio in it', async () => {
  const screen = await render(RadioGroupFixture, { props: { disabled: true } })
  for (const value of ['free', 'pro', 'enterprise']) {
    const input = screen.container.querySelector<HTMLInputElement>(`input[value="${value}"]`)!
    expect(input.disabled).toBe(true)
  }
})

test('FormData carries the shared name and selected value', async () => {
  const screen = await render(RadioGroupFixture, {})
  const form = screen.container.querySelector<HTMLFormElement>('[data-testid="form"]')!
  const data = new FormData(form)
  expect(data.get('plan')).toBe('a')
})

test('Field label wires aria-labelledby on the group', async () => {
  const screen = await render(Field, {
    props: { label: 'Plan' },
    slots: {
      default: () =>
        h(RadioGroup, { modelValue: null }, () => [
          h(Radio, { value: 'a', label: 'A' }),
          h(Radio, { value: 'b', label: 'B' }),
        ]),
    },
  })
  const group = screen.container.querySelector('.ui-radio-group')!
  const label = screen.container.querySelector('.ui-field-label')!
  expect(group.getAttribute('aria-labelledby')).toBe(label.id)
})

test('a Radio outside a RadioGroup throws', async () => {
  await expect(render(Radio, { props: { value: 'x' } })).rejects.toThrow()
})

test('a Radio passes id and aria-* to its native input', async () => {
  const screen = await render({
    components: { RadioGroup, Radio },
    template: `<RadioGroup aria-label="Plan"><Radio value="a" aria-label="Starter" /><Radio value="b" id="pro" data-testid="root" /></RadioGroup><label for="pro">Pro</label>`,
  })
  await expect.element(screen.getByRole('radio', { name: 'Starter' })).toBeInTheDocument()
  await expect.element(screen.getByRole('radio', { name: 'Pro' })).toHaveAttribute('id', 'pro')
  await expect.element(screen.getByTestId('root')).toHaveClass('ui-radio')
})

test('Radio: ui.frame and ui.dot reach the circle box and the dot, for a colour swatch', async () => {
  const screen = await render(() =>
    h(RadioGroup, { modelValue: 'red', 'aria-label': 'Colour' }, () =>
      h(Radio, {
        value: 'red',
        'aria-label': 'Red',
        ui: {
          frame: { class: 'swatch', style: { inlineSize: '28px', blockSize: '28px' } },
          control: { style: { background: 'rgb(220, 38, 38)' } },
          dot: { style: { background: 'rgb(255, 255, 255)' } },
        },
      }),
    ),
  )
  const frame = screen.container.querySelector<HTMLElement>('.ui-radio-frame')!
  expect(frame).toHaveClass('swatch')
  expect(frame.getBoundingClientRect().width).toBe(28)
  const dot = screen.container.querySelector<HTMLElement>('.ui-radio-dot')!
  expect(getComputedStyle(dot).backgroundColor).toBe('rgb(255, 255, 255)')
})

test('Radio: ui.text reaches the label-and-description wrapper', async () => {
  const screen = await render(() =>
    h(RadioGroup, { modelValue: 'a', 'aria-label': 'Plan' }, () =>
      h(Radio, {
        value: 'a',
        label: 'Basic',
        description: 'One seat',
        ui: { text: { class: 'tile-text', style: { display: 'grid' } } },
      }),
    ),
  )
  const text = screen.container.querySelector<HTMLElement>('.ui-radio-text')!
  expect(text.classList.contains('tile-text')).toBe(true)
  expect(getComputedStyle(text).display).toBe('grid')
  await screen.unmount()
})

test('Radio: a consumer @click fires once per click, with the MouseEvent', async () => {
  const onClick = vi.fn()
  const screen = await render(() =>
    h(RadioGroup, { modelValue: 'a' }, () => [h(Radio, { value: 'a', label: 'Alpha', onClick })]),
  )
  await userEvent.click(screen.getByText('Alpha'))
  expect(onClick).toHaveBeenCalledTimes(1)
  expect(onClick.mock.calls[0]![0]).toBeInstanceOf(MouseEvent)
  await userEvent.click(screen.container.querySelector('input')!)
  expect(onClick).toHaveBeenCalledTimes(2)
  await screen.unmount()
})
