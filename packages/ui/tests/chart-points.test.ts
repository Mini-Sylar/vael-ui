import '../src/style.css'
import { expect, test } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-vue'
import { h, nextTick } from 'vue'
import Chart from '../src/components/Chart/Chart.vue'
import { pointsFamilies } from '../src/components/Chart/types/points'
import type { FamilyContext } from '../src/components/Chart/types/family'
import { chartMessages } from '../src/messages'

// Hotel guests: stay length against spend, by room type.
const guests = [
  { nights: 1, spend: 180, party: 1, room: 'Double' },
  { nights: 2, spend: 340, party: 2, room: 'Double' },
  { nights: 3, spend: 470, party: 2, room: 'Double' },
  { nights: 5, spend: 760, party: 3, room: 'Double' },
  { nights: 2, spend: 620, party: 2, room: 'Suite' },
  { nights: 4, spend: 1180, party: 4, room: 'Suite' },
  { nights: 6, spend: 1650, party: 3, room: 'Suite' },
  { nights: 7, spend: 2010, party: 5, room: 'Suite' },
]
const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const hours = ['6am', '9am', 'Noon', '3pm', '6pm', '9pm']
const checkins = days.flatMap((day, d) =>
  hours.map((hour, k) => ({
    day,
    hour,
    guests: Math.round(4 + ((d * 7 + k * 13) % 23) + (d > 3 ? 9 : 0)),
  })),
)
// Deterministic spread: taxi rides, distance against fare.
let seed = 7
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
const rides = Array.from({ length: 600 }, () => {
  const km = Math.abs(2 + rand() * 6 + (rand() - 0.5) * 6 + (rand() < 0.2 ? rand() * 14 : 0))
  return {
    km: Math.round(km * 10) / 10,
    fare: Math.round((3 + km * 1.9 + (rand() - 0.5) * 6) * 10) / 10,
  }
})

const charts = {
  scatter: { type: 'scatter', data: guests, x: 'nights', y: 'spend', by: 'room', trend: true },
  bubble: { type: 'scatter', data: guests, x: 'nights', y: 'spend', size: 'party', by: 'room' },
  heatmap: { type: 'heatmap', data: checkins, x: 'day', y: 'hour', value: 'guests' },
  hexbin: { type: 'hexbin', data: rides, x: 'km', y: 'fare' },
} as const

async function draw(chart: object, width = 480, motion = false) {
  const host = document.createElement('div')
  host.style.width = `${width}px`
  host.style.padding = '16px'
  host.style.background = 'var(--ui-surface)'
  document.body.append(host)
  render(() => h(Chart, { chart: chart as never, motion, 'aria-label': 'Points' }), {
    container: host,
  })
  await expect.poll(() => host.querySelector('svg[aria-roledescription="chart"]')).toBeTruthy()
  await nextTick()
  return host
}
const marks = (host: HTMLElement, sel: string) =>
  host.querySelectorAll(`.ui-chart-layer--marks ${sel}`)

test('scatter draws a dot per row and a trend per group', async () => {
  const host = await draw(charts.scatter)
  await expect.poll(() => marks(host, 'circle.ui-chart-dot').length).toBe(8)
  for (const el of marks(host, 'circle.ui-chart-dot'))
    expect(Number(el.getAttribute('r'))).toBeGreaterThan(0)
  expect(marks(host, 'path.ui-chart-line')).toHaveLength(2)
  for (const el of marks(host, 'path.ui-chart-line')) expect(el.getAttribute('d')).toMatch(/^M/)
  expect(host.querySelectorAll('.ui-chart-legend-item')).toHaveLength(2)
  host.remove()
})

test('bubble radius grows with the square root of size', async () => {
  const host = await draw(charts.bubble)
  await expect.poll(() => marks(host, 'circle.ui-chart-dot').length).toBe(8)
  const r = [...marks(host, 'circle.ui-chart-dot')].map((el) => Number(el.getAttribute('r')))
  expect(Math.max(...r)).toBeCloseTo(18, 0)
  expect(Math.min(...r)).toBeCloseTo(3 + 15 * Math.sqrt(1 / 5), 0)
  host.remove()
})

test('scatter with no `by` has no legend', async () => {
  const host = await draw({ type: 'scatter', data: guests, x: 'nights', y: 'spend' })
  await expect.poll(() => marks(host, 'circle.ui-chart-dot').length).toBe(8)
  expect(host.querySelector('.ui-chart-legend')).toBeNull()
  host.remove()
})

test('heatmap draws a tile per cell and a ramp legend', async () => {
  const host = await draw(charts.heatmap)
  await expect.poll(() => marks(host, 'path.ui-chart-bar').length).toBe(42)
  for (const el of marks(host, 'path.ui-chart-bar')) expect(el.getAttribute('d')).toMatch(/^M/)
  expect(host.querySelectorAll('.ui-chart-legend-item')).toHaveLength(6)
  host.remove()
})

test('hexbin draws hexagons that hold every point', async () => {
  const host = await draw(charts.hexbin)
  await expect.poll(() => marks(host, 'path.ui-chart-area').length).toBeGreaterThan(10)
  for (const el of marks(host, 'path.ui-chart-area')) expect(el.getAttribute('d')).toMatch(/^M.*Z$/)
  expect(host.querySelector('.ui-chart-legend')).toBeNull()
  host.remove()
})

test('a focused heatmap tile stays and the others fade', async () => {
  const host = await draw(charts.heatmap)
  await expect.poll(() => marks(host, 'path.ui-chart-bar').length).toBe(42)
  host.querySelector<SVGElement>('svg[aria-roledescription="chart"]')!.focus()
  await userEvent.keyboard('{ArrowRight}')
  await expect.poll(() => marks(host, 'path.is-focus').length).toBe(1)
  expect(marks(host, 'path.is-dim')).toHaveLength(41)
  // One row with a label: the tooltip names the value key.
  expect(host.querySelector('.ui-chart-tooltip')!.textContent).toMatch(/guests/)
  host.remove()
})

test('hexbin keeps the edge hexagons inside the plot', async () => {
  const host = await draw(charts.hexbin)
  await expect.poll(() => marks(host, 'path.ui-chart-area').length).toBeGreaterThan(10)
  const svg = host.querySelector<SVGSVGElement>('svg[aria-roledescription="chart"]')!
  const frame = svg.getBoundingClientRect()
  for (const el of marks(host, 'path.ui-chart-area')) {
    const b = el.getBoundingClientRect()
    expect(b.left).toBeGreaterThanOrEqual(frame.left)
    expect(b.right).toBeLessThanOrEqual(frame.right)
    expect(b.top).toBeGreaterThanOrEqual(frame.top)
    expect(b.bottom).toBeLessThanOrEqual(frame.bottom)
  }
  host.remove()
})

const ctx: FamilyContext = {
  color: (c, i) => c ?? `var(--ui-chart-${i + 1})`,
  formatValue: (v) => `$${v}`,
  formatText: (v) => String(v),
  t: chartMessages,
}

test('tooltips name the keys and format the values', () => {
  const sc = pointsFamilies.scatter!
  const p = {
    key: 'k',
    color: 'red',
    datum: { $x: 4, $y: 1180, $s: 4, $g: 'Suite', $row: guests[5] },
  } as never
  expect(sc.tooltip!([p], charts.bubble, ctx)).toEqual({
    title: 'Suite',
    rows: [
      { label: 'nights', value: 4, formatted: '4', color: 'red' },
      { label: 'spend', value: 1180, formatted: '$1180', color: 'red' },
      { label: 'party', value: 4, formatted: '4', color: 'red' },
    ],
  })
  const plain = sc.tooltip!([p], { ...charts.scatter, by: undefined }, ctx)
  expect(plain?.title).toBe('4')

  const hm = pointsFamilies.heatmap!
  const tip = hm.tooltip!(
    [
      {
        datum: {
          $x: 'Fri',
          $y: '6pm',
          $v: 30,
          $step: 5,
          $row: { day: 'Fri', hour: '6pm', guests: 30 },
        },
      } as never,
    ],
    charts.heatmap,
    ctx,
  )
  expect(tip?.title).toBe('Fri · 6pm')
  expect(tip?.rows).toHaveLength(1)
  expect(tip?.rows[0]!.formatted).toBe('$30')

  const hx = pointsFamilies.hexbin!
  const bin = hx.tooltip!(
    [{ color: 'blue', datum: { x: 3, y: 9, count: 12 } } as never],
    charts.hexbin,
    ctx,
  )
  expect(bin?.rows[0]).toMatchObject({ label: 'Count', value: 12, formatted: '12' })
  const fr = { ...ctx, t: { ...chartMessages, count: 'Anzahl' } }
  expect(
    hx.tooltip!([{ color: 'blue', datum: { x: 3, y: 9, count: 12 } } as never], charts.hexbin, fr)
      ?.rows[0]!.label,
  ).toBe('Anzahl')
})

test('the arrow keys open the scatter tooltip', async () => {
  const host = await draw(charts.scatter)
  await expect.poll(() => marks(host, 'circle.ui-chart-dot').length).toBe(8)
  host.querySelector<SVGElement>('svg[aria-roledescription="chart"]')!.focus()
  await userEvent.keyboard('{ArrowRight}')
  await expect.poll(() => host.querySelector('.ui-chart-tooltip.is-on')).toBeTruthy()
  const text = host.querySelector('.ui-chart-tooltip')!.textContent!
  expect(text).toMatch(/nights/)
  expect(text).toMatch(/spend/)
  host.remove()
})

// Screenshots for a designer's look: VITE_CHART_SHOTS=1 npx vitest run tests/chart-points.test.ts -t shoot
const SHOTS = '__screenshots__/chart-points'
test.skipIf(!import.meta.env.VITE_CHART_SHOTS)('shoot', async () => {
  await page.viewport(760, 900)
  for (const theme of ['light', 'dark'])
    for (const [name, chart] of Object.entries(charts)) {
      document.documentElement.dataset.theme = theme
      const host = await draw(chart, 640)
      await new Promise((r) => setTimeout(r, 400))
      await page.screenshot({ path: `${SHOTS}/${name}-${theme}.png`, element: host })
      host.querySelector<SVGElement>('svg[aria-roledescription="chart"]')!.focus()
      await userEvent.keyboard('{ArrowRight}')
      await new Promise((r) => setTimeout(r, 400))
      await page.screenshot({ path: `${SHOTS}/${name}-tip-${theme}.png`, element: host })
      host.remove()
    }
  delete document.documentElement.dataset.theme
})
