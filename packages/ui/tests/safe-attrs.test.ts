import '../src/style.css'
import { afterEach, expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import Breadcrumb from '../src/components/Breadcrumb/Breadcrumb.vue'
import MenuList from '../src/components/MenuList/MenuList.vue'
import { safeAttrs } from '../src/composables/safeAttrs'

const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
afterEach(() => warn.mockClear())

// What a server could send as rows: markup, script links, a script tag, a string handler.
const hostile = [
  { label: 'Markup', as: 'a', attrs: { innerHTML: '<img src=x onerror="window.__pwned=1">' } },
  { label: 'Link', as: 'a', attrs: { href: ' java\tscript:window.__pwned=2' } },
  { label: 'Frame', as: 'iframe', attrs: { srcdoc: '<script>parent.__pwned=3</script>' } },
  { label: 'Handler', as: 'a', attrs: { onclick: 'window.__pwned=4', href: '/ok' } },
]

test('a menu row from data cannot carry markup, a script link or a script tag', async () => {
  const screen = await render(MenuList, { props: { items: hostile } })
  const el = screen.container
  expect(el.querySelector('img, iframe, script')).toBeNull()
  for (const a of el.querySelectorAll('a'))
    expect(a.getAttribute('href') ?? '').not.toMatch(/script:/i)
  expect(el.querySelector('a[href="/ok"]')).not.toBeNull()
  expect(el.textContent).toContain('Markup')
  el.addEventListener('click', (event) => event.preventDefault())
  for (const row of el.querySelectorAll<HTMLElement>('[data-menu-item]')) row.click()
  expect((window as { __pwned?: number }).__pwned).toBeUndefined()
})

test('a crumb from data cannot carry markup or a script link', async () => {
  const screen = await render(Breadcrumb, {
    props: { items: [...hostile, { label: 'Here' }] },
  })
  const el = screen.container
  expect(el.querySelector('img, iframe, script')).toBeNull()
  for (const a of el.querySelectorAll('a'))
    expect(a.getAttribute('href') ?? '').not.toMatch(/script:/i)
  expect((window as { __pwned?: number }).__pwned).toBeUndefined()
})

test('ordinary attrs pass through untouched, as the same object', () => {
  const attrs = {
    href: 'https://example.com/a?b=javascript:1',
    target: '_blank',
    onClick: () => {},
  }
  expect(safeAttrs(attrs)).toBe(attrs)
  expect(safeAttrs({ href: 'JavaScript:alert(1)' })).toEqual({})
  expect(safeAttrs({ src: '\u0001vbscript:x' })).toEqual({})
})
