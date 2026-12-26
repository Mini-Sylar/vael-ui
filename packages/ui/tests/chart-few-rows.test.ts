import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, shallowRef } from 'vue'
import Chart from '../src/components/Chart/Chart.vue'

// Every type, before its rows load, with one row, and with nothing in them.
const day = (n: number) => new Date(2026, 0, n)
const rows = Array.from({ length: 6 }, (_, i) => ({
  k: `k${i}`,
  to: `t${i % 2}`,
  g: `g${i % 2}`,
  x: i,
  y: 3 + ((i * 5) % 7),
  z: 2 + i,
  o: 4,
  h: 9,
  l: 1,
  c: 6,
  a: day(i + 1),
  b: day(i + 3),
}))
const none = rows.map((r) => ({ ...r, x: 0, y: 0, z: 0, o: 0, h: 0, l: 0, c: 0 }))
const square = (id: string, at: number) => ({
  type: 'Feature',
  properties: { id },
  geometry: {
    type: 'Polygon',
    coordinates: [
      [
        [at, 0],
        [at, 4],
        [at + 4, 4],
        [at + 4, 0],
        [at, 0],
      ],
    ],
  },
})
const shapes = { type: 'FeatureCollection', features: [square('k0', 0), square('k1', 5)] }
const types: Record<string, object> = {
  bar: { x: 'k', y: 'y' },
  line: { x: 'k', y: 'y' },
  area: { x: 'k', y: ['y', 'z'] },
  combo: { x: 'k', y: ['y', 'z'] },
  pie: { name: 'k', value: 'y' },
  donut: { name: 'k', value: 'y' },
  scatter: { x: 'x', y: 'y', size: 'z', trend: true },
  heatmap: { x: 'k', y: 'g', value: 'y' },
  hexbin: { x: 'x', y: 'y' },
  histogram: { value: 'y' },
  box: { value: 'y', by: 'g' },
  violin: { value: 'y', by: 'g' },
  ridgeline: { value: 'y', by: 'g' },
  density: { x: 'x', y: 'y' },
  waterfall: { x: 'k', value: 'y' },
  candlestick: { x: 'k', open: 'o', high: 'h', low: 'l', close: 'c' },
  range: { y: 'k', start: 'a', end: 'b' },
  difference: { x: 'x', y: ['y', 'z'] },
  radar: { name: 'k', y: 'y' },
  radialBar: { name: 'k', value: 'y' },
  rose: { name: 'k', value: 'y' },
  gauge: { name: 'k', value: 'y', max: 10 },
  treemap: { path: ['g', 'k'], value: 'y' },
  sunburst: { path: ['g', 'k'], value: 'y' },
  waffle: { name: 'k', value: 'y' },
  funnel: { name: 'k', value: 'y' },
  sankey: { source: 'k', target: 'to', value: 'y' },
  network: { source: 'k', target: 'to', value: 'y' },
  map: { shapes, id: 'k', value: 'y' },
}

let said: string[] = []
beforeEach(() => {
  said = []
  for (const m of ['warn', 'error'] as const)
    vi.spyOn(console, m).mockImplementation((...a) => void said.push(a.map(String).join(' ')))
})
afterEach(() => void vi.restoreAllMocks())

test.each(Object.keys(types))('%s holds with no rows, one, and only zeros', async (type) => {
  const data = shallowRef<object[]>([])
  const host = document.createElement('div')
  host.style.width = '480px'
  document.body.append(host)
  render(
    () =>
      h(Chart as any, {
        chart: { type, ...types[type], data: data.value },
        motion: false,
        'aria-label': 'Few',
      }),
    { container: host, global: { config: { errorHandler: (e: any) => void said.push(`${e}`) } } },
  )
  const wait = () => new Promise((r) => setTimeout(r, 60))
  const clean = (at: string) => {
    expect(said, at).toEqual([])
    expect(host.innerHTML, at).not.toMatch(/NaN|Infinity|undefined/)
  }
  await expect.poll(() => host.querySelector('svg')).toBeTruthy()
  await wait()
  clean('no rows')
  // What it draws comes back to the same picture after each.
  data.value = rows
  await wait()
  clean('six rows')
  const marks = () => host.querySelectorAll('.ui-chart-layer--marks [data-k]').length
  await expect.poll(marks).toBeGreaterThan(0)
  const full = marks()
  for (const [at, few] of [
    ['one row', rows.slice(0, 1)],
    ['only zeros', none],
    ['no rows again', []],
  ] as [string, object[]][]) {
    data.value = few
    await wait()
    clean(at)
  }
  data.value = rows
  await expect.poll(marks).toBe(full)
  host.remove()
})
