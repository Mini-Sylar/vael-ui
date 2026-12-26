import '../src/style.css'
import { expect, test } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-vue'
import { h, nextTick, shallowRef } from 'vue'
import Chart from '../src/components/Chart/Chart.vue'
import type { ChartConfig } from '../src/components/Chart/Chart.vue'
import { hierarchiesFamilies } from '../src/components/Chart/types/hierarchies'
import type { FamilyContext } from '../src/components/Chart/types/family'
import { chartMessages } from '../src/messages'

const trips = [
  { region: 'Europe', country: 'France', guests: 420 },
  { region: 'Europe', country: 'Italy', guests: 310 },
  { region: 'Europe', country: 'Spain', guests: 260 },
  { region: 'Asia', country: 'Japan', guests: 380 },
  { region: 'Asia', country: 'Thailand', guests: 150 },
  { region: 'Americas', country: 'Mexico', guests: 210 },
  { region: 'Americas', country: 'Canada', guests: 90 },
]
const channels = [
  { channel: 'Direct', bookings: 46 },
  { channel: 'Travel agents', bookings: 28 },
  { channel: 'Online partners', bookings: 19 },
  { channel: 'Corporate', bookings: 7 },
]
const stages = [
  { stage: 'Searched', people: 12000 },
  { stage: 'Viewed room', people: 6800 },
  { stage: 'Started booking', people: 2900 },
  { stage: 'Paid', people: 1650 },
]

const ctx: FamilyContext = {
  color: (c, i) => c ?? `var(--ui-chart-${(i % 8) + 1})`,
  formatValue: (v) => String(v),
  formatText: (v) => String(v),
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

const cases = [
  [
    'treemap',
    { type: 'treemap', data: trips, path: ['region', 'country'], value: 'guests' },
    'path.ui-chart-bar',
    7,
    3,
  ],
  [
    'sunburst',
    { type: 'sunburst', data: trips, path: ['region', 'country'], value: 'guests' },
    'path.ui-chart-area',
    10,
    3,
  ],
  [
    'waffle',
    { type: 'waffle', data: channels, name: 'channel', value: 'bookings' },
    'path.ui-chart-bar',
    100,
    4,
  ],
  [
    'funnel',
    { type: 'funnel', data: stages, name: 'stage', value: 'people' },
    'path.ui-chart-bar',
    4,
    0,
  ],
] as const

test.each(cases)('%s draws its marks and legend', async (_, chart, sel, count, legend) => {
  const host = await draw(chart as never)
  await expect.poll(() => marks(host, sel)).toBe(count)
  for (const el of host.querySelectorAll(`.ui-chart-layer--marks ${sel}`))
    expect(el.getAttribute('d')).toMatch(/^M/)
  expect(host.querySelectorAll('.ui-chart-legend-item')).toHaveLength(legend)
  host.remove()
})

test('a treemap colours children as steps of their group and labels the tiles that fit', async () => {
  const host = await draw(
    { type: 'treemap', data: trips, path: ['region', 'country'], value: 'guests' },
    640,
  )
  await expect.poll(() => marks(host, 'path.ui-chart-bar')).toBe(7)
  const fills = [...host.querySelectorAll('.ui-chart-layer--marks path.ui-chart-bar')].map(
    (el) => (el as SVGPathElement).getAttribute('fill') ?? '',
  )
  expect(fills.filter((f) => f.includes('--ui-chart-1'))).toHaveLength(3)
  expect(new Set(fills).size).toBe(7)
  const labels = [...host.querySelectorAll('.ui-chart-layer--marks text')].map((t) =>
    t.textContent?.trim(),
  )
  expect(labels).toContain('France')
  host.remove()
})

test('rows edited or pushed in place redraw when a new chart object comes', async () => {
  const data = trips.map((r) => ({ ...r }))
  const chart = shallowRef<ChartConfig<any>>({
    type: 'treemap',
    data,
    path: ['region', 'country'],
    value: 'guests',
  })
  const host = document.createElement('div')
  host.style.width = '480px'
  document.body.append(host)
  render(() => h(Chart, { chart: chart.value, motion: false, 'aria-label': 'Test chart' }), {
    container: host,
  })
  await expect.poll(() => marks(host, 'path.ui-chart-bar')).toBe(7)
  const c = chart.value as never
  expect(
    hierarchiesFamilies.treemap!.tooltip!([{ datum: { id: '/r/Europe/Italy' } } as never], c, ctx),
  ).toMatchObject({ rows: [{ formatted: '310' }, {}] })
  data[1]!.guests = 999
  data.push({ region: 'Asia', country: 'Vietnam', guests: 70 })
  chart.value = { ...chart.value }
  await expect.poll(() => marks(host, 'path.ui-chart-bar')).toBe(8)
  expect(
    hierarchiesFamilies.treemap!.tooltip!([{ datum: { id: '/r/Europe/Italy' } } as never], c, ctx),
  ).toMatchObject({ rows: [{ formatted: '999' }, {}] })
  expect(hierarchiesFamilies.treemap!.legend!(c, ctx)).toHaveLength(3)
  host.remove()
})

test('a single path key makes each row its own group', async () => {
  const host = await draw({ type: 'treemap', data: trips, path: 'country', value: 'guests' })
  await expect.poll(() => marks(host, 'path.ui-chart-bar')).toBe(7)
  expect(host.querySelectorAll('.ui-chart-legend-item')).toHaveLength(7)
  host.remove()
})

test('treemap and sunburst tooltips show the path, the value and the share of the parent', async () => {
  const c = { type: 'treemap', data: trips, path: ['region', 'country'], value: 'guests' } as const
  const leaf = hierarchiesFamilies.treemap!.tooltip!(
    [{ datum: { id: '/r/Europe/Italy' } } as never],
    c,
    ctx,
  )
  expect(leaf).toMatchObject({ title: 'Europe / Italy' })
  expect(leaf!.rows.map((r) => r.formatted)).toEqual(['310', '31.3%'])
  const ring = hierarchiesFamilies.sunburst!.tooltip!(
    [{ datum: { id: '/r/Asia' } } as never],
    { ...c, type: 'sunburst' },
    ctx,
  )
  expect(ring).toMatchObject({ title: 'Asia' })
  expect(ring!.rows.map((r) => r.formatted)).toEqual(['530', '29.1%'])
})

test('the treemap tooltip shows on the keyboard', async () => {
  const host = await draw({
    type: 'treemap',
    data: trips,
    path: ['region', 'country'],
    value: 'guests',
  })
  await expect.poll(() => marks(host, 'path.ui-chart-bar')).toBe(7)
  host.querySelector<SVGElement>('svg[aria-roledescription="chart"]')!.focus()
  await userEvent.keyboard('{ArrowRight}')
  await expect
    .poll(() => host.querySelector('.ui-chart-tooltip')?.textContent ?? '')
    .toMatch(/ \/ .*Value.*Share of parent/s)
  host.remove()
})

test('a waffle tooltip shows the value and share; per sets the square', async () => {
  const c = { type: 'waffle', data: channels, name: 'channel', value: 'bookings' } as const
  const tip = hierarchiesFamilies.waffle!.tooltip!(
    [{ datum: { $key: '1', $name: 'Travel agents', $value: 28, $i: 1 } } as never],
    c,
    ctx,
  )
  expect(tip).toMatchObject({ title: 'Travel agents' })
  expect(tip!.rows.map((r) => r.formatted)).toEqual(['28', '28%'])
  const host = await draw({ ...c, per: 2 })
  await expect.poll(() => marks(host, 'path.ui-chart-bar')).toBe(50)
  host.remove()
})

test('a funnel tooltip shows the share of the previous and the first stage', async () => {
  const c = { type: 'funnel', data: stages, name: 'stage', value: 'people' } as const
  const tip = hierarchiesFamilies.funnel!.tooltip!([{ datum: { $key: '2' } } as never], c, ctx)
  expect(tip).toMatchObject({ title: 'Started booking' })
  expect(tip!.rows.map((r) => r.formatted)).toEqual(['2900', '42.6%', '24.2%'])
  const host = await draw(c)
  const text = [...host.querySelectorAll('.ui-chart-layer--marks text')].map((t) => t.textContent)
  expect(text.join(' ')).toContain('56.9%')
  host.querySelector<SVGElement>('svg[aria-roledescription="chart"]')!.focus()
  await userEvent.keyboard('{ArrowDown}')
  await expect
    .poll(() => host.querySelector('.ui-chart-tooltip')?.textContent ?? '')
    .toMatch(/Of previous.*Of first/s)
  host.remove()
})

// The docs demos' data, for the screenshots.
const guests = [
  ...[
    ['France', 420],
    ['Italy', 310],
    ['Spain', 260],
    ['Portugal', 120],
  ].map(([c, g]) => ({ region: 'Europe', country: c, guests: g })),
  ...[
    ['Japan', 380],
    ['Thailand', 150],
    ['Vietnam', 70],
  ].map(([c, g]) => ({ region: 'Asia', country: c, guests: g })),
  ...[
    ['Mexico', 210],
    ['Canada', 90],
    ['Brazil', 60],
  ].map(([c, g]) => ({ region: 'Americas', country: c, guests: g })),
]
const sales = [
  ['Clothing', 'Jackets', 48200],
  ['Clothing', 'Knitwear', 31500],
  ['Clothing', 'Shirts', 22800],
  ['Footwear', 'Boots', 36400],
  ['Footwear', 'Trainers', 27900],
  ['Home', 'Bedding', 19600],
  ['Home', 'Kitchen', 14300],
  ['Home', 'Lighting', 8700],
].map(([department, category, revenue]) => ({ department, category, revenue }))
const usd = new Intl.NumberFormat('en', { style: 'currency', currency: 'USD', notation: 'compact' })
const demos = [
  ['treemap', { type: 'treemap', data: guests, path: ['region', 'country'], value: 'guests' }],
  [
    'sunburst',
    {
      type: 'sunburst',
      data: sales,
      path: ['department', 'category'],
      value: 'revenue',
      format: (v: number) => usd.format(v),
    },
  ],
  [
    'waffle',
    {
      type: 'waffle',
      data: [
        ['Direct', 1150],
        ['Travel agents', 700],
        ['Online partners', 475],
        ['Corporate', 175],
      ].map(([channel, bookings]) => ({ channel, bookings })),
      name: 'channel',
      value: 'bookings',
    },
  ],
  [
    'funnel',
    {
      type: 'funnel',
      data: [
        ['Searched dates', 12400],
        ['Viewed a room', 6900],
        ['Started booking', 2950],
        ['Paid', 1680],
      ].map(([step, people]) => ({ step, people })),
      name: 'step',
      value: 'people',
    },
  ],
] as const

// Screenshots for a design check: VITE_CHART_SHOTS=1 npx vitest run tests/chart-hierarchies.test.ts -t shoot
const shots = import.meta.env.VITE_CHART_SHOTS ? '__screenshots__/chart-hierarchies' : undefined
test.skipIf(!shots).each(demos)('shoot %s', async (name, chart) => {
  await page.viewport(760, 900)
  for (const theme of ['light', 'dark']) {
    document.documentElement.dataset.theme = theme
    const host = await draw(chart as never, 640)
    await new Promise((r) => setTimeout(r, 300))
    await page.screenshot({ path: `${shots}/${name}-${theme}.png`, element: host })
    host.querySelector<SVGElement>('svg[aria-roledescription="chart"]')!.focus()
    await userEvent.keyboard(name === 'funnel' ? '{ArrowDown}' : '{ArrowRight}')
    await new Promise((r) => setTimeout(r, 300))
    await page.screenshot({ path: `${shots}/${name}-${theme}-tip.png`, element: host })
    host.remove()
  }
  delete document.documentElement.dataset.theme
})
