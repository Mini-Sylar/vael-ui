// Read by column, a chart always answers with the nearest one: the tooltip glides across wide
// columns instead of fading out between them and showing again somewhere else.
import '../src/style.css'
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h } from 'vue'
import Chart from '../src/components/Chart/Chart.vue'

test.each(['box', 'histogram'])('%s: one tooltip, gliding the whole way across', async (type) => {
  const data = ['Single', 'Double', 'Suite'].flatMap((room, i) =>
    Array.from({ length: 30 }, (_, k) => ({ room, rate: 80 + i * 40 + ((k * 7) % 31) })),
  )
  const chart =
    type === 'box'
      ? { type, data, value: 'rate', by: 'room' }
      : { type, data, value: 'rate', bins: 4 }
  const screen = await render(() =>
    h('div', { style: 'width: 900px' }, [
      h(Chart as never, { chart, label: 'Rates', height: 300, motion: false }),
    ]),
  )
  await new Promise((resolve) => setTimeout(resolve, 400))
  const svg = screen.container.querySelector('svg')!
  const tip = screen.container.querySelector<HTMLElement>('.ui-chart-tooltip')!
  const box = svg.getBoundingClientRect()
  let hidden = 0
  for (let i = 0; i <= 60; i++) {
    svg.dispatchEvent(
      new PointerEvent('pointermove', {
        bubbles: true,
        pointerType: 'mouse',
        clientX: box.left + box.width * (0.15 + (0.75 * i) / 60),
        clientY: box.top + box.height / 2,
      }),
    )
    await new Promise(requestAnimationFrame)
    if (i > 5 && !tip.classList.contains('is-on')) hidden++
  }
  expect(tip.textContent).not.toBe('')
  expect(hidden).toBe(0)
})

test('histogram: above the bars, the range under the pointer answers', async () => {
  // Ten ranges of 10, from 0 to 100, of very different heights.
  const data = Array.from({ length: 10 }, (_, i) =>
    Array.from({ length: i === 4 ? 40 : 1 + (i % 3) }, (_, k) => ({ rate: i * 10 + 1 + (k % 8) })),
  ).flat()
  const screen = await render(() =>
    h('div', { style: 'width: 900px' }, [
      h(Chart as never, {
        chart: { type: 'histogram', data, value: 'rate', bins: 10 },
        label: 'Rates',
        height: 300,
        motion: false,
      }),
    ]),
  )
  await new Promise((resolve) => setTimeout(resolve, 400))
  const svg = screen.container.querySelector('svg')!
  const tip = screen.container.querySelector<HTMLElement>('.ui-chart-tooltip')!
  const bars = [...svg.querySelectorAll('.ui-chart-layer--marks [data-k]')]
  expect(bars.length).toBeGreaterThan(5)
  const seen: string[] = []
  for (const bar of bars) {
    const box = bar.getBoundingClientRect()
    svg.dispatchEvent(
      new PointerEvent('pointermove', {
        bubbles: true,
        pointerType: 'mouse',
        clientX: box.left + box.width / 2,
        clientY: svg.getBoundingClientRect().top + 12,
      }),
    )
    await new Promise(requestAnimationFrame)
    await new Promise(requestAnimationFrame)
    seen.push(tip.innerText.split('\n')[0]!)
    expect(bar.hasAttribute('data-active'), seen.at(-1)).toBe(true)
  }
  expect(new Set(seen).size).toBe(bars.length)
})
