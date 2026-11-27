// The 0.5.9 API gaps: a part for each element you need to style, and the switches that go with them.
import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h } from 'vue'
import Button from '../src/components/Button/Button.vue'
import ConfigProvider from '../src/components/ConfigProvider/ConfigProvider.vue'
import Popover from '../src/components/Popover/Popover.vue'
import Select from '../src/components/Select/Select.vue'
import TreeSelect from '../src/components/TreeSelect/TreeSelect.vue'
import CascadeSelect from '../src/components/CascadeSelect/CascadeSelect.vue'
import Sortable from '../src/components/Sortable/Sortable.vue'
import Dialog from '../src/components/Dialog/Dialog.vue'

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

test('Button: ui.inner reaches the row that holds the label and icons', async () => {
  const screen = await render(Button, {
    props: { block: true, ui: { inner: { class: 'row-start', style: { flex: '1' } } } },
    slots: { default: () => 'Settings' },
  })
  const inner = screen.container.querySelector<HTMLElement>('.ui-button-inner')!
  expect(inner).toHaveClass('row-start')
  expect(inner.style.flex).toContain('1')
})

test('Button: motion false keeps it still while pressed, on the button or from a ConfigProvider', async () => {
  const screen = await render(() => [
    h(Button, { 'data-testid': 'moves' }, () => 'Moves'),
    h(Button, { 'data-testid': 'still', motion: false }, () => 'Still'),
    h(ConfigProvider, { motion: false }, () => h(Button, { 'data-testid': 'app' }, () => 'App')),
  ])
  const scaleWhilePressed = async (id: string) => {
    const button = screen.getByTestId(id).element() as HTMLElement
    button.focus()
    await userEvent.keyboard('{ >}')
    await sleep(300)
    const scale = getComputedStyle(button.querySelector('.ui-button-inner')!).scale
    await userEvent.keyboard('{/ }')
    return scale
  }
  expect(await scaleWhilePressed('moves')).toBe('0.96')
  expect(screen.getByTestId('still').element()).toHaveAttribute('data-motion', 'off')
  expect(await scaleWhilePressed('still')).toBe('none')
  expect(await scaleWhilePressed('app')).toBe('none')
})

test('Button: as="a" is not underlined; the link variant still underlines on hover', async () => {
  const screen = await render(() => [
    h(Button, { as: 'a', href: '#a', 'data-testid': 'a' }, () => 'Home'),
    h(Button, { as: 'a', href: '#b', variant: 'link', 'data-testid': 'link' }, () => 'Docs'),
  ])
  const line = (id: string) => getComputedStyle(screen.getByTestId(id).element()).textDecorationLine
  expect(line('a')).toBe('none')
  expect(line('link')).toBe('none')
  await screen.getByTestId('link').hover()
  await vi.waitFor(() => expect(line('link')).toBe('underline'))
})

test('Popover: ui.body reaches the element around your content', async () => {
  render(() =>
    h(
      Popover as never,
      { open: true, motion: false, ui: { body: { class: 'tight', style: { padding: '4px' } } } },
      { default: () => 'Body' },
    ),
  )
  await vi.waitFor(() => expect(document.querySelector('.ui-popover-body')).not.toBeNull())
  const body = document.querySelector<HTMLElement>('.ui-popover-body')!
  expect(body).toHaveClass('tight')
  expect(getComputedStyle(body).padding).toBe('4px')
})

const items = [
  { label: 'Ghana', value: 'gh', children: [{ label: 'Accra', value: 'acc' }] },
  { label: 'Kenya', value: 'ke' },
]
for (const [name, Component, trigger] of [
  ['Select', Select, '.ui-select-trigger'],
  ['TreeSelect', TreeSelect, '.ui-tree-select-trigger'],
  ['CascadeSelect', CascadeSelect, '.ui-cascade-select-trigger'],
] as const) {
  test(`${name}: the trigger carries data-disabled, and variant="ghost" drops its border and background`, async () => {
    const screen = await render(() => [
      h(Component as never, { items, disabled: true, 'aria-label': 'Off', 'data-testid': 'off' }),
      h(Component as never, { items, variant: 'ghost', 'aria-label': 'Ghost' }),
      h(Component as never, { items, 'aria-label': 'Plain' }),
    ])
    await vi.waitFor(() => expect(screen.container.querySelectorAll(trigger)).toHaveLength(3))
    const [off, ghost, plain] = screen.container.querySelectorAll<HTMLElement>(trigger)
    expect(off).toHaveAttribute('data-disabled')
    expect(ghost).not.toHaveAttribute('data-disabled')
    const look = (el: HTMLElement) => {
      const style = getComputedStyle(el)
      return [style.borderTopColor, style.backgroundColor, style.boxShadow]
    }
    expect(look(ghost!)).toEqual(['rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0)', 'none'])
    expect(look(plain!)[0]).not.toBe('rgba(0, 0, 0, 0)')
    expect(look(plain!)[1]).not.toBe('rgba(0, 0, 0, 0)')
    // The chevron stays.
    expect(ghost!.querySelector('svg')).not.toBeNull()
  })
}

test('Sortable: ui.content reaches the element around each row', async () => {
  const screen = await render(() =>
    h(Sortable as never, {
      items: [
        { value: 'a', label: 'A' },
        { value: 'b', label: 'B' },
      ],
      ui: { content: 'row-content' },
    }),
  )
  const contents = screen.container.querySelectorAll('.ui-sortable-content')
  expect(contents).toHaveLength(2)
  contents.forEach((el) => expect(el).toHaveClass('row-content'))
})

// The peak of a close's `linear()` curve: past 1 when the spring overshoots.
async function closePeak(provider: Record<string, unknown> | undefined, motion?: unknown) {
  const drawer = () =>
    h(Dialog as never, { open: true, position: 'right', 'aria-label': 'Drawer', motion }, () => 'x')
  const screen = await render(
    { setup: () => () => (provider ? h(ConfigProvider, provider, drawer) : drawer()) },
    { global: { stubs: { transition: false } } },
  )
  await vi.waitFor(() => expect(document.querySelector('.ui-dialog--right')).not.toBeNull())
  await sleep(700)
  const panel = document.querySelector<HTMLElement>('.ui-dialog--right .ui-dialog-panel')!
  await userEvent.keyboard('{Escape}')
  let curve = ''
  await vi.waitFor(() => {
    curve = /translate \d+ms linear\(([^)]*)\)/.exec(panel.style.transition)?.[1] ?? ''
    expect(curve).not.toBe('')
  })
  await screen.unmount()
  return Math.max(...curve.split(',').map((stop) => Number.parseFloat(stop.trim())))
}

test('Drawer: the close follows motion.spring, yours or the ConfigProvider’s, else the fling', async () => {
  const bouncy = { damping: 0.3, response: 0.4 }
  expect(await closePeak(undefined)).toBeLessThanOrEqual(1)
  expect(await closePeak(undefined, { spring: bouncy })).toBeGreaterThan(1)
  expect(await closePeak({ motion: { spring: bouncy } })).toBeGreaterThan(1)
})
