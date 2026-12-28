import '../src/style.css'
import { expect, test } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-vue'
import { h, nextTick } from 'vue'
import Chart from '../src/components/Chart/Chart.vue'
import type { ChartConfig } from '../src/components/Chart/Chart.vue'
import { radialFamilies } from '../src/components/Chart/types/radial'
import type { FamilyContext } from '../src/components/Chart/types/family'
import { chartMessages } from '../src/messages'

const skills = [
  { skill: 'Speed', alex: 82, sam: 64 },
  { skill: 'Stamina', alex: 70, sam: 88 },
  { skill: 'Passing', alex: 91, sam: 75 },
  { skill: 'Defence', alex: 55, sam: 80 },
  { skill: 'Shooting', alex: 77, sam: 60 },
]
const goals = [
  { name: 'Running', km: 42, target: 60 },
  { name: 'Cycling', km: 118, target: 150 },
  { name: 'Swimming', km: 6, target: 10 },
]
const months = [
  { month: 'Jan', stays: 120 },
  { month: 'Feb', stays: 95 },
  { month: 'Mar', stays: 160 },
  { month: 'Apr', stays: 210 },
]
const occupancy = [{ hotel: 'Harbour View', rate: 78 }]

const radar = {
  type: 'radar',
  data: skills,
  name: 'skill',
  y: [
    { key: 'alex', label: 'Alex Morgan' },
    { key: 'sam', label: 'Sam Taylor' },
  ],
}
const radialBar = { type: 'radialBar', data: goals, name: 'name', value: 'km', max: 'target' }
const rose = { type: 'rose', data: months, name: 'month', value: 'stays' }
const gauge = {
  type: 'gauge',
  data: occupancy,
  name: 'hotel',
  value: 'rate',
  max: 100,
  format: (v: number) => `${v}%`,
}

async function draw(chart: unknown, width = 480, motion = false) {
  const host = document.createElement('div')
  host.style.width = `${width}px`
  host.style.padding = '16px'
  host.style.background = 'var(--ui-bg)'
  document.body.append(host)
  render(() => h(Chart, { chart: chart as ChartConfig<any>, motion, 'aria-label': 'Radial' }), {
    container: host,
  })
  await expect.poll(() => host.querySelector('svg[aria-roledescription="chart"]')).toBeTruthy()
  await nextTick()
  return host
}
const marks = (host: HTMLElement, sel: string) => [
  ...host.querySelectorAll(`.ui-chart-layer--marks ${sel}`),
]

test.each([
  ['radar', radar, 'path.ui-chart-area', 2, 2],
  ['radialBar', radialBar, 'path.ui-chart-area', 6, 0],
  ['rose', rose, 'path.ui-chart-area', 4, 0],
  ['gauge', gauge, 'path.ui-chart-area', 2, 0],
  ['radar, one series', { ...radar, y: 'alex' }, 'path.ui-chart-area', 1, 0],
] as const)('%s draws its marks', async (_, chart, sel, count, legend) => {
  const host = await draw(chart)
  await expect.poll(() => marks(host, sel).length).toBe(count)
  // Every mark has its shape.
  for (const el of marks(host, sel)) expect(el.getAttribute('d')).toMatch(/^M[\d.-]/)
  expect(host.querySelectorAll('.ui-chart-legend-item')).toHaveLength(legend)
  host.remove()
})

const layer = (host: HTMLElement, role: string, sel: string) => [
  ...host.querySelectorAll(`.ui-chart-layer--${role} ${sel}`),
]

test('radar draws a dot per spoke and series, outlines, and its grid behind the marks', async () => {
  const host = await draw(radar)
  await expect.poll(() => marks(host, 'circle').length).toBe(10)
  const lines = marks(host, 'path.ui-chart-line') as SVGPathElement[]
  expect(lines.length).toBeGreaterThanOrEqual(2)
  expect(Number.parseFloat(lines[0]!.style.strokeWidth)).toBe(2)
  // A light wash under a 2px outline.
  const area = marks(host, 'path.ui-chart-area')[0] as SVGPathElement
  expect(Number(area.style.fillOpacity)).toBeCloseTo(0.15)
  expect(area.style.stroke).toBe('none')
  // Rings and spokes in the grid layer, spoke names in the axes layer.
  expect(layer(host, 'grid', 'line').length).toBe(skills.length)
  expect(layer(host, 'grid', 'path').length).toBeGreaterThanOrEqual(4)
  const names = layer(host, 'axes', 'text').map((t) => t.textContent?.trim())
  expect(names).toEqual(skills.map((s) => s.skill))
  expect(marks(host, 'text')).toHaveLength(0)
  host.remove()
})

test('radar keeps a focus dot on the focused vertex', async () => {
  const host = await draw(radar)
  host.querySelector<SVGElement>('svg')!.focus()
  await userEvent.keyboard('{ArrowRight}')
  await expect.poll(() => host.querySelectorAll('.ui-chart-focus circle').length).toBe(2)
  host.remove()
})

test('rose petals share one hue, deeper for larger values', async () => {
  const host = await draw(rose)
  await expect.poll(() => marks(host, 'path.ui-chart-area').length).toBe(4)
  const fills = marks(host, 'path.ui-chart-area').map(
    (p) => (p as SVGPathElement).getAttribute('fill') ?? '',
  )
  for (const f of fills) expect(f).toContain('--ui-chart-1')
  // Apr (210) is the largest: full strength.
  expect(fills[3]).toContain('100%')
  // Each wedge is named round the edge, in the axes layer.
  const names = layer(host, 'axes', 'text').map((t) => t.textContent?.trim())
  expect(names).toEqual(months.map((m) => m.month))
  host.remove()
})

test('radial bars fade the other rings while one is focused', async () => {
  const host = await draw(radialBar)
  host.querySelector<SVGElement>('svg')!.focus()
  await userEvent.keyboard('{ArrowRight}')
  await expect.poll(() => marks(host, 'path.is-focus').length).toBe(1)
  expect(marks(host, 'path.is-dim')).toHaveLength(goals.length - 1)
  host.remove()
})

test('gauge writes its reading in the centre; radial bars name their rings', async () => {
  const g = await draw(gauge)
  const texts = marks(g, 'text').map((t) => t.textContent?.trim())
  expect(texts).toEqual(expect.arrayContaining(['78%', 'Harbour View']))
  g.remove()
  const r = await draw(radialBar)
  expect(marks(r, 'text').map((t) => t.textContent?.trim())).toEqual(goals.map((x) => x.name))
  r.remove()
})

test('every type plays its entrance and settles', async () => {
  for (const chart of [radar, radialBar, rose, gauge]) {
    const host = await draw(chart, 480, true)
    await expect.poll(() => marks(host, 'path.ui-chart-area').length).toBeGreaterThan(0)
    await new Promise((r) => setTimeout(r, 1200))
    for (const el of marks(host, 'path')) expect(el.getAttribute('d')).toMatch(/^M/)
    for (const el of marks(host, 'path.ui-chart-area'))
      expect(Number(getComputedStyle(el).opacity)).toBeGreaterThan(0.9)
    host.remove()
  }
})

// Chart's helpers, as Chart hands them to a family.
const ctx: FamilyContext = {
  color: (c, i) => c ?? `var(--ui-chart-${(i % 8) + 1})`,
  formatValue: (v) => String(v),
  formatText: (v) => String(v),
  t: chartMessages,
}
const point = (datum: unknown) => ({ datum }) as never

test('tooltips take their words from the chart messages', () => {
  const t = { ...chartMessages, value: 'Wert', max: 'Maximum', share: 'Anteil' }
  const rb = radialFamilies.radialBar!
  const arc = { $name: 'Cycling', $i: 1, $v: 118, $top: 150, $f: 118 / 150 }
  const tip = rb.tooltip!([point(arc)], radialBar, { ...ctx, t })!
  expect(tip.rows.map((r) => r.label)).toEqual(['Wert', 'Maximum', 'Anteil'])
})

test('tooltips', () => {
  const { radar: ra, radialBar: rb, rose: ro, gauge: ga } = radialFamilies
  const vs = [
    { $name: 'Speed', $series: 'Sam Taylor', $si: 1, $raw: 64 },
    { $name: 'Speed', $series: 'Alex Morgan', $si: 0, $raw: 82 },
  ]
  expect(ra!.tooltip!(vs.map(point), radar, ctx)).toEqual({
    title: 'Speed',
    rows: [
      { label: 'Alex Morgan', value: 82, formatted: '82', color: 'var(--ui-chart-1)' },
      { label: 'Sam Taylor', value: 64, formatted: '64', color: 'var(--ui-chart-2)' },
    ],
  })
  const arc = { $name: 'Cycling', $i: 1, $v: 118, $top: 150, $f: 118 / 150 }
  expect(rb!.tooltip!([point(arc)], radialBar, ctx)).toMatchObject({
    title: 'Cycling',
    rows: [
      { label: 'Value', formatted: '118' },
      { label: 'Max', formatted: '150' },
      { label: 'Share', formatted: '79%' },
    ],
  })
  expect(
    ga!.tooltip!([point({ ...arc, $name: 'Harbour View', $v: 78, $top: 100 })], gauge, ctx),
  ).toEqual({
    title: 'Harbour View',
    rows: [
      { label: 'Value', value: 78, formatted: '78', color: 'var(--ui-chart-2)' },
      { label: 'Max', value: 100, formatted: '100', color: 'var(--ui-chart-2)' },
    ],
  })
  expect(
    ro!.tooltip!([point({ $name: 'Mar', $i: 2, $v: 160, $r: Math.sqrt(160) })], rose, ctx),
  ).toMatchObject({
    title: 'Mar',
    rows: [{ label: 'Value', value: 160, formatted: '160' }],
  })
})

test('the arrow keys focus a mark and fill the tooltip', async () => {
  for (const [chart, title] of [
    [radar, /(Speed|Stamina|Passing|Defence|Shooting)Alex Morgan\d+Sam Taylor\d+/],
    [radialBar, /(Running|Cycling|Swimming)Value\d+Max\d+Share\d+%/],
    [rose, /(Jan|Feb|Mar|Apr)Value\d+/],
    [gauge, /Harbour ViewValue78%Max100%/],
  ] as const) {
    const host = await draw(chart)
    host.querySelector<SVGElement>('svg')!.focus()
    await userEvent.keyboard('{ArrowRight}')
    await expect
      .poll(() => host.querySelector('.ui-chart-tooltip.is-on')?.textContent ?? '')
      .toMatch(title)
    host.remove()
  }
})

test('rose sizes wedges by area: the radius follows the square root', async () => {
  const host = await draw(rose)
  await expect.poll(() => marks(host, 'path.ui-chart-area').length).toBe(4)
  // Four quarter wedges: each one's box is its radius square.
  const [jan, , , apr] = marks(host, 'path.ui-chart-area').map((p) =>
    (p as SVGPathElement).getBBox(),
  )
  expect(apr!.width / jan!.width).toBeCloseTo(Math.sqrt(210 / 120), 1)
  host.remove()
})

// Screenshots, light and dark: VITE_CHART_SHOTS=1 npx vitest run tests/chart-radial.test.ts -t screenshots
const OUT = '__screenshots__/chart-radial'
test.skipIf(!import.meta.env.VITE_CHART_SHOTS)('screenshots', async () => {
  const many = {
    ...gauge,
    data: [
      { hotel: 'Harbour View', rate: 78 },
      { hotel: 'Old Town', rate: 64 },
      { hotel: 'Airport', rate: 41 },
    ],
  }
  await page.viewport(800, 600)
  document.body.style.fontFamily = 'system-ui, sans-serif'
  const year = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const stays = [120, 95, 160, 210, 260, 340, 420, 410, 300, 220, 140, 180]
  const roseYear = { ...rose, data: year.map((month, i) => ({ month, stays: stays[i] })) }
  const all = { radar, radialBar, rose: roseYear, gauge, gaugeMany: many }
  for (const theme of ['light', 'dark']) {
    document.documentElement.dataset.theme = theme
    document.documentElement.style.colorScheme = theme
    for (const [name, chart] of Object.entries(all)) {
      const host = await draw(chart, 640)
      await new Promise((r) => setTimeout(r, 300))
      await page.screenshot({ path: `${OUT}/${name}-${theme}.png`, element: host })
      host.querySelector<SVGElement>('svg')!.focus()
      await userEvent.keyboard('{ArrowRight}')
      await new Promise((r) => setTimeout(r, 300))
      await page.screenshot({ path: `${OUT}/${name}-${theme}-focus.png`, element: host })
      host.remove()
    }
  }
  delete document.documentElement.dataset.theme
})

test.each([
  ['radar', radar, ['Speed', 'Stamina', 'Passing']],
  ['rose', { type: 'rose', data: months, name: 'month', value: 'stays' }, ['Jan', 'Feb', 'Mar']],
  ['pie', { type: 'pie', data: months, name: 'month', value: 'stays' }, ['Jan', 'Feb', 'Mar']],
] as const)('%s: the arrow keys go clockwise from 12 o’clock', async (_, chart, titles) => {
  const host = await draw(chart)
  await expect
    .poll(() => host.querySelectorAll('.ui-chart-layer--marks [data-k]').length)
    .toBeGreaterThan(2)
  host.querySelector<SVGElement>('svg[aria-roledescription="chart"]')!.focus()
  const title = () =>
    host.querySelector('.ui-chart-tooltip-title, .ui-chart-tooltip-name')?.textContent?.trim()
  // Focused, the first mark at 12 o'clock is focused; the arrows go on from there.
  await expect.poll(title).toBe(titles[0])
  for (const want of titles.slice(1)) {
    await userEvent.keyboard('{ArrowRight}')
    await expect.poll(title).toBe(want)
  }
  await userEvent.keyboard('{ArrowLeft}')
  await expect.poll(title).toBe(titles[1])
  await userEvent.keyboard('{Home}')
  await expect.poll(title).toBe(titles[0])
  host.remove()
})
