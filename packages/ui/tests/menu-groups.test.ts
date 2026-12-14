// A group's label heads its rows: a real role="group" named by it, skipped by the keys.
import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { beforeEach, expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, shallowRef } from 'vue'
import Menu from '../src/components/Menu/Menu.vue'
import MenuList from '../src/components/MenuList/MenuList.vue'
import type { MenuEntry } from '../src/components/Menu/Menu.vue'

beforeEach(() => {
  for (const el of document.querySelectorAll('.ui-menu-positioner')) el.remove()
})

const Flask = () => h('svg', { class: 'flask', viewBox: '0 0 16 16' })
const items: MenuEntry[] = [
  { label: 'Components', value: 'components' },
  { label: 'Motion', value: 'motion' },
  {
    type: 'group',
    label: 'Experimental',
    icon: Flask,
    items: [{ label: 'Agent', value: 'agent' }],
  },
  { type: 'separator' },
  { label: 'Settings', value: 'settings' },
]
const trigger = () => h('button', { type: 'button', class: 'open' }, 'Open')
const focused = () => document.activeElement?.textContent?.trim()

async function open(props: Record<string, unknown> = {}, slots: Record<string, unknown> = {}) {
  const picked = shallowRef<unknown>()
  await render(() =>
    h(
      Menu as never,
      { items, motion: false, onSelect: (item: unknown) => (picked.value = item), ...props },
      { trigger, ...slots },
    ),
  )
  ;(document.querySelector('.open') as HTMLElement).click()
  await vi.waitFor(() => expect(focused()).toBe('Components'))
  return picked
}

test('a group is a role="group" named by its label, with its icon, around its rows', async () => {
  await open()
  const group = document.querySelector<HTMLElement>('[role="menu"] [role="group"]')!
  const label = document.getElementById(group.getAttribute('aria-labelledby')!)!
  expect(label.textContent?.trim()).toBe('Experimental')
  expect(label.classList).toContain('ui-menu-group-label')
  expect(label.querySelector('.flask')).not.toBeNull()
  expect(
    [...group.querySelectorAll('[role="menuitem"]')].map((el) => el.textContent?.trim()),
  ).toEqual(['Agent'])
  // Rows outside a group sit straight in the list, as in a menu with no groups.
  const settings = [...document.querySelectorAll('[role="menuitem"]')].at(-1)!
  expect(settings.parentElement?.getAttribute('role')).toBe('menu')
})

test('the arrow keys and type-ahead pass over the label, and a grouped row selects', async () => {
  const picked = await open()
  await userEvent.keyboard('{ArrowDown}{ArrowDown}')
  expect(focused()).toBe('Agent')
  await userEvent.keyboard('{ArrowDown}')
  expect(focused()).toBe('Settings')
  await userEvent.keyboard('{Home}e')
  expect(focused()).not.toBe('Experimental')
  ;(document.querySelector('.ui-menu-group .ui-menu-item') as HTMLElement).click()
  await vi.waitFor(() => expect((picked.value as { value: string }).value).toBe('agent'))
})

test('#group-label replaces the label content and ui.groupLabel styles it', async () => {
  await open(
    { ui: { groupLabel: { class: 'mine', style: { color: 'rgb(1, 2, 3)' } } } },
    { 'group-label': ({ group }: { group: { label: string } }) => `${group.label} (beta)` },
  )
  const label = document.querySelector<HTMLElement>('.ui-menu-group-label')!
  expect(label.textContent?.trim()).toBe('Experimental (beta)')
  expect(label.classList).toContain('mine')
  expect(label.style.color).toBe('rgb(1, 2, 3)')
})

test('a menu with no groups renders its rows straight in the list, as before', async () => {
  await render(() =>
    h(Menu as never, { items: [{ label: 'One' }, { label: 'Two' }], motion: false }, { trigger }),
  )
  ;(document.querySelector('.open') as HTMLElement).click()
  await vi.waitFor(() => expect(focused()).toBe('One'))
  expect(document.querySelector('.ui-menu-group')).toBeNull()
  for (const row of document.querySelectorAll('[role="menuitem"]'))
    expect(row.parentElement?.getAttribute('role')).toBe('menu')
})

test('a long grouped menu renders whole instead of windowing', async () => {
  const many = Array.from({ length: 150 }, (_, i) => ({ label: `Row ${i}` }))
  await render(() =>
    h(
      Menu as never,
      { items: [{ type: 'group', label: 'All', items: many }], motion: false },
      { trigger },
    ),
  )
  ;(document.querySelector('.open') as HTMLElement).click()
  await vi.waitFor(() => expect(focused()).toBe('Row 0'))
  expect(document.querySelectorAll('[role="menuitem"]').length).toBe(150)
})

test('MenuList shows a Menu group as its label, so one array serves both', async () => {
  const screen = await render(() => h(MenuList as never, { items }))
  await expect.element(screen.getByText('Experimental')).toBeInTheDocument()
  await expect.element(screen.getByRole('button', { name: 'Agent' })).toBeInTheDocument()
})

test('a group with no rows draws nothing, its label included', async () => {
  await render(() =>
    h(
      Menu as never,
      { items: [{ label: 'One' }, { type: 'group', label: 'Empty', items: [] }], motion: false },
      { trigger },
    ),
  )
  ;(document.querySelector('.open') as HTMLElement).click()
  await vi.waitFor(() => expect(focused()).toBe('One'))
  expect(document.querySelector('.ui-menu-group')).toBeNull()
})
