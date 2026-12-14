// A menu item that opens another popup: the menu's focus return never closes it, in either order.
import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { beforeEach, expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import Menu from '../src/components/Menu/Menu.vue'
import Popover from '../src/components/Popover/Popover.vue'

beforeEach(() => {
  for (const el of document.querySelectorAll('.ui-menu-positioner, .ui-popover-positioner'))
    el.remove()
})

const menu = `
  <Menu :items="items">
    <template #trigger><button class="trig">Open</button></template>
  </Menu>`
const popover = `
  <Popover v-model:open="popOpen" :motion="{ onAfterEnter: focusField }">
    <template #trigger="{ setTriggerEl }"><button :ref="setTriggerEl" class="ptrig">P</button></template>
    <input class="pfield" />
  </Popover>`

test.each([
  ['after', menu + popover],
  ['before', popover + menu],
])('a popover declared %s the menu takes the focus its item moves to it', async (_, template) => {
  await render(
    {
      components: { Menu, Popover },
      data: () => ({ popOpen: false }),
      computed: {
        items(this: { popOpen: boolean }) {
          return [{ label: 'Save view', onSelect: () => (this.popOpen = true) }]
        },
      },
      methods: { focusField: () => document.querySelector<HTMLElement>('.pfield')?.focus() },
      template,
    },
    { global: { stubs: { transition: false } } },
  )
  await userEvent.click(document.querySelector('.trig')!)
  await vi.waitFor(() => expect(document.activeElement?.getAttribute('role')).toBe('menuitem'))
  await userEvent.keyboard('{Enter}')
  await vi.waitFor(() => expect(document.activeElement).toBe(document.querySelector('.pfield')))
  await new Promise((resolve) => setTimeout(resolve, 300))
  expect(document.activeElement).toBe(document.querySelector('.pfield'))
  // Closing the popover returns focus to the menu's trigger, where it was when it opened.
  await userEvent.keyboard('{Escape}')
  await vi.waitFor(() => expect(document.activeElement).toBe(document.querySelector('.trig')))
})
