// Rounded page buttons: the current page's fill and the hover highlight are rounded with them.
import '../src/style.css'
import { cleanup, render } from 'vitest-browser-vue'
import { userEvent } from 'vitest/browser'
import { afterEach, expect, test, vi } from 'vitest'
import { h, shallowRef } from 'vue'
import ConfigProvider from '../src/components/ConfigProvider/ConfigProvider.vue'
import Pagination from '../src/components/Pagination/Pagination.vue'

afterEach(cleanup)
const cornerOf = (selector: string) =>
  getComputedStyle(document.querySelector(selector)!).borderTopLeftRadius

test.each([
  ['round, from a theme', { theme: { pagination: { pageButton: { borderRadius: '999px' } } } }, {}],
  ['round, from ui', {}, { ui: { button: { style: { borderRadius: '999px' } } } }],
  ['the default', {}, {}],
])('%s', async (name, provider, props) => {
  render(() =>
    h(ConfigProvider as never, provider, () => h(Pagination, { page: 2, total: 50, ...props })),
  )
  // A theme's styles load after the first paint.
  if (name !== 'the default')
    await vi.waitFor(() => expect(cornerOf('[aria-current="page"]')).toBe('999px'))
  const corner = cornerOf('[aria-current="page"]')
  await vi.waitFor(() => expect(cornerOf('.ui-pagination-indicator')).toBe(corner))
  const labels = document.querySelector<HTMLElement>('.ui-pagination-indicator-labels')!
  await vi.waitFor(() => expect(getComputedStyle(labels).clipPath).toContain(`round ${corner}`))
  await userEvent.hover(document.querySelector('.ui-pagination-page-button')!)
  await vi.waitFor(() => expect(document.querySelector('[data-indicated]')).toBeTruthy())
  expect(cornerOf('.ui-pagination-hover')).toBe(corner)
})

test('a new theme rounds them again', async () => {
  const radius = shallowRef('999px')
  render(() =>
    h(
      ConfigProvider as never,
      { theme: { pagination: { pageButton: { borderRadius: radius.value } } } },
      () => h(Pagination, { page: 2, total: 50 }),
    ),
  )
  await vi.waitFor(() => expect(cornerOf('.ui-pagination-indicator')).toBe('999px'))
  radius.value = '2px'
  await vi.waitFor(() => expect(cornerOf('.ui-pagination-indicator')).toBe('2px'))
})
