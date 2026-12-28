// The virtualizer loads apart: a Menu opened as it mounts with 1000 items, before it has arrived,
// shows nothing until it has, then the windowed list with keys and typeahead working.
import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-vue'
import { h } from 'vue'
import Menu from '../src/components/Menu/Menu.vue'
import { loadFloatingUi } from '../src/composables/useFloatingPosition'

const fetched = () =>
  performance.getEntriesByType('resource').some((entry) => entry.name.includes('useVirtualizer'))
const focusedText = () => document.activeElement?.textContent?.trim()
const positioner = () => document.querySelector<HTMLElement>('.ui-menu-positioner')
const menu = (count: number) =>
  h(
    Menu as never,
    {
      open: true,
      items: Array.from({ length: count }, (_, i) => ({
        label: i === 700 ? 'Zebra' : `Item ${i}`,
        value: i,
      })),
    },
    { trigger: () => h('button', 'Open') },
  )

test('a short menu never fetches the virtualizer', async () => {
  const screen = await render(() => menu(20))
  await vi.waitFor(() => expect(focusedText()).toBe('Item 0'))
  expect(fetched()).toBe(false)
  screen.unmount()
})

test('a long menu opened as it mounts waits for the virtualizer, then works as before', async () => {
  await loadFloatingUi()
  // Rows taller than the estimate, to see them measured.
  document.head.append(
    Object.assign(document.createElement('style'), {
      textContent: '.ui-menu-item { min-block-size: 50px }',
    }),
  )
  // Not shown before the virtualizer is in: no frame shows a list it would replace.
  let fetchedWhenShown: boolean | undefined
  const watcher = new MutationObserver(() => {
    if (fetchedWhenShown === undefined && positioner()?.style.visibility === 'visible')
      fetchedWhenShown = fetched()
  })
  watcher.observe(document.body, { attributes: true, subtree: true, attributeFilter: ['style'] })
  const rendering = render(() => menu(1000))
  // Read at once: a cached one is quick.
  expect(fetched()).toBe(false)
  await rendering
  await vi.waitFor(() => expect(focusedText()).toBe('Item 0'))
  expect(fetched()).toBe(true)
  watcher.disconnect()
  expect(fetchedWhenShown).toBe(true)
  expect(document.querySelector('.ui-menu-body[data-virtual]')).not.toBeNull()
  const rows = document.querySelectorAll('[role="menuitem"]').length
  expect(rows).toBeGreaterThan(5)
  expect(rows).toBeLessThan(100)
  // Rows drawn while it loaded report their real height to it.
  const row = document.querySelector('[role="menuitem"]')!.getBoundingClientRect().height
  const list = document.querySelector<HTMLElement>('.ui-menu-body')!
  expect(row).toBeGreaterThanOrEqual(50)
  await vi.waitFor(() => expect(list.scrollHeight).toBeGreaterThan(1000 * 36 + 200))

  await userEvent.keyboard('{End}')
  await vi.waitFor(() => expect(focusedText()).toBe('Item 999'))
  await userEvent.keyboard('{Home}')
  await vi.waitFor(() => expect(focusedText()).toBe('Item 0'))
  await userEvent.keyboard('{ArrowDown}')
  await vi.waitFor(() => expect(focusedText()).toBe('Item 1'))
  // Typeahead reaches a row far outside the window.
  await userEvent.keyboard('z')
  await vi.waitFor(() => expect(focusedText()).toBe('Zebra'))
  expect(document.querySelectorAll('[role="menuitem"]').length).toBeLessThan(100)
})
