// Run `pnpm build` before this test: it consumes the built output, not source.
import { expect, test } from 'vitest'
import { userEvent } from 'vitest/browser'
import { createVaporApp } from 'vue'
import SidebarGroupRoot from './fixtures/SidebarGroupRoot.vue'

test('a sidebar led by the page: a folder is never selected, and the highlight never drops out', async () => {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const app = createVaporApp(SidebarGroupRoot)
  app.mount(host)
  const row = (text: string) =>
    [...host.querySelectorAll<HTMLElement>('.ui-menu-list-item, [role="treeitem"]')].find(
      (el) => el.textContent!.trim() === text,
    )!
  const shown = () =>
    [
      ...host.querySelectorAll(
        '.ui-menu-list-indicator, .ui-tree-row-highlight, .ui-indicator-flight',
      ),
    ].filter((el) => getComputedStyle(el).opacity !== '0').length
  try {
    await new Promise((done) => setTimeout(done, 200))
    await userEvent.click(row('Clients'))
    expect(row('Clients').getAttribute('aria-selected')).not.toBe('true')
    expect(row('Home').getAttribute('aria-current')).toBe('page')

    const painted = new Set<number>()
    let on = true
    const read = () => {
      const { port1, port2 } = new MessageChannel()
      port1.onmessage = () => {
        painted.add(shown())
        if (on) requestAnimationFrame(read)
      }
      port2.postMessage(0)
    }
    requestAnimationFrame(read)
    await userEvent.click(row('Website'))
    await expect.poll(() => row('Website').getAttribute('aria-selected')).toBe('true')
    await new Promise((done) => setTimeout(done, 500))
    await userEvent.click(row('Home'))
    await expect.poll(() => row('Home').getAttribute('aria-current')).toBe('page')
    await new Promise((done) => setTimeout(done, 500))
    on = false
    expect([...painted].filter((n) => n === 0)).toEqual([])
    expect(row('Website').getAttribute('aria-selected')).not.toBe('true')
  } finally {
    app.unmount()
    host.remove()
  }
})
