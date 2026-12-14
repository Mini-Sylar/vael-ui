import '../src/style.css'
import { expect, test } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-vue'
import { h, nextTick } from 'vue'
import Chart from '../src/components/Chart/Chart.vue'
import type { ChartConfig } from '../src/components/Chart/Chart.vue'
import { distributionsFamilies } from '../src/components/Chart/types/distributions'
import type { FamilyContext } from '../src/components/Chart/types/family'
import { chartMessages } from '../src/messages'

// Seeded, so every run draws the same rows.
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const rand = random(7)
const normal = (mean: number, sd: number) =>
  mean + sd * Math.sqrt(-2 * Math.log(rand() || 1e-9)) * Math.cos(2 * Math.PI * rand())

// Nightly rates by room type, with a few outliers.
const rooms = [
  ...Array.from({ length: 60 }, () => ({ room: 'Single', rate: Math.round(normal(92, 12)) })),
  ...Array.from({ length: 60 }, () => ({ room: 'Double', rate: Math.round(normal(128, 16)) })),
  ...Array.from({ length: 40 }, () => ({ room: 'Suite', rate: Math.round(normal(215, 30)) })),
  { room: 'Single', rate: 160 },
  { room: 'Double', rate: 230 },
]
// Booking lead time against the nightly rate: last-minute city stays and early holiday ones.
const bookings = [
  ...Array.from({ length: 90 }, () => ({
    lead: Math.max(0, Math.round(normal(8, 5))),
    rate: Math.round(normal(140, 18)),
  })),
  ...Array.from({ length: 70 }, () => ({
    lead: Math.round(normal(60, 14)),
    rate: Math.round(normal(105, 14)),
  })),
]
const months = ['Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug']
const highs = months.flatMap((month, i) =>
  Array.from({ length: 30 }, () => ({
    month,
    high: Math.round(normal(11 + i * 3.4, 3) * 10) / 10,
  })),
)
const runners = ['18–29', '30–39', '40–49', '50+'].flatMap((age, i) =>
  Array.from({ length: 50 }, () => ({
    age,
    minutes: Math.round(normal(232 + i * 11, 22 + i * 3)),
  })),
)

async function draw(chart: ChartConfig<any>, width = 480, height?: number) {
  const host = document.createElement('div')
  host.style.width = `${width}px`
  host.style.padding = '16px'
  host.style.background = 'var(--ui-bg)'
  document.body.append(host)
  render(() => h(Chart, { chart, height, motion: false, 'aria-label': 'Distribution' }), {
    container: host,
  })
  await expect.poll(() => host.querySelector('svg[aria-roledescription="chart"]')).toBeTruthy()
  await nextTick()
  return host
}
const marks = (host: HTMLElement, sel: string) =>
  host.querySelectorAll(`.ui-chart-layer--marks ${sel}`)

const cases = [
  ['histogram', { type: 'histogram', data: bookings, value: 'rate' }],
  ['histogram-by', { type: 'histogram', data: rooms, value: 'rate', by: 'room', bins: 8 }],
  ['box', { type: 'box', data: rooms, value: 'rate', by: 'room' }],
  ['box-across', { type: 'box', data: rooms, value: 'rate', by: 'room', horizontal: true }],
  ['violin', { type: 'violin', data: runners, value: 'minutes', by: 'age' }],
  ['ridgeline', { type: 'ridgeline', data: highs, value: 'high', by: 'month' }],
  ['density', { type: 'density', data: bookings, x: 'lead', y: 'rate' }],
] as const

test.each(cases)('%s draws every mark with its shape', async (name, chart) => {
  const host = await draw(chart as never)
  const sel = name.startsWith('histogram') || name.startsWith('box') ? 'path.ui-chart-bar' : 'path'
  await expect.poll(() => marks(host, sel).length).toBeGreaterThan(0)
  for (const el of marks(host, 'path')) expect(el.getAttribute('d')).toMatch(/^M/)
  for (const el of marks(host, 'circle')) expect(Number(el.getAttribute('r'))).toBeGreaterThan(0)
  host.remove()
})

test('each type draws the marks it should', async () => {
  // A box per room, a violin per age group, an area per month, contour rings and every point.
  const box = await draw(cases[2][1] as never)
  expect(marks(box, 'path.ui-chart-bar')).toHaveLength(3)
  // Two outliers placed above, at least.
  expect(marks(box, 'circle').length).toBeGreaterThanOrEqual(2)
  box.remove()
  const violin = await draw(cases[4][1] as never)
  expect(marks(violin, 'path.ui-chart-area')).toHaveLength(4)
  violin.remove()
  const ridge = await draw(cases[5][1] as never)
  expect(marks(ridge, 'path.ui-chart-area')).toHaveLength(6)
  expect(marks(ridge, 'path.ui-chart-line')).toHaveLength(6)
  ridge.remove()
  const density = await draw(cases[6][1] as never)
  expect(marks(density, 'path.ui-chart-area').length).toBeGreaterThanOrEqual(3)
  expect(marks(density, 'circle')).toHaveLength(bookings.length)
  density.remove()
})

test('a histogram counts every row once', async () => {
  const host = await draw(cases[0][1] as never)
  const ctx = {
    color: (_: unknown, i: number) => `c${i}`,
    formatValue: String,
    formatText: String,
    t: chartMessages,
  }
  const h = distributionsFamilies.histogram!
  // Every bar's count from its tooltip adds back to the row count.
  const bars = marks(host, 'path.ui-chart-bar').length
  let total = 0
  for (let i = 0; i < 40; i++) {
    const tip = h.tooltip!([{ datum: { i } } as never], cases[0][1], ctx as FamilyContext)
    if (!tip || tip.title.includes('undefined')) break
    total += tip.rows.reduce((a, r) => a + r.value, 0)
  }
  expect(total).toBe(bookings.length)
  expect(bars).toBeGreaterThan(4)
  host.remove()
})

test.each([
  ['histogram-by', 3],
  ['box', 0],
  ['violin', 0],
  ['ridgeline', 0],
  ['histogram', 0],
  ['density', 0],
] as const)('%s legend has %i items', async (name, count) => {
  const host = await draw(cases.find((c) => c[0] === name)![1] as never)
  expect(host.querySelectorAll('.ui-chart-legend-item')).toHaveLength(count)
  host.remove()
})

const ctx: FamilyContext = {
  color: (_, i) => `var(--ui-chart-${i + 1})`,
  formatValue: (v) => `$${v}`,
  formatText: (v) => String(v),
  t: chartMessages,
}

test('tooltips name the bin, the summary and the point', () => {
  const f = distributionsFamilies
  const data = [1, 2, 3, 4, 5, 6, 7, 8, 9, 40].map((v) => ({ g: 'A', v }))
  const hist = f.histogram!.tooltip!(
    [{ datum: { i: 0 } } as never],
    { type: 'histogram', data, value: 'v', bins: 4 },
    ctx,
  )!
  expect(hist.title).toBe('$0 – $10')
  expect(hist.rows).toEqual([
    { label: 'Count', value: 9, formatted: '9', color: 'var(--ui-chart-1)' },
  ])
  // A stacked range lists only the groups with values in it.
  const split = f.histogram!.tooltip!(
    [{ datum: { i: 0 } } as never],
    { type: 'histogram', data: [...data, { g: 'B', v: 35 }], value: 'v', by: 'g', bins: 4 },
    ctx,
  )!
  expect(split.rows.map((r) => r.label)).toEqual(['A'])

  const box = f.box!.tooltip!(
    [{ datum: { kind: 'summary', category: 'A' } } as never],
    { type: 'box', data, value: 'v', by: 'g' },
    ctx,
  )!
  expect(box.title).toBe('A')
  expect(box.rows.map((r) => `${r.label} ${r.formatted}`)).toEqual([
    'Median $5.5',
    'Q1 $3.25',
    'Q3 $7.75',
    'Min $1',
    'Max $40',
    'n 10',
  ])
  const violin = f.violin!.tooltip!(
    [{ datum: { c: 'A' } } as never],
    { type: 'violin', data, value: 'v', by: 'g' },
    ctx,
  )!
  expect(violin.rows[0]!.formatted).toBe('$5.5')

  const ridge = f.ridgeline!.tooltip!(
    [{ datum: { c: 'A' } } as never],
    { type: 'ridgeline', data, value: 'v', by: 'g' },
    ctx,
  )!
  expect(ridge.title).toBe('A')
  expect(ridge.rows.map((r) => `${r.label} ${r.formatted}`)).toEqual(['Median $5.5', 'n 10'])

  const dens = f.density!.tooltip!(
    [{ xValue: 12, yValue: 140 } as never],
    { type: 'density', data: bookings, x: 'lead', y: 'rate' },
    ctx,
  )!
  expect(dens.rows.map((r) => `${r.label} ${r.formatted}`)).toEqual(['lead 12', 'rate $140'])
})

test.each(cases)('%s shows its tooltip from the keyboard', async (_, chart) => {
  const host = await draw(chart as never)
  host.querySelector<SVGElement>('svg[aria-roledescription="chart"]')!.focus()
  await userEvent.keyboard('{ArrowRight}')
  await expect
    .poll(() => host.querySelector('.ui-chart-tooltip.is-on')?.textContent?.trim() ?? '')
    .not.toBe('')
  host.remove()
})

test('horizontal boxes step by row from the keyboard', async () => {
  const host = await draw(cases[3][1] as never)
  host.querySelector<SVGElement>('svg[aria-roledescription="chart"]')!.focus()
  await userEvent.keyboard('{ArrowRight}')
  await expect
    .poll(() => host.querySelector('.ui-chart-tooltip.is-on')?.textContent ?? '')
    .toMatch(/Median/)
  const first = host.querySelector('.ui-chart-tooltip-title')!.textContent
  await userEvent.keyboard('{ArrowRight}')
  await expect
    .poll(() => host.querySelector('.ui-chart-tooltip-title')!.textContent)
    .not.toBe(first)
  host.remove()
})

// The docs demos' data, for the screenshots.
let seed = 3
const lcg = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const bell = (mean: number, sd: number) => mean + sd * (lcg() + lcg() + lcg() - 1.5) * 2
const usd = (v: number) => `$${Math.round(v)}`
const room = (name: string, count: number, mean: number, sd: number) =>
  Array.from({ length: count }, () => ({ room: name, rate: Math.round(bell(mean, sd)) }))
const means = [5, 6, 10, 14, 18, 22, 25, 24, 20, 15, 9, 6]
const year = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const demos = [
  [
    'demo-histogram',
    {
      type: 'histogram',
      value: 'rate',
      format: usd,
      data: Array.from({ length: 240 }, () => ({
        rate: Math.round(lcg() < 0.12 ? bell(240, 30) : bell(128, 22)),
      })),
    },
  ],
  [
    'demo-box',
    {
      type: 'box',
      value: 'rate',
      by: 'room',
      format: usd,
      data: [
        ...room('Single', 60, 92, 12),
        ...room('Double', 80, 128, 16),
        ...room('Family', 40, 164, 20),
        ...room('Suite', 30, 228, 28),
        { room: 'Single', rate: 158 },
        { room: 'Double', rate: 214 },
      ],
    },
  ],
  [
    'demo-violin',
    {
      type: 'violin',
      value: 'minutes',
      by: 'age',
      format: (v: number) => `${Math.round(v)} min`,
      data: ['18–29', '30–39', '40–49', '50+'].flatMap((age, i) =>
        Array.from({ length: 80 }, () => ({
          age,
          minutes: Math.round(
            lcg() < 0.25 ? bell(205 + i * 8, 12) : bell(245 + i * 12, 22 + i * 4),
          ),
        })),
      ),
    },
  ],
  [
    'demo-density',
    {
      type: 'density',
      x: 'lead',
      y: 'rate',
      format: usd,
      xFormat: (v: number) => `${v}d`,
      data: Array.from({ length: 260 }, () => {
        const early = lcg() < 0.45
        return {
          lead: Math.max(0, Math.round(early ? bell(62, 14) : bell(9, 6))),
          rate: Math.round(early ? bell(108, 14) : bell(142, 18)),
        }
      }),
    },
  ],
  [
    'demo-ridgeline',
    {
      type: 'ridgeline',
      value: 'high',
      by: 'month',
      format: (v: number) => `${v}°`,
      data: year.flatMap((month, i) =>
        Array.from({ length: 30 }, () => ({
          month,
          high: Math.round(bell(means[i]!, 3) * 10) / 10,
        })),
      ),
    },
  ],
] as const

// Screenshots for a design check: VITE_CHART_SHOTS=1 npx vitest run tests/chart-distributions.test.ts -t shoot
const shots = '__screenshots__/chart-distributions'
test.skipIf(!import.meta.env.VITE_CHART_SHOTS).each([...cases, ...demos])(
  'shoot %s',
  async (name, chart) => {
    await page.viewport(900, 700)
    for (const theme of ['light', 'dark']) {
      document.documentElement.dataset.theme = theme
      const host = await draw(chart as never, 640, name === 'demo-ridgeline' ? 320 : undefined)
      await new Promise((r) => setTimeout(r, 300))
      await page.screenshot({ path: `${shots}/${name}-${theme}.png`, element: host })
      host.querySelector<SVGElement>('svg[aria-roledescription="chart"]')!.focus()
      await userEvent.keyboard('{ArrowRight}{ArrowRight}')
      await new Promise((r) => setTimeout(r, 300))
      await page.screenshot({ path: `${shots}/${name}-${theme}-tip.png`, element: host })
      host.remove()
    }
    delete document.documentElement.dataset.theme
  },
)
