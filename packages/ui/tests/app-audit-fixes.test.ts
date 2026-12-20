// Fixes from an app's audit: each is plain HTML or Vue that should just work.
import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { afterEach, expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, nextTick, ref } from 'vue'
import Progress from '../src/components/Progress/Progress.vue'
import Select from '../src/components/Select/Select.vue'
import OtpInput from '../src/components/OtpInput/OtpInput.vue'
import Input from '../src/components/Input/Input.vue'
import Field from '../src/components/Field/Field.vue'
import Collapsible from '../src/components/Collapsible/Collapsible.vue'
import Menu from '../src/components/Menu/Menu.vue'
import Sortable from '../src/components/Sortable/Sortable.vue'
import CommandPalette from '../src/components/CommandPalette/CommandPalette.vue'
import ContextMenu from '../src/components/ContextMenu/ContextMenu.vue'
import Chart from '../src/components/Chart/Chart.vue'
import Badge from '../src/components/Badge/Badge.vue'
import MenuList from '../src/components/MenuList/MenuList.vue'

afterEach(() => {
  document.body.innerHTML = ''
})

const color = (value: string) => {
  const probe = document.createElement('span')
  probe.style.color = value
  document.body.append(probe)
  const out = getComputedStyle(probe).color
  probe.remove()
  return out
}

test("a ring's ui.track stroke recolours its track", async () => {
  render(() =>
    h(Progress, {
      value: 40,
      type: 'circle',
      label: 'Done',
      ui: { track: { style: { stroke: 'rgb(255, 0, 0)' } } },
    } as never),
  )
  await vi.waitFor(() => expect(document.querySelector('.ui-progress-ring-track')).toBeTruthy())
  const track = document.querySelector('.ui-progress-ring-track')!
  expect(getComputedStyle(track).stroke).toBe('rgb(255, 0, 0)')
})

test('Select #label replaces only the text: the picked option keeps its tick', async () => {
  render(() =>
    h(
      Select as never,
      {
        items: [
          { value: 'a', label: 'Alex Morgan' },
          { value: 'b', label: 'Sam Taylor' },
        ],
        modelValue: 'a',
        open: true,
        'aria-label': 'Owner',
      },
      { label: ({ item }: { item: { label: string } }) => `@${item.label}` },
    ),
  )
  await vi.waitFor(() => expect(document.querySelectorAll('[role="option"]').length).toBe(2))
  const picked = document.querySelector('[role="option"][aria-selected="true"]')!
  expect(picked.textContent).toContain('@Alex Morgan')
  expect(picked.querySelector('.ui-select-option-check')).toBeTruthy()
})

test('OtpInput takes autofocus on its input', async () => {
  const shown = ref(false)
  render(() =>
    shown.value ? h(OtpInput, { autofocus: true, 'aria-label': 'Code' } as never) : null,
  )
  shown.value = true
  await vi.waitFor(() => expect(document.activeElement).toBe(document.querySelector('input')))
})

test("a read-only field's border doesn't turn primary on focus", async () => {
  render(() => [
    h(Input, { modelValue: 'Locked', readonly: true, 'aria-label': 'A', 'data-testid': 'ro' }),
    h(Input, { modelValue: 'Open', 'aria-label': 'B', 'data-testid': 'rw' }),
  ])
  const field = (id: string) => document.querySelector<HTMLInputElement>(`[data-testid="${id}"]`)!
  const border = (id: string) => getComputedStyle(field(id).closest('.ui-input')!).borderColor
  const rest = border('ro')
  field('rw').focus()
  await vi.waitFor(() => expect(border('rw')).toBe(color('var(--ui-primary)')))
  field('ro').focus()
  await new Promise((resolve) => setTimeout(resolve, 300))
  expect(border('ro')).toBe(rest)
})

test("a Select's filter in a Field doesn't take the Field's id", async () => {
  render(() =>
    h(Field, { label: 'Owner' }, () =>
      h(Select as never, {
        items: [{ value: 'a', label: 'Alex Morgan' }],
        filter: true,
        open: true,
      }),
    ),
  )
  await vi.waitFor(() => expect(document.querySelector('.ui-select-filter input')).toBeTruthy())
  const id = document.querySelector('label')!.htmlFor
  expect(document.querySelectorAll(`[id="${id}"]`).length).toBe(1)
  expect(document.querySelector('.ui-select-filter input')!.id).not.toBe(id)
})

test('Collapsible: closing with focus inside returns it to the trigger', async () => {
  const open = ref(true)
  render(() =>
    h(
      Collapsible,
      { open: open.value, 'onUpdate:open': (v: boolean) => (open.value = v), motion: false },
      {
        trigger: () => h('button', { 'data-testid': 'toggle' }, 'Find'),
        default: () => h('input', { 'data-testid': 'inside', 'aria-label': 'Find' }),
      },
    ),
  )
  const inside = await vi.waitFor(() => {
    const el = document.querySelector<HTMLInputElement>('[data-testid="inside"]')!
    expect(el.closest('[inert]')).toBeNull()
    return el
  })
  inside.focus()
  open.value = false
  await vi.waitFor(() =>
    expect(document.activeElement).toBe(document.querySelector('[data-testid="toggle"]')),
  )
})

test('Collapsible: another button in the trigger row does not toggle it', async () => {
  const open = ref(false)
  render(() =>
    h(
      Collapsible,
      { open: open.value, 'onUpdate:open': (v: boolean) => (open.value = v), motion: false },
      {
        trigger: () => [
          h('button', { 'data-testid': 'toggle' }, 'Projects'),
          h('button', { 'data-testid': 'more', 'aria-label': 'More' }, '⋯'),
        ],
        default: () => 'Rows',
      },
    ),
  )
  await userEvent.click(document.querySelector<HTMLElement>('[data-testid="more"]')!)
  expect(open.value).toBe(false)
  await userEvent.click(document.querySelector<HTMLElement>('[data-testid="toggle"]')!)
  expect(open.value).toBe(true)
})

test('Menu: an autofocus field in the header takes focus; Down moves into the rows', async () => {
  render(() =>
    h(
      Menu as never,
      { open: true, items: [{ label: 'Alex Morgan' }, { label: 'Sam Taylor' }] },
      {
        trigger: () => h('button', 'Assign'),
        header: () => h('input', { autofocus: true, 'aria-label': 'Search', 'data-testid': 'q' }),
      },
    ),
  )
  const q = document.querySelector<HTMLElement>('[data-testid="q"]')
  await vi.waitFor(() =>
    expect(document.activeElement).toBe(document.querySelector('[data-testid="q"]')),
  )
  await userEvent.keyboard('{ArrowDown}')
  await vi.waitFor(() => expect(document.activeElement?.textContent).toContain('Alex Morgan'))
  expect(q).toBeTruthy()
})

test('Sortable: when the focused row leaves the list, focus goes to the row in its place', async () => {
  const people = [
    { id: 1, label: 'Alex Morgan' },
    { id: 2, label: 'Sam Taylor' },
    { id: 3, label: 'Jordan Lee' },
  ]
  const items = ref(people)
  render(() =>
    h(Sortable as never, {
      items: items.value,
      itemKey: 'id',
      'onUpdate:items': (v: typeof people) => (items.value = v),
    }),
  )
  const handles = () => [...document.querySelectorAll<HTMLElement>('.ui-sortable-handle')]
  await vi.waitFor(() => expect(handles().length).toBe(3))
  const removed = handles()[1]!
  removed.focus()
  items.value = [people[0]!, people[2]!]
  await nextTick()
  await vi.waitFor(() => expect(document.activeElement).toBe(handles()[1]))
  expect(removed.isConnected).toBe(false)
})

test('CommandPalette: mod+k ignores extra modifiers; alt+n matches the physical key on a Mac', async () => {
  const opened: string[] = []
  const press = (init: KeyboardEventInit) =>
    window.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, ...init }))
  render(() => [
    h(CommandPalette as never, {
      items: [],
      shortcut: 'mod+k',
      'onUpdate:open': (v: boolean) => v && opened.push('k'),
    }),
    h(CommandPalette as never, {
      items: [],
      shortcut: 'alt+n',
      'onUpdate:open': (v: boolean) => v && opened.push('n'),
    }),
  ])
  press({ key: 'k', code: 'KeyK', metaKey: true, shiftKey: true })
  press({ key: '˜', code: 'KeyN', altKey: true })
  await nextTick()
  expect(opened).toEqual(['n'])
  press({ key: 'k', code: 'KeyK', metaKey: true })
  await nextTick()
  expect(opened).toEqual(['n', 'k'])
})

test('ContextMenu openAt returns focus to the element it was opened for', async () => {
  const menu = ref<{
    openAt: (x: number, y: number, target?: Element) => void
    close: () => void
  }>()
  render(() => [
    h('div', { tabindex: 0, 'data-testid': 'row' }, h('span', { 'data-testid': 'cell' }, 'Row')),
    h(ContextMenu as never, { ref: menu, items: [{ label: 'Rename' }] }),
  ])
  const cell = document.querySelector<HTMLElement>('[data-testid="cell"]')!
  await vi.waitFor(() => expect(menu.value).toBeTruthy())
  menu.value!.openAt(10, 10, cell)
  await vi.waitFor(() => expect(document.querySelector('[role="menu"]')).toBeTruthy())
  await userEvent.keyboard('{Escape}')
  await vi.waitFor(() =>
    expect(document.activeElement).toBe(document.querySelector('[data-testid="row"]')),
  )
})

test("a line series' own dash shows in the legend", async () => {
  render(() =>
    h(Chart, {
      motion: false,
      'aria-label': 'Burndown',
      chart: {
        type: 'line',
        data: [
          { day: 'Mon', left: 8, ideal: 8 },
          { day: 'Tue', left: 6, ideal: 4 },
        ],
        x: 'day',
        y: ['left', { key: 'ideal', ui: { line: { style: { strokeDasharray: '4 4' } } } }],
      } as never,
    }),
  )
  await vi.waitFor(() =>
    expect(document.querySelector('.ui-chart-tooltip-swatch--line line')).toBeTruthy(),
  )
  const line = document.querySelector('.ui-chart-tooltip-swatch--line line')!
  expect(getComputedStyle(line).strokeDasharray).toBe('4px, 4px')
  expect(
    document.querySelectorAll('.ui-chart-legend-item span.ui-chart-tooltip-swatch').length,
  ).toBe(1)
})

test("Badge's slot gets the capped count", async () => {
  render(() =>
    h(
      Badge,
      { count: 120, max: 99 },
      { default: ({ display }: { display: string }) => `(${display})` },
    ),
  )
  await vi.waitFor(() => expect(document.querySelector('.ui-badge')?.textContent).toBe('(99+)'))
})

test('a MenuList laid out in a row puts its current-page fill on the current item', async () => {
  const style = document.createElement('style')
  style.textContent =
    '.row-nav { flex-direction: row; padding: 4px } .row-nav .ui-menu-list-item { inline-size: auto }'
  document.head.append(style)
  const active = ref('home')
  render({
    setup: () => () =>
      h(MenuList as never, {
        class: 'row-nav',
        motion: false,
        active: active.value,
        items: [
          { label: 'Home', value: 'home' },
          { label: 'Notifications and alerts', value: 'alerts' },
          { label: 'Billing', value: 'billing' },
        ],
      }),
  })
  const indicator = () => document.querySelector<HTMLElement>('.ui-menu-list-indicator')!
  const current = () => document.querySelector<HTMLElement>('[aria-current="page"]')!
  const matches = () => {
    const a = indicator().getBoundingClientRect()
    const b = current().getBoundingClientRect()
    for (const key of ['left', 'top', 'width', 'height'] as const)
      expect(Math.abs(a[key] - b[key])).toBeLessThan(1)
  }
  await vi.waitFor(matches)
  active.value = 'alerts'
  await vi.waitFor(matches)
  style.remove()
})
