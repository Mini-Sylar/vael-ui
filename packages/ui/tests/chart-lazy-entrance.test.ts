import '../src/style.css'
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h } from 'vue'
import Chart from '../src/components/Chart/Chart.vue'

test('a lazy type plays its entrance once it has loaded', async () => {
  let entered = 0
  const host = document.createElement('div')
  host.style.width = '480px'
  document.body.append(host)
  const data = Array.from({ length: 8 }, (_, i) => ({ a: i, b: (i * 7) % 5 }))
  render(
    () =>
      h(Chart, {
        chart: { type: 'scatter', data, x: 'a', y: 'b' } as never,
        motion: { when: 'mount', initial: { dot: { opacity: 0 } }, onAfterEnter: () => entered++ },
        'aria-label': 'Points',
      }),
    { container: host },
  )
  await expect.poll(() => host.querySelectorAll('.ui-chart-layer--marks circle').length).toBe(8)
  const dots = [...host.querySelectorAll('.ui-chart-layer--marks circle')]
  await expect
    .poll(() => dots.some((el) => Number(getComputedStyle(el).opacity) < 1), { timeout: 600 })
    .toBe(true)
  await expect.poll(() => entered, { timeout: 4000 }).toBe(1)
  host.remove()
})

test('seen before its type has loaded, the slices still come in one after another', async () => {
  const host = document.createElement('div')
  host.style.width = '320px'
  document.body.append(host)
  const data = Array.from({ length: 12 }, (_, i) => ({ top: `t${i % 3}`, file: `f${i}`, size: 5 }))
  render(
    () =>
      h(Chart, {
        chart: { type: 'sunburst', data, path: ['top', 'file'], value: 'size' } as never,
        'aria-label': 'Files',
      }),
    { container: host },
  )
  const delays = () =>
    [...host.querySelectorAll('.ui-chart-layer--marks path')].flatMap((el) =>
      el.getAnimations().map((a) => a.effect!.getTiming().delay),
    )
  await expect.poll(() => delays().length, { interval: 16, timeout: 2000 }).toBeGreaterThan(3)
  expect(new Set(delays()).size).toBeGreaterThan(3)
  host.remove()
})
