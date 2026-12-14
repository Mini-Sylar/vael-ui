// Run `pnpm build` first. The virtualizer loads apart in Vapor too: a Menu open as it mounts and a
// virtualized DataTable both work once it arrives, their rows measured.
import { expect, test, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { createVaporApp } from 'vue'
import Root from './fixtures/LazyVirtualizerVaporRoot.vue'

const focusedText = () => document.activeElement?.textContent?.trim()

test('Vapor: a long Menu and a virtualized DataTable mounted before the virtualizer has loaded', async () => {
  const style = document.head.appendChild(document.createElement('style'))
  // Rows taller than the estimates, to see them measured.
  style.textContent = '.ui-menu-item { min-block-size: 50px } .table td { block-size: 60px }'
  const host = document.body.appendChild(document.createElement('div'))
  const app = createVaporApp(Root)
  app.mount(host)
  try {
    const table = host.querySelector<HTMLElement>('.ui-datatable-scroll-y')!
    const early = table.querySelectorAll('[data-virtual-index]').length
    expect(early).toBeGreaterThan(0)
    expect(early).toBeLessThan(100)

    await vi.waitFor(() => expect(focusedText()).toBe('Item 0'))
    const list = document.querySelector<HTMLElement>('.ui-menu-body')!
    expect(document.querySelectorAll('[role="menuitem"]').length).toBeLessThan(100)
    await vi.waitFor(() => expect(list.scrollHeight).toBeGreaterThan(1000 * 36 + 200))
    await vi.waitFor(() => expect(table.scrollHeight).toBeGreaterThan(2000 * 40 + 200))
    await userEvent.keyboard('{End}')
    await vi.waitFor(() => expect(focusedText()).toBe('Item 999'))
  } finally {
    app.unmount()
    host.remove()
    style.remove()
    for (const el of document.querySelectorAll('.ui-menu-positioner')) el.remove()
  }
})
