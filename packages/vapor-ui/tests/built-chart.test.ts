// Chart through the BUILT vapor bundle: series keys on its lines, and a reference line.
import '../../ui/src/style.css'
import { expect, test } from 'vitest'
import { createVaporApp } from 'vue'
import ChartVaporRoot from './fixtures/ChartVaporRoot.vue'

test('Vapor: a line chart names its series by key and draws a reference line', async () => {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const app = createVaporApp(ChartVaporRoot)
  app.mount(host)
  try {
    await expect.poll(() => host.querySelectorAll('.ui-chart-line').length).toBe(2)
    const keys = [...host.querySelectorAll('.ui-chart-line')].map((l) =>
      l.getAttribute('data-series'),
    )
    expect(keys.sort()).toEqual(['ideal', 'left'])
    expect(host.querySelector('line.ui-chart-reference')).toBeTruthy()
    expect(host.querySelector('.ui-chart-reference-label')?.textContent?.trim()).toBe('Today')
  } finally {
    app.unmount()
    host.remove()
  }
})
