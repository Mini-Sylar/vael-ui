import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import TabsFixture from './fixtures/TabsFixture.vue'
import TabsReorderedFixture from './fixtures/TabsReorderedFixture.vue'
import TabsPanelsFixture from './fixtures/TabsPanelsFixture.vue'
import { h, shallowRef } from 'vue'
import Tabs from '../src/components/Tabs/Tabs.vue'
import Button from '../src/components/Button/Button.vue'

function focusedTab() {
  return document.activeElement?.getAttribute('data-testid')
}

test('click selects; arrows move selection + focus and wrap at both ends', async () => {
  const screen = await render(TabsFixture)
  const active = screen.getByTestId('active')

  await expect.element(screen.getByRole('tablist')).toBeInTheDocument()

  await screen.getByTestId('tab-two').click()
  await expect.element(active).toHaveTextContent('two')
  await expect.element(screen.getByTestId('tab-two')).toHaveAttribute('aria-selected', 'true')
  await expect.element(screen.getByTestId('changes')).toHaveTextContent('1')

  await userEvent.keyboard('{ArrowRight}')
  await expect.element(active).toHaveTextContent('three')
  await vi.waitFor(() => expect(focusedTab()).toBe('tab-three'))

  // Wraps forward past the end
  await userEvent.keyboard('{ArrowRight}')
  await expect.element(active).toHaveTextContent('one')
  await vi.waitFor(() => expect(focusedTab()).toBe('tab-one'))

  // Wraps backward past the start
  await userEvent.keyboard('{ArrowLeft}')
  await expect.element(active).toHaveTextContent('three')
  await vi.waitFor(() => expect(focusedTab()).toBe('tab-three'))

  await userEvent.keyboard('{Home}')
  await expect.element(active).toHaveTextContent('one')
  await userEvent.keyboard('{End}')
  await expect.element(active).toHaveTextContent('three')
  await expect.element(screen.getByTestId('changes')).toHaveTextContent('6')
})

test('vertical orientation navigates with ArrowUp/ArrowDown', async () => {
  const screen = await render(TabsFixture, { props: { orientation: 'vertical' } })
  const active = screen.getByTestId('active')

  await expect.element(screen.getByRole('tablist')).toHaveAttribute('aria-orientation', 'vertical')

  await screen.getByTestId('tab-one').click()
  await userEvent.keyboard('{ArrowDown}')
  await expect.element(active).toHaveTextContent('two')
  // Horizontal keys are inert in vertical mode
  await userEvent.keyboard('{ArrowRight}')
  await expect.element(active).toHaveTextContent('two')
  await userEvent.keyboard('{ArrowUp}')
  await expect.element(active).toHaveTextContent('one')
})

test('data-tab-value lets keyboard focus find the right element when DOM order differs from items order', async () => {
  // Rendered DOM order is [three, one, two] while items is [one, two, three]
  // — without data-tab-value, focus-by-position would land on the wrong tab.
  const screen = await render(TabsReorderedFixture)
  const active = screen.getByTestId('active')

  await screen.getByTestId('tab-one').click()
  await expect.element(active).toHaveTextContent('one')

  await userEvent.keyboard('{ArrowRight}')
  await expect.element(active).toHaveTextContent('two')
  // The bug this guards against: positional focus would grab DOM index 1
  // (which is "one" in this reordered layout), not "two".
  await vi.waitFor(() => expect(focusedTab()).toBe('tab-two'))

  await userEvent.keyboard('{ArrowRight}')
  await expect.element(active).toHaveTextContent('three')
  await vi.waitFor(() => expect(focusedTab()).toBe('tab-three'))
})

test('selecting the already-active tab does not emit change', async () => {
  const screen = await render(TabsFixture)
  await screen.getByTestId('tab-one').click()
  await expect.element(screen.getByTestId('changes')).toHaveTextContent('0')
})

test('idBase wires each tab to its panel via id/aria-controls; unset, tabs get ids but no aria-controls', async () => {
  const wired = await render(TabsPanelsFixture, { props: { idBase: 'acct' } })
  const tabs = wired.container.querySelectorAll<HTMLElement>('[role="tab"]')
  expect(tabs[0]!.id).toBe('acct-tab-one')
  expect(tabs[1]!.getAttribute('aria-controls')).toBe('acct-panel-two')
  const panel = document.getElementById(tabs[0]!.getAttribute('aria-controls')!)!
  expect(panel.getAttribute('role')).toBe('tabpanel')
  expect(document.getElementById(panel.getAttribute('aria-labelledby')!)).toBe(tabs[0])

  const bare = await render(TabsPanelsFixture)
  const bareTabs = bare.container.querySelectorAll<HTMLElement>('[role="tab"]')
  expect(bareTabs[0]!.id).not.toBe('')
  expect(bareTabs[0]!.hasAttribute('aria-controls')).toBe(false)
})

test('exposed panelProps() returns matching tabpanel attributes', async () => {
  const screen = await render(TabsPanelsFixture, { props: { idBase: 'acct' } })
  await vi.waitFor(() =>
    expect(JSON.parse(screen.getByTestId('panel-props').element().textContent!)).toEqual({
      id: 'acct-panel-two',
      role: 'tabpanel',
      'aria-labelledby': 'acct-tab-two',
    }),
  )
})

test('useTabs keeps object items apart, matching each tab by position', async () => {
  const { defineComponent, h, shallowRef, useTemplateRef } = await import('vue')
  const { useTabs } = await import('../src/composables/useTabs')
  const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
  const active = shallowRef(items[1]!)
  const Strip = defineComponent({
    setup() {
      const listEl = useTemplateRef<HTMLElement>('list')
      const { onKeydown, focused } = useTabs(active, { items, listEl })
      return () =>
        h(
          'div',
          { ref: 'list', role: 'tablist', onKeydown },
          items.map((item) =>
            h(
              'button',
              {
                role: 'tab',
                // What binding the item itself produces: the same string for every object.
                'data-tab-value': String(item),
                tabindex: item === focused.value ? 0 : -1,
                onClick: () => (active.value = item),
              },
              item.id,
            ),
          ),
        )
    },
  })
  const screen = await render(Strip)
  screen.container.querySelectorAll<HTMLElement>('[role="tab"]')[1]!.focus()
  await userEvent.keyboard('{ArrowRight}')
  await vi.waitFor(() => expect(active.value.id).toBe('c'))
  // Focus follows the selection to its own tab, not the first tab with the same string.
  await vi.waitFor(() => expect(document.activeElement?.textContent).toBe('c'))
})

test('mounting Tabs gives Vue no invalid watch source', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  try {
    await render(TabsFixture)
    const invalid = warn.mock.calls.filter((args) =>
      String(args[0]).includes('Invalid watch source'),
    )
    expect(invalid).toEqual([])
  } finally {
    warn.mockRestore()
  }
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

test("Tabs: ui.indicator's style reaches the indicator, beside its placement", async () => {
  const screen = await render(() =>
    h(Tabs<'a' | 'b'>, {
      active: 'a',
      items: ['a', 'b'],
      ui: { indicator: { class: 'mine', style: { opacity: '0.5' } } },
    }),
  )
  const indicator = screen.container.querySelector<HTMLElement>('.ui-tabs-indicator')!
  expect(indicator.classList.contains('mine')).toBe(true)
  await vi.waitFor(() => expect(indicator.style.inlineSize).not.toBe(''))
  expect(indicator.style.opacity).toBe('0.5')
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

test('Tabs: built-in tabs take indicator="underline"; the fill stays the default', async () => {
  const active = shallowRef<'a' | 'b'>('a')
  const screen = await render(() => [
    h(Tabs<'a' | 'b'>, {
      active: active.value,
      'onUpdate:active': (value: 'a' | 'b') => (active.value = value),
      items: ['a', 'b'],
      indicator: 'underline',
    }),
    h(Tabs<'a'>, { active: 'a', items: ['a'] }),
  ])
  const [underlined, filled] = Array.from(screen.container.querySelectorAll('[role="tablist"]'))
  expect(underlined!.querySelector('.ui-tabs-indicator--underline')).not.toBeNull()
  expect(underlined!.querySelector('.ui-tabs-indicator--background')).toBeNull()
  expect(filled!.querySelector('.ui-tabs-indicator--background')).not.toBeNull()
  const line = underlined!.querySelector<HTMLElement>('.ui-tabs-indicator')!
  expect(getComputedStyle(line).blockSize).toBe('2px')
  const tabs = underlined!.querySelectorAll<HTMLElement>('[role="tab"]')
  await userEvent.click(tabs[1]!)
  await vi.waitFor(() => {
    const a = line.getBoundingClientRect()
    const b = tabs[1]!.getBoundingClientRect()
    expect(Math.abs(a.left - b.left)).toBeLessThan(1)
    expect(Math.abs(a.bottom - b.bottom)).toBeLessThan(1)
  })
  await screen.unmount()
})
