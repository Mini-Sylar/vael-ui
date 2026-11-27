// Navigation gaps an app cleanup found: built-in tabs underlined, Breadcrumb's separator in items
// mode and its focus rings, and MenuList's current-page colours and root tag.
import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, shallowRef } from 'vue'
import Tabs from '../src/components/Tabs/Tabs.vue'
import Breadcrumb from '../src/components/Breadcrumb/Breadcrumb.vue'
import MenuList from '../src/components/MenuList/MenuList.vue'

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

const crumbs = [
  { label: 'Home', attrs: { href: '#home' } },
  { label: 'Docs', attrs: { href: '#docs' } },
  { label: 'Page' },
]

test('Breadcrumb: #separator replaces each separator in items mode; the chevron stays without it', async () => {
  const screen = await render(() => [
    h(Breadcrumb as never, { items: crumbs }, { separator: () => '/' }),
    h(Breadcrumb as never, { items: crumbs }),
  ])
  const [custom, plain] = Array.from(screen.container.querySelectorAll('nav'))
  const seps = custom!.querySelectorAll('.ui-breadcrumb-separator')
  expect(Array.from(seps).map((sep) => sep.textContent)).toEqual(['/', '/'])
  expect(custom!.querySelector('svg')).toBeNull()
  expect(seps[0]!.getAttribute('aria-hidden')).toBe('true')
  expect(plain!.querySelectorAll('.ui-breadcrumb-separator svg')).toHaveLength(2)
  await screen.unmount()
})

test('Breadcrumb: trailingSeparator adds one after the last crumb', async () => {
  const screen = await render(() =>
    h(
      Breadcrumb as never,
      { items: crumbs.slice(0, 2), trailingSeparator: true },
      { separator: () => '/' },
    ),
  )
  const rows = screen.container.querySelectorAll('ol li')
  expect(Array.from(rows).map((li) => li.textContent!.trim())).toEqual(['Home', '/', 'Docs', '/'])
  expect(rows[3]!.classList.contains('ui-breadcrumb-separator')).toBe(true)
  await screen.unmount()
})

test('Breadcrumb: a scrolling trail keeps a focused link’s ring inside it, crumbs unmoved', async () => {
  const screen = await render(() =>
    h('div', { style: 'inline-size: 20rem' }, [
      h(Breadcrumb as never, { items: [{ label: 'First', attrs: { href: '#a' } }, ...crumbs] }),
      h(Breadcrumb as never, { items: crumbs, wrap: true }),
    ]),
  )
  const [scroll, wrap] = Array.from(screen.container.querySelectorAll<HTMLElement>('nav'))
  const list = scroll!.querySelector('ol')!
  const link = scroll!.querySelector('a')!
  expect(link.getBoundingClientRect().left).toBeCloseTo(scroll!.getBoundingClientRect().left, 0)
  expect(scroll!.getBoundingClientRect().height).toBeCloseTo(
    wrap!.getBoundingClientRect().height,
    0,
  )
  link.focus()
  // The ring (2px wide, 2px out) stays within the list's clipping box.
  const ring = 4
  const box = list.getBoundingClientRect()
  const rect = link.getBoundingClientRect()
  expect(rect.left - ring).toBeGreaterThanOrEqual(box.left - 0.5)
  expect(rect.top - ring).toBeGreaterThanOrEqual(box.top - 0.5)
  expect(rect.bottom + ring).toBeLessThanOrEqual(box.bottom + 0.5)
  await screen.unmount()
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
