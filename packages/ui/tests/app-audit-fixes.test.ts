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
import ColorPicker from '../src/components/ColorPicker/ColorPicker.vue'
import Tree from '../src/components/Tree/Tree.vue'
import Checkbox from '../src/components/Checkbox/Checkbox.vue'
import Tag from '../src/components/Tag/Tag.vue'
import ConfigProvider from '../src/components/ConfigProvider/ConfigProvider.vue'
import Switch from '../src/components/Switch/Switch.vue'
import Button from '../src/components/Button/Button.vue'
import RadioGroup from '../src/components/RadioGroup/RadioGroup.vue'
import Radio from '../src/components/Radio/Radio.vue'
import Popover from '../src/components/Popover/Popover.vue'
import type { MenuSelectDetails } from '../src/components/Menu/Menu.vue'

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

test('Collapsible: a text trigger names the panel, an icon trigger does not', async () => {
  render(() =>
    h('div', [
      h(
        Collapsible,
        { motion: false },
        {
          trigger: () => h('button', 'Details'),
          default: () => 'A',
        },
      ),
      h(
        Collapsible,
        { motion: false },
        {
          trigger: () => h('button', { 'aria-label': 'Expand' }, [h('svg')]),
          default: () => 'B',
        },
      ),
    ]),
  )
  const [named, icon] = await vi.waitFor(() => {
    const regions = document.querySelectorAll('[role="region"]')
    expect(regions).toHaveLength(2)
    return regions
  })
  expect(named!.getAttribute('aria-labelledby')).toBeTruthy()
  expect(icon!.hasAttribute('aria-labelledby')).toBe(false)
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

test('Sortable: focus in a row that leaves goes to the same control in the row in its place', async () => {
  const people = [
    { id: 1, label: 'Alex Morgan' },
    { id: 2, label: 'Sam Taylor' },
    { id: 3, label: 'Jordan Lee' },
  ]
  const items = ref(people)
  render(() =>
    h(
      Sortable as never,
      {
        items: items.value,
        itemKey: 'id',
        'onUpdate:items': (v: typeof people) => (items.value = v),
      },
      {
        item: ({ item }: { item: (typeof people)[number] }) => [
          h('input', { type: 'checkbox', 'aria-label': 'Done' }),
          h('button', { class: 'open' }, item.label),
        ],
      },
    ),
  )
  const opens = () => [...document.querySelectorAll<HTMLElement>('.open')]
  await vi.waitFor(() => expect(opens().length).toBe(3))
  opens()[1]!.focus()
  items.value = [people[0]!, people[2]!]
  await nextTick()
  // The second control (the open button), not the row's first (the check).
  await vi.waitFor(() => expect(document.activeElement).toBe(opens()[1]))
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

test('a named ColorPicker preset reads by its name and picks its colour', async () => {
  const model = ref('#000000')
  const screen = await render({
    setup: () => () =>
      h(ColorPicker as never, {
        modelValue: model.value,
        'onUpdate:modelValue': (v: string) => (model.value = v),
        presetsPlacement: 'inline',
        presets: ['#ef4444', { value: '#0ea5e9', label: 'Ocean' }],
      }),
  })
  await screen.getByRole('button', { name: 'Ocean' }).click()
  expect(model.value).toBe('#0ea5e9')
  await expect.element(screen.getByRole('button', { name: '#ef4444' })).toBeInTheDocument()
})

test('a multiple Tree selects a range with Shift, toggles with Shift+Arrow and takes Ctrl+A', async () => {
  const model = ref<(string | number)[]>([])
  const screen = await render({
    setup: () => () =>
      h(Tree as never, {
        modelValue: model.value,
        'onUpdate:modelValue': (v: (string | number)[]) => (model.value = v),
        selectionMode: 'multiple',
        items: ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo'].map((label) => ({
          label,
          value: label,
        })),
      }),
  })
  await screen.getByRole('treeitem', { name: 'Alpha' }).click()
  await screen.getByRole('treeitem', { name: 'Charlie' }).click({ modifiers: ['Shift'] })
  expect([...model.value].sort()).toEqual(['Alpha', 'Bravo', 'Charlie'])
  await userEvent.keyboard('{Shift>}{ArrowDown}{/Shift}')
  expect([...model.value].sort()).toEqual(['Alpha', 'Bravo', 'Charlie', 'Delta'])
  await userEvent.keyboard('{Control>}a{/Control}')
  expect(model.value).toHaveLength(5)
})

test('read-only Checkbox, Switch and Select stay focusable, announce it and never change', async () => {
  const checked = ref(true)
  const on = ref(false)
  const role = ref('a')
  const clicks = vi.fn()
  const rowClicks = vi.fn()
  const screen = await render({
    setup: () => () =>
      h('div', { onClick: rowClicks }, [
        h(Checkbox as never, {
          readonly: true,
          label: 'Done',
          onClick: clicks,
          modelValue: checked.value,
          'onUpdate:modelValue': (v: boolean) => (checked.value = v),
        }),
        h(Switch as never, {
          readonly: true,
          label: 'Alerts',
          onClick: clicks,
          modelValue: on.value,
          'onUpdate:modelValue': (v: boolean) => (on.value = v),
        }),
        h(Select as never, {
          readonly: true,
          'aria-label': 'Role',
          items: [
            { label: 'Admin', value: 'a' },
            { label: 'Viewer', value: 'v' },
          ],
          modelValue: role.value,
          'onUpdate:modelValue': (v: string) => (role.value = v),
        }),
      ]),
  })
  const box = screen.getByRole('checkbox', { name: 'Done' })
  await box.click()
  await expect.element(box).toBeChecked()
  await expect.element(box).toHaveAttribute('aria-readonly', 'true')
  await userEvent.keyboard(' ')
  expect(checked.value).toBe(true)
  await screen.getByRole('switch', { name: 'Alerts' }).click()
  expect(on.value).toBe(false)
  // No click passed on or up to the row, as with `disabled`.
  expect(clicks).not.toHaveBeenCalled()
  expect(rowClicks).not.toHaveBeenCalled()
  const combo = screen.getByRole('combobox', { name: 'Role' })
  await combo.click()
  await userEvent.keyboard('{ArrowDown}')
  await expect.element(combo).toHaveAttribute('aria-expanded', 'false')
  await expect.element(combo).toHaveAttribute('aria-readonly', 'true')
  expect(document.activeElement).toBe(combo.element())
  expect(document.querySelector('.ui-select-chevron')).toBeNull()
})

test('a menu row gets the element its menu opened from', async () => {
  const seen: (HTMLElement | null)[] = []
  const screen = await render({
    setup: () => () =>
      h('div', [
        h(
          Menu as never,
          {
            items: [
              {
                label: 'Delete',
                value: 'delete',
                onSelect: (d: MenuSelectDetails) => seen.push(d.trigger),
              },
            ],
            onSelect: (_item: unknown, d: MenuSelectDetails) => seen.push(d.trigger),
          },
          { trigger: () => h('button', { id: 'more' }, 'More') },
        ),
        h(
          ContextMenu as never,
          {
            items: [{ label: 'Rename', value: 'rename' }],
            onSelect: (_item: unknown, d: MenuSelectDetails) => seen.push(d.trigger),
          },
          { default: () => h('div', { id: 'row', tabindex: 0 }, 'Row') },
        ),
      ]),
  })
  await screen.getByRole('button', { name: 'More' }).click()
  await screen.getByRole('menuitem', { name: 'Delete' }).click()
  const more = document.getElementById('more')
  expect(seen).toEqual([more, more])
  const row = document.getElementById('row')!
  const box = row.getBoundingClientRect()
  row.dispatchEvent(
    new MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
      clientX: box.x + 4,
      clientY: box.y + 4,
    }),
  )
  await screen.getByRole('menuitem', { name: 'Rename' }).click()
  expect(seen[2]).toBe(row)
})

test('every Tag variant keeps its look, and --ui-tag-color tints any Tag', async () => {
  const old: Record<string, [string, string, string]> = {
    primary: [
      'color-mix(in oklch, var(--ui-primary) 14%, var(--ui-surface))',
      'color-mix(in oklch, var(--ui-primary) 32%, var(--ui-surface))',
      'var(--ui-primary)',
    ],
    muted: ['var(--ui-muted)', 'var(--ui-border)', 'var(--ui-text-muted)'],
    success: [
      'color-mix(in oklch, var(--ui-success) 14%, var(--ui-surface))',
      'color-mix(in oklch, var(--ui-success) 32%, var(--ui-surface))',
      'var(--ui-success)',
    ],
    warning: [
      'color-mix(in oklch, var(--ui-warning) 16%, var(--ui-surface))',
      'color-mix(in oklch, var(--ui-warning) 36%, var(--ui-surface))',
      'var(--ui-warning)',
    ],
    danger: [
      'color-mix(in oklch, var(--ui-danger) 14%, var(--ui-surface))',
      'color-mix(in oklch, var(--ui-danger) 32%, var(--ui-surface))',
      'var(--ui-danger)',
    ],
    info: [
      'color-mix(in oklch, var(--ui-info) 14%, var(--ui-surface))',
      'color-mix(in oklch, var(--ui-info) 32%, var(--ui-surface))',
      'var(--ui-info-text, var(--ui-info))',
    ],
  }
  await render({
    setup: () => () =>
      h('div', { class: 'ui-config-root' }, [
        ...Object.keys(old).map((variant) =>
          h(Tag as never, { variant, label: variant, 'data-v': variant }),
        ),
        h(Tag as never, {
          label: 'custom',
          'data-v': 'custom',
          style: '--ui-tag-color: rgb(139, 92, 246)',
        }),
      ]),
  })
  const probe = (bg: string, border: string, text: string) => {
    const el = document.createElement('span')
    el.style.cssText = `background:${bg};border:1px solid ${border};color:${text}`
    document.querySelector('[data-v="muted"]')!.parentElement!.append(el)
    const cs = getComputedStyle(el)
    const out = [cs.backgroundColor, cs.borderTopColor, cs.color]
    el.remove()
    return out
  }
  const look = (v: string) => {
    const cs = getComputedStyle(document.querySelector(`[data-v="${v}"]`)!)
    return [cs.backgroundColor, cs.borderTopColor, cs.color]
  }
  for (const [variant, [bg, border, text]] of Object.entries(old))
    expect(look(variant), variant).toEqual(probe(bg, border, text))
  const violet = 'rgb(139, 92, 246)'
  expect(look('custom')).toEqual(
    probe(
      `color-mix(in oklch, ${violet} 14%, var(--ui-surface))`,
      `color-mix(in oklch, ${violet} 32%, var(--ui-surface))`,
      violet,
    ),
  )
})

test('a global ConfigProvider writes its theme on :root, light and dark', async () => {
  await render({
    setup: () => () =>
      h(
        ConfigProvider as never,
        {
          global: true,
          theme: { primary: '#ff0000', background: '#fafafa', dark: { background: '#101010' } },
        },
        { default: () => h('p', 'App') },
      ),
  })
  const html = document.documentElement
  const token = (name: string) => getComputedStyle(html).getPropertyValue(name).trim()
  await vi.waitFor(() => expect(token('--ui-background')).toBe('#fafafa'))
  expect(color(token('--ui-primary'))).toBe(color('#ff0000'))
  html.dataset.theme = 'dark'
  await vi.waitFor(() => expect(token('--ui-background')).toBe('#101010'))
  delete html.dataset.theme
})

test('a Sortable with your motion lets rows added or removed outside a drag come and go', async () => {
  const rows = ref([
    { id: 1, label: 'One' },
    { id: 2, label: 'Two' },
    { id: 3, label: 'Three' },
  ])
  const plain = ref([...rows.value])
  await render(
    {
      setup: () => () =>
        h('div', [
          h(Sortable as never, {
            class: 'moving',
            items: rows.value,
            itemKey: 'id',
            motion: { exit: { item: { opacity: 0 } }, duration: 200 },
          }),
          h(Sortable as never, { class: 'still', items: plain.value, itemKey: 'id' }),
        ]),
    },
    // The real TransitionGroup, not the test harness's stub.
    { global: { stubs: { 'transition-group': false } } },
  )
  const count = (list: string) => document.querySelectorAll(`.${list} [data-sortable-item]`).length
  await vi.waitFor(() => expect(count('moving')).toBe(3))
  rows.value = rows.value.filter((row) => row.id !== 2)
  plain.value = plain.value.filter((row) => row.id !== 2)
  await nextTick()
  // Still there while it leaves; the plain list drops it at once.
  expect(count('moving')).toBe(3)
  expect(count('still')).toBe(2)
  await vi.waitFor(() => expect(count('moving')).toBe(2), { timeout: 2000 })
  rows.value = [...rows.value, { id: 4, label: 'Four' }]
  await nextTick()
  const added = document.querySelector<HTMLElement>('.moving [data-value="4"]')!
  await vi.waitFor(() => expect(added.getAnimations().length).toBeGreaterThan(0))
})

test('a ghost Button keeps its open fill for a popup, not for a section toggle', async () => {
  await render({
    setup: () => () =>
      h('div', [
        h(
          Popover as never,
          { openOnTriggerClick: true },
          {
            trigger: () => h(Button, { variant: 'ghost', 'data-testid': 'pop' }, () => 'More'),
            default: () => h('p', 'Alex Morgan'),
          },
        ),
        h(
          Button,
          { variant: 'ghost', 'aria-expanded': 'true', 'data-testid': 'sec' },
          () => 'Notes',
        ),
      ]),
  })
  const pop = document.querySelector<HTMLElement>('[data-testid="pop"]')!
  const sec = document.querySelector<HTMLElement>('[data-testid="sec"]')!
  await userEvent.click(pop)
  await vi.waitFor(() => expect(pop.getAttribute('aria-expanded')).toBe('true'))
  expect(pop.getAttribute('aria-haspopup')).toBe('dialog')
  const fill = (el: HTMLElement) => getComputedStyle(el).getPropertyValue('--ui-button-bg').trim()
  expect(fill(pop)).not.toBe(fill(sec))
})

test("a Switch inside a RadioGroup in a Field doesn't take the Field's label", async () => {
  render(() =>
    h(Field, { label: 'Sort' }, () =>
      h(RadioGroup as never, { modelValue: 'a' }, () => [
        h(Radio as never, { value: 'a', label: 'Due date' }),
        h(Switch as never, { label: 'Newest first' }),
      ]),
    ),
  )
  await vi.waitFor(() => expect(document.querySelector('[role="switch"]')).toBeTruthy())
  const id = document.querySelector('label')!.htmlFor
  expect(document.querySelectorAll(`[id="${id}"]`).length).toBe(1)
  expect(document.querySelector('[role="switch"]')!.id).not.toBe(id)
  expect(document.querySelector('[role="switch"]')!.getAttribute('aria-labelledby')).toBeNull()
})

test('a virtual Sortable animates rows you add, not rows scrolled into view or a first fill', async () => {
  const rows = ref<{ id: number; label: string }[]>([])
  await render(
    {
      setup: () => () =>
        h('div', { class: 'box', style: 'height: 300px; overflow: auto' }, [
          h(Sortable as never, {
            items: rows.value,
            itemKey: 'id',
            virtualize: true,
            motion: { initial: { item: { opacity: 0 } }, duration: 200 },
          }),
        ]),
    },
    { global: { stubs: { 'transition-group': false } } },
  )
  const animating = () =>
    [...document.querySelectorAll<HTMLElement>('[data-sortable-item]')].filter(
      (row) => row.getAnimations().length > 0,
    ).length
  // Data that loads after the mount's appearance window (600 ms): a load, not an add.
  await new Promise((r) => setTimeout(r, 700))
  rows.value = Array.from({ length: 300 }, (_, i) => ({ id: i + 1, label: `Row ${i + 1}` }))
  await vi.waitFor(() =>
    expect(document.querySelectorAll('[data-sortable-item]').length).toBeGreaterThan(3),
  )
  await new Promise((r) => setTimeout(r, 50))
  expect(animating()).toBe(0)
  const box = document.querySelector<HTMLElement>('.box')!
  box.scrollTop = 4000
  await new Promise((r) => setTimeout(r, 100))
  expect(animating()).toBe(0)
  box.scrollTop = 0
  await new Promise((r) => setTimeout(r, 100))
  rows.value = [{ id: 999, label: 'New' }, ...rows.value]
  await nextTick()
  const added = document.querySelector<HTMLElement>('[data-value="999"]')!
  await vi.waitFor(() => expect(added.getAnimations().length).toBeGreaterThan(0))
})

test('a Tag alone in a Button label sits in the middle, not on the text baseline', async () => {
  render(() =>
    h(Button, { variant: 'ghost' }, () =>
      h(Tag, { pill: true, style: 'font-size: 12px; line-height: 1.25rem' }, () => 'Done'),
    ),
  )
  await expect.poll(() => document.querySelector('.ui-button .ui-tag')).toBeTruthy()
  const button = document.querySelector('.ui-button')!.getBoundingClientRect()
  const tag = document.querySelector('.ui-button .ui-tag')!.getBoundingClientRect()
  expect(Math.abs(tag.top - button.top - (button.bottom - tag.bottom))).toBeLessThan(0.6)
})
