// Gaps an app cleanup found: a picker with no dropzone, built-in tabs, a detached ButtonGroup,
// a frameless input, Radio's text part and Checkbox's own mark and click.
import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { afterEach, expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, shallowRef } from 'vue'
import { useFileDrop } from '../src/composables/useFileDrop'
import Tabs from '../src/components/Tabs/Tabs.vue'
import ButtonGroup from '../src/components/ButtonGroup/ButtonGroup.vue'
import Button from '../src/components/Button/Button.vue'
import Input from '../src/components/Input/Input.vue'
import Textarea from '../src/components/Textarea/Textarea.vue'
import Combobox from '../src/components/Combobox/Combobox.vue'
import RadioGroup from '../src/components/RadioGroup/RadioGroup.vue'
import Radio from '../src/components/Radio/Radio.vue'
import Checkbox from '../src/components/Checkbox/Checkbox.vue'
import Switch from '../src/components/Switch/Switch.vue'

afterEach(() => {
  vi.restoreAllMocks()
})

// Catches the picker input instead of opening the OS dialog, and picks `files` in it.
function stubPicker() {
  const opened: HTMLInputElement[] = []
  vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(function (
    this: HTMLInputElement,
  ) {
    opened.push(this)
  })
  return {
    opened,
    pick(files: File[]) {
      const input = opened.at(-1)!
      const transfer = new DataTransfer()
      for (const file of files) transfer.items.add(file)
      input.files = transfer.files
      input.dispatchEvent(new Event('change'))
    },
  }
}

const pdf = new File(['a'], 'a.pdf', { type: 'application/pdf' })
const png = new File(['b'], 'b.png', { type: 'image/png' })

test('useFileDrop: browse() opens a picker with accept and multiple, with no drop target', async () => {
  const picker = stubPicker()
  const onFiles = vi.fn()
  const multiple = shallowRef(true)
  let browse!: () => void
  const screen = await render(
    defineComponent({
      setup() {
        ;({ browse } = useFileDrop({ onFiles, accept: 'image/*', multiple }))
        return () => h('div')
      },
    }),
  )
  expect(picker.opened).toHaveLength(0)
  browse()
  const input = picker.opened[0]!
  expect(input.type).toBe('file')
  expect(input.accept).toBe('image/*')
  expect(input.multiple).toBe(true)
  expect(input.isConnected).toBe(false)
  picker.pick([pdf, png])
  expect(onFiles).toHaveBeenLastCalledWith([pdf, png])
  // Cleared, so the same file can be picked again.
  expect(input.value).toBe('')

  multiple.value = false
  browse()
  expect(picker.opened[1]).toBe(input)
  expect(input.multiple).toBe(false)
  picker.pick([png])
  expect(onFiles).toHaveBeenLastCalledWith([png])
  await screen.unmount()
})

test('useFileDrop: browse() does nothing while disabled; a drop target still takes drops', async () => {
  const picker = stubPicker()
  const onFiles = vi.fn()
  const disabled = shallowRef(true)
  let browse!: () => void
  const screen = await render(
    defineComponent({
      setup() {
        const zone = shallowRef<HTMLElement | null>(null)
        ;({ browse } = useFileDrop(zone, { onFiles, disabled, multiple: false }))
        return () => h('div', { ref: zone, 'data-testid': 'zone' })
      },
    }),
  )
  browse()
  expect(picker.opened).toHaveLength(0)
  disabled.value = false
  const zone = screen.container.querySelector('[data-testid="zone"]')!
  const transfer = new DataTransfer()
  transfer.items.add(pdf)
  transfer.items.add(png)
  zone.dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, bubbles: true }))
  // multiple: false passes the first file of a drop.
  expect(onFiles).toHaveBeenCalledWith([pdf])
  await screen.unmount()
})

test('Tabs: renders a tab per item with no default slot; #tab labels them; ui.item styles them', async () => {
  const active = shallowRef<'home' | 'billing'>('home')
  const screen = await render(() =>
    h(
      Tabs<'home' | 'billing'>,
      {
        active: active.value,
        'onUpdate:active': (value: 'home' | 'billing') => (active.value = value),
        items: ['home', 'billing'],
        'aria-label': 'Sections',
        ui: { item: 'my-tab' },
      },
      {
        tab: ({ item, active: on }: { item: string; active: boolean }) =>
          h('span', { class: 'label' }, `${item}${on ? ' (on)' : ''}`),
      },
    ),
  )
  const tabs = Array.from(screen.container.querySelectorAll<HTMLButtonElement>('[role="tab"]'))
  expect(tabs.map((tab) => tab.textContent)).toEqual(['home (on)', 'billing'])
  expect(tabs.every((tab) => tab.type === 'button' && tab.classList.contains('my-tab'))).toBe(true)
  expect(tabs.map((tab) => tab.tabIndex)).toEqual([0, -1])
  expect(screen.container.querySelector('.ui-tabs-indicator--background')).not.toBeNull()

  await userEvent.click(tabs[1]!)
  expect(active.value).toBe('billing')
  await expect.element(tabs[1]!).toHaveAttribute('aria-selected', 'true')
  await userEvent.keyboard('{ArrowLeft}')
  expect(active.value).toBe('home')
  await screen.unmount()
})

test('Tabs: with no #tab slot a tab shows its value; a default slot still renders your own', async () => {
  const screen = await render(() => [
    h(Tabs<'a' | 'b'>, { active: 'a', items: ['a', 'b'] }),
    h(
      Tabs<'x'>,
      { active: 'x', items: ['x'] },
      {
        default: ({ itemProps }: { itemProps: (item: 'x') => Record<string, unknown> }) =>
          h('a', { ...itemProps('x'), class: 'own' }, 'Mine'),
      },
    ),
  ])
  const lists = screen.container.querySelectorAll('[role="tablist"]')
  expect(Array.from(lists[0]!.querySelectorAll('[role="tab"]')).map((t) => t.textContent)).toEqual([
    'a',
    'b',
  ])
  expect(lists[1]!.querySelectorAll('button')).toHaveLength(0)
  expect(lists[1]!.querySelector('[role="tab"]')!.textContent).toBe('Mine')
  await screen.unmount()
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

test('Input/Textarea variant="plain": no frame; keyboard focus rings the control itself', async () => {
  const screen = await render(() => [
    h(Input, { variant: 'plain', 'aria-label': 'Plain' }),
    h(Textarea, { variant: 'plain', 'aria-label': 'Plain area' }),
    h(Combobox as never, { variant: 'plain', items: ['a'], 'aria-label': 'Pick' }),
  ])
  const [frame, comboFrame] = Array.from(
    screen.container.querySelectorAll<HTMLElement>('.ui-input--plain'),
  )
  const area = screen.container.querySelector<HTMLElement>('.ui-textarea--plain')!
  expect(comboFrame).toBeDefined()
  for (const el of [frame!, area]) {
    const style = getComputedStyle(el)
    expect(style.borderTopWidth).toBe('0px')
    expect(style.backgroundColor).toBe('rgba(0, 0, 0, 0)')
    expect(style.paddingInlineStart).toBe('0px')
  }
  await userEvent.keyboard('{Tab}')
  const input = frame!.querySelector<HTMLInputElement>('input')!
  await vi.waitFor(() => expect(document.activeElement).toBe(input))
  await vi.waitFor(() => expect(frame!.hasAttribute('data-focus-visible')).toBe(true))
  expect(getComputedStyle(frame!).outlineStyle).toBe('none')
  expect(getComputedStyle(input).outlineStyle).toBe('solid')
  await screen.unmount()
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
  await userEvent.click(screen.container.querySelector('input')!)
  expect(onClick).toHaveBeenCalledTimes(2)
  await userEvent.keyboard(' ')
  expect(onClick).toHaveBeenCalledTimes(3)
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

test('Switch: a consumer @click fires once per click, with the MouseEvent', async () => {
  const onClick = vi.fn()
  const screen = await render(() => h(Switch, { label: 'Wifi', onClick }))
  await userEvent.click(screen.getByText('Wifi'))
  expect(onClick).toHaveBeenCalledTimes(1)
  expect(onClick.mock.calls[0]![0]).toBeInstanceOf(MouseEvent)
  await userEvent.click(screen.container.querySelector('input')!)
  expect(onClick).toHaveBeenCalledTimes(2)
  await userEvent.keyboard(' ')
  expect(onClick).toHaveBeenCalledTimes(3)
  await screen.unmount()
})

test('Tabs: a vael-ui Button bound with itemProps is a full tab', async () => {
  const active = shallowRef<'one' | 'two' | 'three'>('one')
  const pressed = vi.fn()
  const screen = await render(() =>
    h(
      Tabs<'one' | 'two' | 'three'>,
      {
        active: active.value,
        'onUpdate:active': (value: 'one' | 'two' | 'three') => (active.value = value),
        items: ['one', 'two', 'three'],
        'aria-label': 'Steps',
      },
      {
        default: ({
          items,
          itemProps,
          indicatorProps,
        }: {
          items: string[]
          itemProps: (item: string) => Record<string, unknown>
          indicatorProps: () => Record<string, unknown>
        }) => [
          h('div', indicatorProps()),
          ...items.map((item) =>
            h(
              Button,
              { key: item, variant: 'ghost', ...itemProps(item), onPointerdown: pressed },
              () => item,
            ),
          ),
        ],
      },
    ),
  )
  const tabs = Array.from(screen.container.querySelectorAll<HTMLElement>('[role="tab"]'))
  expect(tabs).toHaveLength(3)
  expect(tabs.every((tab) => tab.tagName === 'BUTTON' && tab.classList.contains('ui-button'))).toBe(
    true,
  )
  expect(tabs.every((tab) => tab.classList.contains('ui-tabs-item'))).toBe(true)
  expect(tabs.map((tab) => tab.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false'])
  expect(tabs.map((tab) => tab.tabIndex)).toEqual([0, -1, -1])

  const indicator = screen.container.querySelector<HTMLElement>('.ui-tabs-indicator')!
  const placedAt = (tab: HTMLElement) =>
    vi.waitFor(() => {
      const a = indicator.getBoundingClientRect()
      const b = tab.getBoundingClientRect()
      expect(Math.abs(a.left - b.left)).toBeLessThan(1)
      expect(Math.abs(a.width - b.width)).toBeLessThan(1)
    })
  await placedAt(tabs[0]!)

  await userEvent.click(tabs[1]!)
  expect(active.value).toBe('two')
  expect(pressed).toHaveBeenCalled()
  await expect.element(tabs[1]!).toHaveAttribute('aria-selected', 'true')
  expect(tabs.map((tab) => tab.tabIndex)).toEqual([-1, 0, -1])
  await placedAt(tabs[1]!)

  await userEvent.keyboard('{ArrowRight}')
  expect(active.value).toBe('three')
  await vi.waitFor(() => expect(document.activeElement).toBe(tabs[2]))
  await placedAt(tabs[2]!)
  await userEvent.keyboard('{Home}')
  expect(active.value).toBe('one')
  await screen.unmount()
})
