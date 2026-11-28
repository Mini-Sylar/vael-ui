// A menu's safe triangle and a popover's hover timers load only for the ones that use them, as
// they're set up, so the first pointer move after mount finds them ready.
import '../src/style.css'
import { afterEach, expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, nextTick, shallowRef } from 'vue'
import * as lazy from '../src/composables/lazyParts'
import Menu from '../src/components/Menu/Menu.vue'
import Popover from '../src/components/Popover/Popover.vue'

vi.mock('../src/composables/lazyParts', async (original) => {
  const real = await original<typeof import('../src/composables/lazyParts')>()
  return {
    ...real,
    loadSubmenuGrace: vi.fn(real.loadSubmenuGrace),
    loadPopoverHover: vi.fn(real.loadPopoverHover),
  }
})

afterEach(() => vi.clearAllMocks())

const flat = [{ label: 'Rename' }, { label: 'Delete' }]
const nested = [{ label: 'Share', items: [{ label: 'Copy link' }] }, { label: 'Delete' }]

test('a menu without submenus never loads the safe triangle, even open and hovered', async () => {
  await render(() =>
    h(Menu as never, { open: true, items: flat }, { trigger: () => h('button', 'Actions') }),
  )
  await vi.waitFor(() => expect(document.querySelector('[role="menuitem"]')).toBeTruthy())
  for (const row of document.querySelectorAll('[role="menuitem"]'))
    row.dispatchEvent(new MouseEvent('mouseenter'))
  await new Promise((r) => setTimeout(r, 150))
  expect(lazy.loadSubmenuGrace).not.toHaveBeenCalled()
})

test('a closed menu with submenus loads it at setup, before any pointer reaches a row', async () => {
  await render(() => h(Menu as never, { items: nested }, { trigger: () => h('button', 'Actions') }))
  expect(lazy.loadSubmenuGrace).toHaveBeenCalled()
})

test('items gaining a submenu load it then', async () => {
  const items = shallowRef<unknown[]>(flat)
  await render(() =>
    h(Menu as never, { items: items.value }, { trigger: () => h('button', 'Actions') }),
  )
  expect(lazy.loadSubmenuGrace).not.toHaveBeenCalled()
  items.value = nested
  await nextTick()
  expect(lazy.loadSubmenuGrace).toHaveBeenCalled()
})

test('a popover loads its hover timers only with openOnTriggerHover, at setup', async () => {
  const slots = { trigger: () => h('button', 'Alex'), default: () => h('p', 'Alex Morgan') }
  await render(() => h(Popover, { openOnTriggerClick: true }, slots))
  expect(lazy.loadPopoverHover).not.toHaveBeenCalled()
  await render(() => h(Popover, { openOnTriggerHover: true }, slots))
  expect(lazy.loadPopoverHover).toHaveBeenCalledTimes(1)
})
