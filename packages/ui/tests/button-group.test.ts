import '../src/style.css'
import { page, userEvent } from 'vitest/browser'
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { createApp, h, nextTick, ref, shallowRef } from 'vue'
import ButtonGroupFixture from './fixtures/ButtonGroupFixture.vue'
import ButtonGroup from '../src/components/ButtonGroup/ButtonGroup.vue'
import Button from '../src/components/Button/Button.vue'

test('has an accessible group role and name', async () => {
  const screen = await render(ButtonGroupFixture)
  try {
    await expect.element(page.getByRole('group', { name: 'Actions' })).toBeVisible()
  } finally {
    await screen.unmount()
  }
})

test('every button keeps its own native tab order — no roving tabindex', async () => {
  const screen = await render(ButtonGroupFixture)
  try {
    const buttons = Array.from(screen.container.querySelectorAll<HTMLButtonElement>('.ui-button'))
    expect(buttons.map((b) => b.tabIndex)).toEqual([0, 0, 0])
  } finally {
    await screen.unmount()
  }
})

test('horizontal: only the first/last button keep outer-corner radius, shared inner edges are square', async () => {
  const screen = await render(ButtonGroupFixture)
  try {
    const [first, middle, last] = Array.from(
      screen.container.querySelectorAll<HTMLButtonElement>('.ui-button'),
    )
    const firstStyle = getComputedStyle(first)
    const middleStyle = getComputedStyle(middle)
    const lastStyle = getComputedStyle(last)

    expect(firstStyle.borderStartStartRadius).not.toBe('0px')
    expect(firstStyle.borderEndStartRadius).not.toBe('0px')
    expect(firstStyle.borderStartEndRadius).toBe('0px')
    expect(firstStyle.borderEndEndRadius).toBe('0px')

    expect(middleStyle.borderStartStartRadius).toBe('0px')
    expect(middleStyle.borderStartEndRadius).toBe('0px')
    expect(middleStyle.borderEndStartRadius).toBe('0px')
    expect(middleStyle.borderEndEndRadius).toBe('0px')

    expect(lastStyle.borderStartEndRadius).not.toBe('0px')
    expect(lastStyle.borderEndEndRadius).not.toBe('0px')
    expect(lastStyle.borderStartStartRadius).toBe('0px')
    expect(lastStyle.borderEndStartRadius).toBe('0px')
  } finally {
    await screen.unmount()
  }
})

test('vertical orientation applies the vertical modifier class', async () => {
  const screen = await render(ButtonGroupFixture, { props: { orientation: 'vertical' } })
  try {
    const group = screen.container.querySelector('[role="group"]')
    expect(group?.classList.contains('ui-button-group--vertical')).toBe(true)
  } finally {
    await screen.unmount()
  }
})

test('a disabled button in the group is still disabled', async () => {
  const screen = await render(ButtonGroupFixture)
  try {
    const snooze = screen.container.querySelector<HTMLButtonElement>('.ui-button[disabled]')
    expect(snooze).not.toBeNull()
    expect(snooze?.textContent?.trim()).toBe('Snooze')
  } finally {
    await screen.unmount()
  }
})

test('small segments keep 24px uncovered by the 1px overlap, even on a 14px root', async () => {
  const root = document.documentElement
  const previous = root.style.fontSize
  root.style.fontSize = '14px'
  try {
    const screen = await render(() =>
      h('div', { style: 'display: grid; gap: 2rem; justify-items: start' }, [
        h(ButtonGroup, null, () => [
          h(Button, { size: 'sm', icon: true, 'aria-label': 'Out' }, () => '-'),
          h(Button, { size: 'sm', icon: true, 'aria-label': 'In' }, () => '+'),
        ]),
        h(ButtonGroup, { orientation: 'vertical' }, () => [
          h(Button, { size: 'sm' }, () => 'Up'),
          h(Button, { size: 'sm' }, () => 'Down'),
        ]),
      ]),
    )
    const [first, second, top, bottom] = screen.container.querySelectorAll('.ui-button')
    const a = first!.getBoundingClientRect()
    const b = second!.getBoundingClientRect()
    expect(b.left - a.left).toBeGreaterThanOrEqual(24)
    const c = top!.getBoundingClientRect()
    const d = bottom!.getBoundingClientRect()
    expect(d.top - c.top).toBeGreaterThanOrEqual(24)
  } finally {
    root.style.fontSize = previous
  }
})

test('ButtonGroup attached={false}: separate buttons with a gap, still a toggling group', async () => {
  const model = shallowRef<string | null>(null)
  const screen = await render(() =>
    h(
      ButtonGroup,
      {
        attached: false,
        ariaLabel: 'Days',
        modelValue: model.value,
        'onUpdate:modelValue': (value: unknown) => (model.value = value as string | null),
      },
      () => [h(Button, { value: 'mon' }, () => 'Mon'), h(Button, { value: 'tue' }, () => 'Tue')],
    ),
  )
  const group = screen.container.querySelector<HTMLElement>('[role="group"]')!
  expect(getComputedStyle(group).columnGap).not.toBe('normal')
  const [mon, tue] = Array.from(group.querySelectorAll<HTMLButtonElement>('.ui-button'))
  expect(getComputedStyle(tue!).marginInlineStart).toBe('0px')
  expect(getComputedStyle(mon!).borderEndEndRadius).not.toBe('0px')
  expect(getComputedStyle(tue!).borderStartStartRadius).not.toBe('0px')
  await userEvent.click(tue!)
  expect(model.value).toBe('tue')
  await expect.element(tue!).toHaveAttribute('aria-pressed', 'true')
  await screen.unmount()
})

test('attached: a segment wrapped in a Menu trigger or a SplitButton still joins', async () => {
  const Menu = (await import('../src/components/Menu/Menu.vue')).default
  const SplitButton = (await import('../src/components/SplitButton/SplitButton.vue')).default
  const items = [{ label: 'One', value: 'one' }]
  const screen = await render(() =>
    h(ButtonGroup, { 'aria-label': 'Wrapped' }, () => [
      h(Button, null, () => 'First'),
      h(Menu as never, { items }, { trigger: () => h(Button, null, () => 'Menu') }),
      h(SplitButton as never, { items }, () => 'Split'),
    ]),
  )
  try {
    const [first, menu, main, trigger] = Array.from(
      screen.container.querySelectorAll<HTMLButtonElement>('.ui-button'),
    ).map((el) => getComputedStyle(el))
    expect(first!.borderStartEndRadius).toBe('0px')
    expect(menu!.borderStartStartRadius).toBe('0px')
    expect(menu!.borderStartEndRadius).toBe('0px')
    expect(menu!.marginInlineStart).toBe('-1px')
    expect(main!.borderStartStartRadius).toBe('0px')
    expect(main!.marginInlineStart).toBe('-1px')
    // The last segment keeps its outer corner.
    expect(trigger!.borderStartEndRadius).not.toBe('0px')
  } finally {
    await screen.unmount()
  }
})

test.each([false, true])(
  'a v-model that starts out undefined toggles (multiple: %s)',
  (multiple) => {
    const picked = ref<unknown>()
    const host = document.createElement('div')
    document.body.append(host)
    const app = createApp({
      render: () =>
        h(
          ButtonGroup,
          {
            multiple,
            modelValue: picked.value as never,
            'onUpdate:modelValue': (value: unknown) => (picked.value = value),
          },
          () => [1, 2].map((n) => h(Button, { value: n }, () => String(n))),
        ),
    })
    app.mount(host)
    const [first, second] = host.querySelectorAll('button')
    expect(first!.getAttribute('aria-pressed')).toBe('false')
    second!.click()
    expect(picked.value).toEqual(multiple ? [2] : 2)
    app.unmount()
    host.remove()
  },
)

test('Button: a v-model:pressed that starts out undefined turns on', async () => {
  const on = ref<boolean>()
  const host = document.createElement('div')
  document.body.append(host)
  const app = createApp({
    render: () =>
      h(
        Button,
        { pressed: on.value, 'onUpdate:pressed': (value: boolean) => (on.value = value) },
        () => 'Star',
      ),
  })
  app.mount(host)
  const button = host.querySelector('button')!
  expect(button.getAttribute('aria-pressed')).toBe('false')
  button.click()
  await nextTick()
  expect([on.value, button.getAttribute('aria-pressed')]).toEqual([true, 'true'])
  button.click()
  expect(on.value).toBe(false)
  app.unmount()
  host.remove()
})
