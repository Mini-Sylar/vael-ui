import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import MenuListFixture from './fixtures/MenuListFixture.vue'
import MenuListItemSlotFixture from './fixtures/MenuListItemSlotFixture.vue'
import MenuListInCollapsibleFixture from './fixtures/MenuListInCollapsibleFixture.vue'
import { h } from 'vue'
import MenuList from '../src/components/MenuList/MenuList.vue'

function focusedText() {
  return document.activeElement?.textContent?.trim()
}

test('renders rows from items, including a flattened group and a separator', async () => {
  const screen = await render(MenuListFixture)

  await expect.element(screen.getByRole('button', { name: 'Dashboard' })).toBeInTheDocument()
  await expect.element(screen.getByRole('button', { name: 'Reports' })).toBeInTheDocument()
  await expect.element(screen.getByRole('button', { name: 'Members' })).toBeInTheDocument()
  await expect.element(screen.getByRole('button', { name: 'Billing' })).toBeInTheDocument()
  // The group label itself ("Team") is not a button.
  await expect.element(screen.getByRole('button', { name: 'Team' })).not.toBeInTheDocument()
  await expect.element(screen.getByText('Team')).toBeInTheDocument()
})

test('renders in-flow from mount without stealing focus', async () => {
  await render(MenuListFixture)
  // Nothing auto-focused just because the list is on-screen.
  expect(document.activeElement).not.toBe(document.querySelector('[data-menu-item]'))
})

test('click fires @select with the item', async () => {
  const screen = await render(MenuListFixture)

  await screen.getByRole('button', { name: 'Billing' }).click()
  await expect.element(screen.getByTestId('selected')).toHaveTextContent('billing')
})

test('Enter/Space activate the focused row and fire @select', async () => {
  const screen = await render(MenuListFixture)

  screen.getByRole('button', { name: 'Reports' }).element().focus()
  await vi.waitFor(() => expect(focusedText()).toBe('Reports'))

  await userEvent.keyboard('{Enter}')
  await expect.element(screen.getByTestId('selected')).toHaveTextContent('reports')
})

test('ArrowDown/ArrowUp move roving focus and wrap at both ends, skipping disabled rows and non-interactive group labels', async () => {
  const screen = await render(MenuListFixture)

  screen.getByRole('button', { name: 'Dashboard' }).element().focus()
  await vi.waitFor(() => expect(focusedText()).toBe('Dashboard'))

  await userEvent.keyboard('{ArrowDown}')
  await vi.waitFor(() => expect(focusedText()).toBe('Reports'))

  // Settings is disabled, and "Team" is a group label (no data-menu-item)
  // — both are skipped straight through to Members.
  await userEvent.keyboard('{ArrowDown}')
  await vi.waitFor(() => expect(focusedText()).toBe('Members'))

  await userEvent.keyboard('{ArrowDown}')
  await vi.waitFor(() => expect(focusedText()).toBe('Roles'))

  await userEvent.keyboard('{ArrowDown}')
  await vi.waitFor(() => expect(focusedText()).toBe('Billing'))

  // Wraps forward past the end back to Dashboard.
  await userEvent.keyboard('{ArrowDown}')
  await vi.waitFor(() => expect(focusedText()).toBe('Dashboard'))

  // Wraps backward past the start to the last enabled item.
  await userEvent.keyboard('{ArrowUp}')
  await vi.waitFor(() => expect(focusedText()).toBe('Billing'))
})

test('active renders aria-current="page" on the matching row only', async () => {
  const screen = await render(MenuListFixture)

  await expect
    .element(screen.getByRole('button', { name: 'Reports' }))
    .toHaveAttribute('aria-current', 'page')
  await expect
    .element(screen.getByRole('button', { name: 'Dashboard' }))
    .not.toHaveAttribute('aria-current')
})

test('#item slot override replaces row content but keeps click behavior', async () => {
  const screen = await render(MenuListItemSlotFixture)

  await expect.element(screen.getByTestId('custom-row').first()).toBeInTheDocument()
  await screen.getByRole('button', { name: '★ Profile' }).click()
  await expect.element(screen.getByTestId('selected')).toHaveTextContent('profile')
})

// Regression coverage for the dashboard's sidebar shape: a MenuList nested
// inside a Collapsible's always-in-DOM panel, sitting alongside a second,
// independent top-level MenuList — the exact structure the "keyboard nav
// doesn't work in sub-menus" bug report described. Each of the three leads
// in that report is asserted individually so a future regression in any one
// of them fails here instead of just "arrow keys are broken" with no clue
// which assumption gave out.
test('a nav of links keeps every row a Tab stop, before and after arrow keys', async () => {
  const screen = await render(MenuListInCollapsibleFixture)

  const rows = () => Array.from(document.querySelectorAll('[data-menu-item]'))
  expect(rows().every((el) => !el.hasAttribute('tabindex'))).toBe(true)

  screen.getByRole('button', { name: 'General' }).element().focus()
  await userEvent.keyboard('{ArrowDown}')
  await vi.waitFor(() => expect(focusedText()).toBe('Notifications'))
  expect(rows().every((el) => !el.hasAttribute('tabindex'))).toBe(true)
})

test('ArrowDown/ArrowUp move roving focus within a Collapsible-nested MenuList, independent of the sibling top-level list', async () => {
  const screen = await render(MenuListInCollapsibleFixture)

  screen.getByRole('button', { name: 'General' }).element().focus()
  await vi.waitFor(() => expect(focusedText()).toBe('General'))

  await userEvent.keyboard('{ArrowDown}')
  await vi.waitFor(() => expect(focusedText()).toBe('Notifications'))

  await userEvent.keyboard('{ArrowDown}')
  await vi.waitFor(() => expect(focusedText()).toBe('Security'))

  // Wraps within the sub-list's own three rows — never leaks into the
  // top-level list's "Overview"/"Orders".
  await userEvent.keyboard('{ArrowDown}')
  await vi.waitFor(() => expect(focusedText()).toBe('General'))
})

test('selecting a row inside a Collapsible-nested MenuList updates aria-current on that row only', async () => {
  const screen = await render(MenuListInCollapsibleFixture)

  await screen.getByRole('button', { name: 'Notifications' }).click()
  await expect
    .element(screen.getByRole('button', { name: 'Notifications' }))
    .toHaveAttribute('aria-current', 'page')
  await expect
    .element(screen.getByRole('button', { name: 'General' }))
    .not.toHaveAttribute('aria-current')
  await expect.element(screen.getByTestId('selected')).toHaveTextContent('notifications')
})

test('rows keep their native button or link role, since a nav is not a menu', async () => {
  const screen = await render(MenuListFixture)
  // role="menuitem" is only valid inside role="menu"; MenuList renders a <nav>.
  expect(screen.container.querySelector('[role="menuitem"]')).toBeNull()
  await expect.element(screen.getByRole('button', { name: 'Reports' })).toBeInTheDocument()

  // Roving focus and arrow keys still work on the native rows.
  screen.getByRole('button', { name: 'Dashboard' }).element().focus()
  await userEvent.keyboard('{ArrowDown}')
  await vi.waitFor(() => expect(focusedText()).toBe('Reports'))
})

const pages = [
  { label: 'Home', value: 'home' },
  { label: 'Reports', value: 'reports' },
]

test('MenuList: ui.indicator and --ui-menu-list-current-* restyle the current page', async () => {
  const screen = await render(() => [
    h(MenuList as never, {
      items: pages,
      active: 'home',
      ui: { indicator: 'my-current' },
      style:
        '--ui-menu-list-current-bg: rgb(10, 20, 30); --ui-menu-list-current-color: rgb(1, 2, 3)',
    }),
    h(MenuList as never, { items: pages, active: 'home' }),
  ])
  const [themed, plain] = Array.from(
    screen.container.querySelectorAll<HTMLElement>('.ui-menu-list'),
  )
  const indicator = themed!.querySelector<HTMLElement>('.ui-menu-list-indicator')!
  expect(indicator.classList.contains('my-current')).toBe(true)
  expect(getComputedStyle(indicator).backgroundColor).toBe('rgb(10, 20, 30)')
  expect(getComputedStyle(themed!.querySelector('[aria-current="page"]')!).color).toBe(
    'rgb(1, 2, 3)',
  )
  // Defaults unchanged: primary text, weight 600, a tint that is not the surface.
  const current = plain!.querySelector<HTMLElement>('[aria-current="page"]')!
  const probe = document.createElement('span')
  probe.style.color = 'var(--ui-primary)'
  plain!.append(probe)
  expect(getComputedStyle(current).color).toBe(getComputedStyle(probe).color)
  expect(getComputedStyle(current).fontWeight).toBe('600')
  probe.remove()
  await screen.unmount()
})

test('MenuList: a <nav> by default, labelled by aria-label; as="div" drops the landmark', async () => {
  const screen = await render(() => [
    h(MenuList as never, { items: pages, 'aria-label': 'Main' }),
    h('nav', { 'aria-label': 'Settings' }, [h(MenuList as never, { items: pages, as: 'div' })]),
  ])
  const [own, inner] = Array.from(screen.container.querySelectorAll<HTMLElement>('.ui-menu-list'))
  expect(own!.tagName).toBe('NAV')
  expect(own!.getAttribute('aria-label')).toBe('Main')
  expect(inner!.tagName).toBe('DIV')
  expect(screen.container.querySelectorAll('nav')).toHaveLength(2)
  // Arrow keys still move between rows.
  const rows = inner!.querySelectorAll<HTMLElement>('[data-menu-item]')
  rows[0]!.focus()
  await userEvent.keyboard('{ArrowDown}')
  expect(document.activeElement).toBe(rows[1])
  await screen.unmount()
})

test('MenuList: the hover highlight steps aside on the current page row', async () => {
  const { default: MenuList } = await import('../src/components/MenuList/MenuList.vue')
  const screen = await render(() =>
    h(MenuList as never, {
      active: 'b',
      items: [
        { value: 'a', label: 'A' },
        { value: 'b', label: 'B' },
      ],
    }),
  )
  const current = screen.container.querySelector<HTMLElement>('[aria-current="page"]')!
  await userEvent.hover(current)
  const highlight = screen.container.querySelector<HTMLElement>('.ui-menu-list-hover')!
  await vi.waitFor(() => expect(getComputedStyle(highlight).opacity).toBe('0'))
})

test('MenuList: coming back to a current row from outside the list lands on it, not sliding in', async () => {
  const { defineComponent, nextTick, shallowRef } = await import('vue')
  const active = shallowRef<string | undefined>('a')
  const Host = defineComponent({
    setup: () => () =>
      h(MenuList as never, {
        active: active.value,
        items: ['a', 'b', 'c', 'd'].map((value) => ({ value, label: value.toUpperCase() })),
      }),
  })
  const screen = await render(Host)
  const indicator = () => screen.container.querySelector<HTMLElement>('.ui-menu-list-indicator')
  await vi.waitFor(() => expect(indicator()?.style.translate).toBeTruthy())
  // The page moves out of the list (a project, say), then to its last row.
  active.value = 'z'
  await vi.waitFor(() => expect(indicator()).toBeNull())
  active.value = 'd'
  await nextTick()
  await vi.waitFor(() => expect(indicator()?.style.translate).toBeTruthy())
  expect(indicator()!.style.transitionDuration).toMatch(/^0ms/)
})
