// Run `pnpm build` before this test: it consumes the built output, not source.
import { expect, test } from 'vitest'
import { userEvent } from 'vitest/browser'
import { createVaporApp } from 'vue'
import ContextRowsRoot from './fixtures/ContextRowsRoot.vue'

test('the row right-clicked keeps the highlight and its mark until the menu closes', async () => {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const app = createVaporApp(ContextRowsRoot)
  app.mount(host)
  const lit = () => [...host.querySelectorAll('.row[data-indicated]')].map((el) => el.id)
  const marked = () => [...document.querySelectorAll('[data-context-open]')].map((el) => el.id)
  try {
    await userEvent.hover(host.querySelector('#r2')!)
    await expect.poll(lit).toEqual(['r2'])
    await userEvent.click(host.querySelector('#r2')!, { button: 'right' })
    await expect.poll(() => document.querySelectorAll('[role="menuitem"]').length).toBe(1)
    await userEvent.hover(document.querySelector('[role="menuitem"]')!)
    await new Promise((done) => setTimeout(done, 400))
    expect(marked()).toEqual(['r2'])
    expect(lit()).toEqual(['r2'])
    await userEvent.click(document.querySelector('[role="menuitem"]')!)
    await expect.poll(marked).toEqual([])
    await expect.poll(lit).toEqual([])
  } finally {
    app.unmount()
    host.remove()
  }
})
