import '../src/style.css'
import { expect, test } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-vue'
import { h, nextTick } from 'vue'
import Chart from '../src/components/Chart/Chart.vue'
import type { ChartConfig } from '../src/components/Chart/Chart.vue'
import { rangesFamilies } from '../src/components/Chart/types/ranges'
import type { FamilyContext } from '../src/components/Chart/types/family'
import { chartMessages } from '../src/messages'

const bridge = [
  { item: 'Rooms', amount: 48200 },
  { item: 'Restaurant', amount: 12600 },
  { item: 'Spa', amount: 5400 },
  { item: 'Staff', amount: -27800 },
  { item: 'Supplies', amount: -6900 },
  { item: 'Marketing', amount: -4300 },
]
const day = (d: number) => new Date(Date.UTC(2026, 2, d))
const prices = [
  [2, 41.2, 42.8, 40.6, 42.1],
  [3, 42.1, 43.5, 41.8, 43.2],
  [4, 43.2, 43.9, 42.0, 42.4],
  [5, 42.4, 42.9, 40.9, 41.3],
  [6, 41.3, 42.2, 40.8, 41.9],
  [9, 41.9, 44.1, 41.7, 43.8],
  [10, 43.8, 44.6, 43.1, 44.2],
  [11, 44.2, 44.5, 42.6, 42.9],
  [12, 42.9, 43.4, 41.9, 43.1],
  [13, 43.1, 45.2, 42.8, 44.9],
].map(([d, open, high, low, close]) => ({ day: day(d!), open, high, low, close }))
const trips = [
  { person: 'Alex Morgan', from: day(2), to: day(6), purpose: 'Conference' },
  { person: 'Alex Morgan', from: day(16), to: day(20), purpose: 'Holiday' },
  { person: 'Sam Taylor', from: day(4), to: day(11), purpose: 'Client visit' },
  { person: 'Jordan Lee', from: day(9), to: day(13), purpose: 'Conference' },
  { person: 'Jordan Lee', from: day(23), to: day(30), purpose: 'Holiday' },
  { person: 'Riley Chen', from: day(12), to: day(25), purpose: 'Client visit' },
]
const month = (m: number) => new Date(Date.UTC(2026, m, 1))
const occupancy = [62, 58, 66, 71, 78, 86, 91, 93, 80, 72, 64, 70].map((now, m) => ({
  month: month(m),
  now,
  before: [60, 61, 63, 74, 76, 82, 88, 95, 83, 70, 61, 66][m]!,
}))

const ctx: FamilyContext = {
  color: (c, i) => c ?? `var(--ui-chart-${(i % 8) + 1})`,
  formatValue: (v) => String(v),
  formatText: (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v)),
  t: chartMessages,
}

async function draw(chart: ChartConfig<any>, width = 480, motion = false) {
  const host = document.createElement('div')
  host.style.width = `${width}px`
  host.style.padding = '16px'
  host.style.background = 'var(--ui-bg)'
  document.body.append(host)
  render(() => h(Chart, { chart, motion, 'aria-label': 'Test chart' }), { container: host })
  await expect.poll(() => host.querySelector('svg[aria-roledescription="chart"]')).toBeTruthy()
  await nextTick()
  return host
}
const marks = (host: HTMLElement, sel: string) =>
  host.querySelectorAll(`.ui-chart-layer--marks ${sel}`).length

const waterfall = { type: 'waterfall', data: bridge, x: 'item', value: 'amount' } as const
const candles = {
  type: 'candlestick',
  data: prices,
  x: 'day',
  open: 'open',
  high: 'high',
  low: 'low',
  close: 'close',
} as const
const range = {
  type: 'range',
  data: trips,
  y: 'person',
  start: 'from',
  end: 'to',
  by: 'purpose',
} as const
const difference = {
  type: 'difference',
  data: occupancy,
  x: 'month',
  y: [
    { key: 'now', label: '2026' },
    { key: 'before', label: '2025' },
  ],
  format: (v: number) => `${v}%`,
} as const

// [name, chart, rect count, rule count, line count, legend items]
const cases = [
  ['waterfall', waterfall, 7, 6, 0, 3],
  ['candlestick', candles, 10, 10, 0, 0],
  ['range', range, 6, 0, 0, 3],
  ['difference', difference, 0, 0, 4, 2],
] as const

test.each(cases)('%s draws its marks and legend', async (_, chart, rects, rules, lines, legend) => {
  const host = await draw(chart as never)
  await expect.poll(() => marks(host, 'path.ui-chart-bar')).toBe(rects)
  expect(marks(host, 'line.ui-chart-rule')).toBe(rules)
  expect(marks(host, 'path.ui-chart-line')).toBe(lines)
  // Every mark has its shape.
  for (const el of host.querySelectorAll('.ui-chart-layer--marks path'))
    expect(el.getAttribute('d')).toMatch(/^M/)
  for (const el of host.querySelectorAll('.ui-chart-layer--marks line'))
    expect(Number(el.getAttribute('x1'))).toBeGreaterThan(0)
  expect(host.querySelectorAll('.ui-chart-legend-item')).toHaveLength(legend)
  host.remove()
})

test('a difference fills the gap between its lines', async () => {
  const host = await draw(difference as never)
  await expect.poll(() => marks(host, 'path.ui-chart-area')).toBeGreaterThan(1)
  host.remove()
})

test('a waterfall tooltip shows the change and the running total', () => {
  const steps = rangesFamilies.waterfall!.build(waterfall, ctx) as never as {
    marks: { data?: unknown }[]
  }
  expect(steps).toBeTruthy()
  const tip = rangesFamilies.waterfall!.tooltip!(
    [{ datum: { $name: 'Staff', kind: 'decrease', delta: -27800, end: 38400 } } as never],
    waterfall,
    ctx,
  )
  expect(tip).toMatchObject({ title: 'Staff' })
  expect(tip!.rows.map((r) => [r.label, r.formatted])).toEqual([
    ['Change', '-27800'],
    ['Running total', '38400'],
  ])
  const total = rangesFamilies.waterfall!.tooltip!(
    [{ datum: { $name: 'Total', kind: 'total', delta: 27200, end: 27200 } } as never],
    waterfall,
    ctx,
  )
  expect(total!.rows.map((r) => r.formatted)).toEqual(['27200'])
})

test('a waterfall steps with the keys and ends on a total; false leaves the total out', async () => {
  const host = await draw(waterfall as never)
  const svg = host.querySelector<SVGElement>('svg[aria-roledescription="chart"]')!
  svg.focus()
  await userEvent.keyboard('{ArrowRight}')
  await expect
    .poll(() => host.querySelector('.ui-chart-tooltip')?.textContent ?? '')
    .toMatch(/Restaurant.*Change.*\+12,600.*Running total.*60,800/s)
  expect(host.textContent).toContain('Total')
  host.remove()
  const none = await draw({ ...waterfall, total: false } as never)
  await expect.poll(() => marks(none, 'path.ui-chart-bar')).toBe(6)
  expect(none.querySelectorAll('.ui-chart-legend-item')).toHaveLength(2)
  none.remove()
  const named = await draw({ ...waterfall, total: 'Profit' } as never)
  await expect.poll(() => named.textContent).toContain('Profit')
  named.remove()
})

test('a candlestick tooltip lists open, high, low and close', async () => {
  const tip = rangesFamilies.candlestick!.tooltip!(
    [{ datum: { ...prices[2], $dir: 'down' } } as never],
    candles,
    ctx,
  )
  expect(tip).toMatchObject({ title: '2026-03-04' })
  expect(tip!.rows.map((r) => `${r.label} ${r.formatted}`)).toEqual([
    'Open 43.2',
    'High 43.9',
    'Low 42',
    'Close 42.4',
  ])
  expect(tip!.rows[0]!.color).toBe('danger')
  const host = await draw(candles as never)
  host.querySelector<SVGElement>('svg[aria-roledescription="chart"]')!.focus()
  await userEvent.keyboard('{ArrowRight}')
  await expect
    .poll(() => host.querySelector('.ui-chart-tooltip')?.textContent ?? '')
    .toMatch(/Open.*High.*Low.*Close/s)
  host.remove()
})

test('a range tooltip shows the start, the end and the days between', async () => {
  const tip = rangesFamilies.range!.tooltip!([{ datum: trips[2] } as never], range, ctx)
  expect(tip).toMatchObject({ title: 'Sam Taylor · Client visit' })
  expect(tip!.rows.map((r) => r.formatted)).toEqual(['2026-03-04', '2026-03-11', '7 days'])
  const plain = rangesFamilies.range!.tooltip!(
    [{ datum: { lane: 'A', a: 2, b: 9 } } as never],
    { type: 'range', data: [], y: 'lane', start: 'a', end: 'b' },
    ctx,
  )
  expect(plain!.rows.map((r) => r.formatted)).toEqual(['2', '9', '7'])
  const host = await draw(range as never)
  host.querySelector<SVGElement>('svg[aria-roledescription="chart"]')!.focus()
  await userEvent.keyboard('{ArrowRight}')
  await expect
    .poll(() => host.querySelector('.ui-chart-tooltip')?.textContent ?? '')
    .toMatch(/Start.*End.*Duration/s)
  host.remove()
})

test('a difference tooltip shows both values and the gap', async () => {
  const tip = rangesFamilies.difference!.tooltip!(
    [{ datum: { $row: occupancy[1] } } as never],
    difference,
    ctx,
  )
  expect(tip!.rows.map((r) => `${r.label} ${r.formatted}`)).toEqual([
    '2026 58',
    '2025 61',
    'Difference -3',
  ])
  // The gap takes the colour of the higher one.
  expect(tip!.rows[2]!.color).toBe('var(--ui-chart-2)')
  const host = await draw(difference as never)
  host.querySelector<SVGElement>('svg[aria-roledescription="chart"]')!.focus()
  await userEvent.keyboard('{ArrowRight}')
  await expect
    .poll(() => host.querySelector('.ui-chart-tooltip')?.textContent ?? '')
    .toMatch(/2026.*2025.*Difference/s)
  // A dot on each line at the focused month.
  expect(host.querySelectorAll('.ui-chart-focus circle')).toHaveLength(2)
  host.remove()
})

test('every word comes from the chart messages', () => {
  const t = {
    ...chartMessages,
    total: 'Summe',
    increase: 'Anstieg',
    decrease: 'Rückgang',
    change: 'Änderung',
    runningTotal: 'Laufende Summe',
    open: 'Eröffnung',
    high: 'Hoch',
    low: 'Tief',
    close: 'Schluss',
    start: 'Beginn',
    end: 'Ende',
    duration: 'Dauer',
    days: '{n} Tage',
    difference: 'Differenz',
  }
  const de = { ...ctx, t }
  const f = rangesFamilies
  expect(f.waterfall!.legend!(waterfall, de).map((i) => i.label)).toEqual([
    'Anstieg',
    'Rückgang',
    'Summe',
  ])
  const step = { $name: 'Staff', kind: 'decrease', delta: -1, end: 1 }
  expect(f.waterfall!.tooltip!([{ datum: step } as never], waterfall, de)!.rows[1]!.label).toBe(
    'Laufende Summe',
  )
  const candle = f.candlestick!.tooltip!(
    [{ datum: { ...prices[0], $dir: 'up' } } as never],
    candles,
    de,
  )
  expect(candle!.rows.map((r) => r.label)).toEqual(['Eröffnung', 'Hoch', 'Tief', 'Schluss'])
  const span = f.range!.tooltip!([{ datum: trips[0] } as never], range, de)
  expect(span!.rows.map((r) => `${r.label} ${r.formatted}`).slice(2)).toEqual(['Dauer 4 Tage'])
  expect(span!.rows[0]!.label).toBe('Beginn')
  const gap = f.difference!.tooltip!([{ datum: { $row: occupancy[0] } } as never], difference, de)
  expect(gap!.rows[2]!.label).toBe('Differenz')
})

test('candle bodies are tiles: every corner alike', async () => {
  expect(rangesFamilies.candlestick!.rects ?? 'tiles').toBe('tiles')
  expect(rangesFamilies.waterfall!.rects).toBe('bars')
})

// Screenshots for a design check: VITE_CHART_SHOTS=1 npx vitest run tests/chart-ranges.test.ts -t shoot
const shots = import.meta.env.VITE_CHART_SHOTS ? '__screenshots__/chart-ranges' : undefined
test.skipIf(!shots).each(cases)('shoot %s', async (name, chart) => {
  await page.viewport(720, 480)
  for (const theme of ['light', 'dark']) {
    document.documentElement.dataset.theme = theme
    const host = await draw(chart as never, 640)
    await new Promise((r) => setTimeout(r, 300))
    await page.screenshot({ path: `${shots}/${name}-${theme}.png`, element: host })
    host.querySelector<SVGElement>('svg[aria-roledescription="chart"]')!.focus()
    await userEvent.keyboard('{ArrowRight}{ArrowRight}')
    await new Promise((r) => setTimeout(r, 300))
    await page.screenshot({ path: `${shots}/${name}-${theme}-tip.png`, element: host })
    host.remove()
  }
  delete document.documentElement.dataset.theme
})
