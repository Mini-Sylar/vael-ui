// Run `pnpm build` first. A group's label heads its rows in Vapor too, and the keys pass over it.
import { userEvent } from 'vitest/browser'
import { expect, test, vi } from 'vitest'
import { createVaporApp } from 'vue'
import Root from './fixtures/MenuGroupsVaporRoot.vue'

const focused = () => document.activeElement?.textContent?.trim()

test('Vapor Menu: a group is a labelled role="group", and the arrow keys skip its label', async () => {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const app = createVaporApp(Root)
  app.mount(host)
  try {
    await userEvent.click(host.querySelector('.trig')!)
    await vi.waitFor(() => expect(focused()).toBe('Components'))
    const group = document.querySelector<HTMLElement>('[role="menu"] [role="group"]')!
    expect(
      document.getElementById(group.getAttribute('aria-labelledby')!)?.textContent?.trim(),
    ).toBe('Experimental')
    await userEvent.keyboard('{ArrowDown}')
    expect(focused()).toBe('Agent')
    await userEvent.keyboard('{ArrowDown}')
    expect(focused()).toBe('Settings')
  } finally {
    app.unmount()
    host.remove()
    for (const el of document.querySelectorAll('.ui-menu-positioner')) el.remove()
  }
})
