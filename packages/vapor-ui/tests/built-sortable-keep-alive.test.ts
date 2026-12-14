// Run `pnpm build` before this test — it consumes the built output, not source.
// A virtualized Sortable on a page KeepAlive holds draws nothing while hidden, and the same rows on return.
import { expect, test } from 'vitest'
import { createVaporApp } from 'vue'
import SortableKeepAliveRoot from './fixtures/SortableKeepAliveRoot.vue'

declare global {
  interface Window {
    __rowsDrawn?: number
  }
}

const frames = (n = 4) =>
  new Promise<void>((resolve) => {
    const step = () => (--n ? requestAnimationFrame(step) : resolve())
    requestAnimationFrame(step)
  })

test('leaving and coming back draws no rows: a hidden list reads 0 tall and would draw them all', async () => {
  const host = document.body.appendChild(document.createElement('div'))
  const app = createVaporApp(SortableKeepAliveRoot)
  app.mount(host)
  await frames()
  const rows = () => host.querySelectorAll('[data-sortable-item]').length
  const onScreen = rows()
  expect(onScreen).toBeLessThan(40)
  const swap = host.querySelector<HTMLElement>('.swap')!
  for (let visit = 0; visit < 2; visit++) {
    window.__rowsDrawn = 0
    swap.click()
    await frames()
    expect(window.__rowsDrawn).toBe(0)
    swap.click()
    await frames()
    expect(window.__rowsDrawn).toBe(0)
    expect(rows()).toBe(onScreen)
  }
  app.unmount()
  host.remove()
})
