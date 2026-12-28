import '../src/style.css'
import { expect, test } from 'vitest'
import { userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-vue'
import { h, nextTick, ref, shallowRef } from 'vue'
import Chart from '../src/components/Chart/Chart.vue'

const day = (n: number) => new Date(2026, 0, n)
const trips = [
  { region: 'Europe', country: 'France', guests: 420 },
  { region: 'Europe', country: 'Italy', guests: 310 },
  { region: 'Asia', country: 'Japan', guests: 380 },
]
const pairs = [
  { x: 1, y: 4, size: 3, k: 'a', other: 5 },
  { x: 2, y: 7, size: 5, k: 'b', other: 6 },
  { x: 3, y: 2, size: 8, k: 'c', other: 9 },
]
const candles = [
  { d: 'Mon', o: 4, h: 8, l: 2, c: 6 },
  { d: 'Tue', o: 6, h: 9, l: 5, c: 7 },
]
const spans = [
  { who: 'Plan', a: day(1), b: day(4) },
  { who: 'Build', a: day(3), b: day(9) },
]
const flows = [
  { from: 'Search', to: 'Shop', n: 5 },
  { from: 'Shop', to: 'Paid', n: 3 },
]
const cases: [string, Record<string, any>][] = [
  ['bar', { type: 'bar', data: pairs, x: 'k', y: 'y' }],
  ['line', { type: 'line', data: pairs, x: 'k', y: 'y' }],
  ['donut', { type: 'donut', data: pairs, name: 'k', value: 'y' }],
  ['scatter', { type: 'scatter', data: pairs, x: 'x', y: 'y' }],
  ['heatmap', { type: 'heatmap', data: trips, x: 'region', y: 'country', value: 'guests' }],
  ['waterfall', { type: 'waterfall', data: pairs, x: 'k', value: 'y' }],
  [
    'candlestick',
    { type: 'candlestick', data: candles, x: 'd', open: 'o', high: 'h', low: 'l', close: 'c' },
  ],
  ['range', { type: 'range', data: spans, y: 'who', start: 'a', end: 'b' }],
  ['difference', { type: 'difference', data: pairs, x: 'x', y: ['y', 'other'] }],
  ['radar', { type: 'radar', data: pairs, name: 'k', y: 'y' }],
  ['radialBar', { type: 'radialBar', data: pairs, name: 'k', value: 'y' }],
  ['rose', { type: 'rose', data: pairs, name: 'k', value: 'y' }],
  ['treemap', { type: 'treemap', data: trips, path: ['region', 'country'], value: 'guests' }],
  ['sunburst', { type: 'sunburst', data: trips, path: ['region', 'country'], value: 'guests' }],
  ['waffle', { type: 'waffle', data: pairs, name: 'k', value: 'y' }],
  ['funnel', { type: 'funnel', data: pairs, name: 'k', value: 'y' }],
  ['sankey', { type: 'sankey', data: flows, source: 'from', target: 'to', value: 'n' }],
]

test.each(cases)('%s lights the row set as active, and selects it back', async (_, chart) => {
  const host = document.createElement('div')
  host.style.width = '480px'
  document.body.append(host)
  const active = ref<any>()
  const picked: any[] = []
  render(
    () =>
      h(Chart as any, {
        chart,
        motion: false,
        'aria-label': 'Rows',
        active: active.value,
        'onUpdate:active': (v: any) => (active.value = v),
        onSelect: (e: any) => picked.push(e),
      }),
    { container: host },
  )
  await expect.poll(() => host.querySelector('.ui-chart-layer--marks [data-k]')).toBeTruthy()
  const row = chart.data[1]
  active.value = row
  await expect
    .poll(() => host.querySelector('.ui-chart-tooltip.is-on'), { timeout: 700 })
    .toBeTruthy()
  expect(active.value).toEqual(row)
  expect(
    host.querySelector('.ui-chart-layer--marks [data-active], .ui-chart-focus > *'),
  ).toBeTruthy()
  // Enter on it hands the same row back.
  host.querySelector<SVGElement>('svg[aria-roledescription="chart"]')!.focus()
  await userEvent.keyboard('{ArrowRight}{Enter}')
  await expect.poll(() => picked.length).toBe(1)
  if (chart.type !== 'sankey' && chart.type !== 'sunburst')
    expect(chart.data).toContainEqual(picked[0].row)
  host.remove()
})

const files = [
  { a: 'Photos', b: null, c: null, size: 0 },
  { a: 'Photos', b: 'Lisbon', c: null, size: 0 },
  { a: 'Photos', b: 'Lisbon', c: 'tram.jpg', size: 6 },
  { a: 'Photos', b: 'cat.jpg', c: null, size: 3 },
  { a: 'notes.txt', b: null, c: null, size: 1 },
]
const mount = (chart: Record<string, any>, active: { value: any }) => {
  const host = document.createElement('div')
  host.style.width = '480px'
  document.body.append(host)
  render(
    () =>
      h(Chart as any, {
        chart,
        motion: false,
        'aria-label': 'Files',
        active: active.value,
        'onUpdate:active': (v: any) => (active.value = v),
      }),
    { container: host },
  )
  return host
}
const drawn = (host: HTMLElement) =>
  [...host.querySelectorAll<SVGElement>('.ui-chart-layer--marks [data-k]')].map((el) => ({
    name: el.dataset.k!.split('/r/')[1],
    dim: el.classList.contains('is-dim'),
  }))

test('a sunburst takes rows of any depth, and a folder lights with all it holds', async () => {
  const active = shallowRef<any>()
  const chart = { type: 'sunburst', data: files, path: ['a', 'b', 'c'], value: 'size' }
  const host = mount(chart, active)
  await expect.poll(() => drawn(host).length).toBe(5)
  expect(drawn(host).map((n) => n.name)).toEqual(
    expect.arrayContaining(['Photos', 'notes.txt', 'Photos/Lisbon/tram.jpg', 'Photos/cat.jpg']),
  )
  active.value = files[1]
  await expect
    .poll(() =>
      drawn(host)
        .filter((n) => n.dim)
        .map((n) => n.name)
        .sort(),
    )
    .toEqual(['Photos/cat.jpg', 'notes.txt'])
  expect(host.querySelector('.ui-chart-tooltip')!.textContent).toContain('Photos / Lisbon')
  host.remove()
})

test('a treemap gives what a folder holds itself a tile of its own', async () => {
  const active = shallowRef<any>()
  const data = [
    { a: 'Photos', b: null, size: 4 },
    { a: 'Photos', b: 'Lis/bon%', size: 6 },
  ]
  const host = mount({ type: 'treemap', data, path: ['a', 'b'], value: 'size' }, active)
  await expect.poll(() => host.querySelectorAll('path.ui-chart-bar').length).toBe(2)
  active.value = data[1]
  await expect
    .poll(() => host.querySelector('.ui-chart-tooltip')!.textContent)
    .toContain('Photos / Lis/bon%')
  active.value = data[0]
  await expect.poll(() => host.querySelectorAll('.is-dim').length).toBe(1)
  host.remove()
})

test('a chart whose rows are new objects with the same values still hands back your row', async () => {
  const active = shallowRef<any>()
  const chart = shallowRef({ type: 'bar', data: pairs.map((r) => ({ ...r })), x: 'k', y: 'y' })
  const host = document.createElement('div')
  document.body.append(host)
  render(
    () =>
      h(Chart as any, {
        chart: chart.value,
        motion: false,
        'aria-label': 'Fresh rows',
        active: active.value,
        'onUpdate:active': (v: any) => (active.value = v),
      }),
    { container: host },
  )
  await expect.poll(() => host.querySelectorAll('.ui-chart-layer--marks [data-k]').length).toBe(3)
  chart.value = { ...chart.value, data: pairs.map((r) => ({ ...r })) }
  await nextTick()
  host.querySelector<SVGElement>('svg[aria-roledescription="chart"]')!.focus()
  await userEvent.keyboard('{ArrowRight}')
  await expect.poll(() => chart.value.data.includes(active.value)).toBe(true)
  host.remove()
})

test('a focused sankey link keeps its two ends lit', async () => {
  const active = shallowRef<any>()
  const chart = { type: 'sankey', data: flows, source: 'from', target: 'to', value: 'n' }
  const host = mount(chart, active)
  await expect.poll(() => host.querySelectorAll('.ui-chart-layer--marks path').length).toBe(5)
  active.value = flows[0]
  await expect
    .poll(() =>
      [...host.querySelectorAll<SVGElement>('.is-dim')].map((el) =>
        el.dataset.k!.split(':').at(-1),
      ),
    )
    .toEqual(['Shop→Paid', 'Paid'])
  host.remove()
})

test('chart colours read outside a chart, and one set around it reaches its marks', async () => {
  const host = document.createElement('div')
  host.style.setProperty('--ui-chart-2', 'rgb(1, 2, 3)')
  document.body.append(host)
  render(
    () =>
      h(Chart as any, {
        chart: { type: 'donut', data: pairs, name: 'k', value: 'y' },
        motion: false,
      }),
    { container: host },
  )
  await expect.poll(() => host.querySelectorAll('.ui-chart-layer--marks path').length).toBe(3)
  const fills = [...host.querySelectorAll('.ui-chart-layer--marks path')].map(
    (el) => getComputedStyle(el).fill,
  )
  expect(fills).toContain('rgb(1, 2, 3)')
  const swatch = document.createElement('i')
  swatch.style.color = 'var(--ui-chart-3)'
  document.body.append(swatch)
  expect(fills).toContain(getComputedStyle(swatch).color)
  swatch.remove()
  host.remove()
})

test('a sunburst of sixty files is all there within a second or so', async () => {
  const data = Array.from({ length: 60 }, (_, i) => ({
    a: `f${i % 6}`,
    b: `file ${i}`,
    size: 1 + (i % 7),
  }))
  const host = document.createElement('div')
  host.style.width = '480px'
  document.body.append(host)
  render(
    () => h(Chart as any, { chart: { type: 'sunburst', data, path: ['a', 'b'], value: 'size' } }),
    { container: host },
  )
  const sectors = () => [...host.querySelectorAll('.ui-chart-layer--marks path')]
  await expect.poll(() => sectors().flatMap((el) => el.getAnimations()).length).toBe(66)
  const ends = sectors().flatMap((el) =>
    el.getAnimations().map((a) => Number(a.effect!.getComputedTiming().endTime)),
  )
  expect(Math.max(...ends)).toBeLessThan(1200)
  host.remove()
})
