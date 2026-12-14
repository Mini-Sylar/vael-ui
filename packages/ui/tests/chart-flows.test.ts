import '../src/style.css'
import { expect, test } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-vue'
import { h, nextTick } from 'vue'
import Chart from '../src/components/Chart/Chart.vue'
import type { ChartConfig } from '../src/components/Chart/Chart.vue'
import { flowsFamilies } from '../src/components/Chart/types/flows'
import type { MapShapes } from '../src/components/Chart/types/flows'
import type { FamilyContext } from '../src/components/Chart/types/family'
import { chartMessages } from '../src/messages'

// Where hotel guests booked, and where those bookings ended.
const bookings = [
  { from: 'Website', to: 'Confirmed', guests: 420 },
  { from: 'Website', to: 'Cancelled', guests: 60 },
  { from: 'Travel agent', to: 'Confirmed', guests: 260 },
  { from: 'Travel agent', to: 'Cancelled', guests: 40 },
  { from: 'Phone', to: 'Confirmed', guests: 90 },
  { from: 'Confirmed', to: 'Stayed', guests: 700 },
  { from: 'Confirmed', to: 'No-show', guests: 70 },
]
const team = [
  { from: 'Alex Morgan', to: 'Sam Taylor', emails: 24 },
  { from: 'Alex Morgan', to: 'Jordan Lee', emails: 12 },
  { from: 'Alex Morgan', to: 'Riley Chen', emails: 8 },
  { from: 'Sam Taylor', to: 'Jordan Lee', emails: 5 },
  { from: 'Riley Chen', to: 'Casey Park', emails: 16 },
  { from: 'Casey Park', to: 'Morgan Diaz', emails: 9 },
  { from: 'Riley Chen', to: 'Morgan Diaz', emails: 4 },
]
const people = [
  { id: 'Alex Morgan', group: 'Sales' },
  { id: 'Sam Taylor', group: 'Sales' },
  { id: 'Jordan Lee', group: 'Sales' },
  { id: 'Riley Chen', group: 'Support' },
  { id: 'Casey Park', group: 'Support' },
  { id: 'Morgan Diaz', group: 'Support' },
]
const box = (id: string, name: string, x: number, y: number, w: number, h: number) => ({
  type: 'Feature' as const,
  id,
  properties: { name },
  geometry: {
    type: 'Polygon',
    coordinates: [
      [
        [x, y],
        [x + w, y],
        [x + w, y + h],
        [x, y + h],
        [x, y],
      ],
    ],
  },
})
const regions: MapShapes = {
  type: 'FeatureCollection',
  features: [
    box('N', 'North', 0, 6, 8, 4),
    box('W', 'West', 0, 0, 4, 6),
    box('E', 'East', 4, 2, 4, 4),
    box('S', 'South', 4, 0, 4, 2),
  ],
}
const visits = [
  { region: 'N', nights: 1200 },
  { region: 'W', nights: 3400 },
  { region: 'E', nights: 2100 },
]

const sankey = { type: 'sankey', data: bookings, source: 'from', target: 'to', value: 'guests' }
const network = {
  type: 'network',
  data: team,
  source: 'from',
  target: 'to',
  value: 'emails',
  nodes: people,
}
const map = { type: 'map', data: visits, shapes: regions, id: 'region', value: 'nights' }
const cases = [
  ['sankey', sankey],
  ['network', network],
  ['map', map],
] as const

const ctx: FamilyContext = {
  color: (c, i) => c ?? `var(--ui-chart-${(i % 8) + 1})`,
  formatValue: (v) => String(v),
  formatText: (v) => String(v),
  t: chartMessages,
}

async function draw(chart: ChartConfig<any>, width = 480, height?: number) {
  const host = document.createElement('div')
  host.style.cssText = `width:${width}px;padding:16px;background:var(--ui-surface)`
  document.body.append(host)
  render(() => h(Chart, { chart, height, motion: false, 'aria-label': 'Flows' }), {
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
  ['sankey', sankey, 'path.ui-chart-area', 7],
  ['sankey', sankey, 'path.ui-chart-bar', 7],
  ['sankey', sankey, 'text', 7],
  ['network', network, 'circle.ui-chart-dot', 6],
  ['network', network, 'path.ui-chart-area', 7],
  ['map', map, 'path.ui-chart-area', 4],
] as const)('%s draws %s', async (_, chart, sel, count) => {
  const host = await draw(chart as never)
  await expect.poll(() => marks(host, sel).length).toBe(count)
  // Every mark has its geometry.
  for (const el of marks(host, sel)) {
    if (el.tagName === 'path') expect(el.getAttribute('d')).toMatch(/^M[\d.-]/)
    if (el.tagName === 'circle') expect(Number(el.getAttribute('r'))).toBeGreaterThan(3)
    if (el.tagName === 'text') expect(el.textContent?.trim()).not.toBe('')
  }
  host.remove()
})

test('legends: none for a sankey, a group each for a network, value steps for a map', async () => {
  const s = await draw(sankey as never)
  expect(s.querySelector('.ui-chart-legend')).toBeNull()
  s.remove()
  const n = await draw(network as never)
  expect([...n.querySelectorAll('.ui-chart-legend-item')].map((e) => e.textContent)).toEqual([
    'Sales',
    'Support',
  ])
  n.remove()
  const m = await draw(map as never)
  // Round bins of 500 from 1,000 to 3,500, and the shape with no row.
  expect([...m.querySelectorAll('.ui-chart-legend-item')].map((e) => e.textContent)).toEqual([
    '1,000–1,500',
    '1,500–2,000',
    '2,000–2,500',
    '2,500–3,000',
    '3,000–3,500',
    'No data',
  ])
  expect(m.querySelector('.ui-chart-legend')?.textContent).toContain('No data')
  m.remove()
})

test('a map fills each shape by its step and leaves a shape without data neutral', async () => {
  const host = await draw(map as never)
  const fills = marks(host, 'path.ui-chart-area').map(
    (e) => (e as SVGElement).getAttribute('fill') ?? '',
  )
  expect(fills.filter((f) => f.includes('var(--ui-text) 9%'))).toHaveLength(1)
  expect(new Set(fills).size).toBe(4)
  host.remove()
})

test('sankey tooltips: a link names both ends, a node its totals in and out', () => {
  const tip = flowsFamilies.sankey!.tooltip!
  const link = tip(
    [
      {
        datum: {
          properties: {
            kind: 'band',
            source: 'Website',
            target: 'Confirmed',
            value: 420,
            color: 'var(--ui-chart-1)',
          },
        },
      } as never,
    ],
    sankey,
    ctx,
  )
  expect(link!.title).toBe('Website → Confirmed')
  // 420 of the 480 guests that left the website.
  expect(link!.rows.map((r) => `${r.label} ${r.formatted}`)).toEqual(['Value 420', 'Share 88%'])
  const node = tip(
    [
      {
        datum: {
          key: 'Confirmed',
          incomingLinks: [{ value: 420 }, { value: 260 }, { value: 90 }],
          outgoingLinks: [{ value: 700 }, { value: 70 }],
        },
        color: 'var(--ui-chart-3)',
      } as never,
    ],
    sankey,
    ctx,
  )
  expect(node!.title).toBe('Confirmed')
  expect(node!.rows.map((r) => `${r.label} ${r.formatted}`)).toEqual(['In 770', 'Out 770'])
})

test('network and map tooltips', () => {
  const n = flowsFamilies.network!.tooltip!(
    [{ datum: { id: 'Alex Morgan', label: 'Alex Morgan', group: 'Sales', degree: 3 } } as never],
    network,
    ctx,
  )
  expect(n!.title).toBe('Alex Morgan')
  expect(n!.rows.map((r) => `${r.label} ${r.formatted}`)).toEqual(['Connections 3'])
  expect(n!.rows[0]!.color).toBe('var(--ui-chart-1)')
  const m = flowsFamilies.map!.tooltip!([{ datum: regions.features[1] } as never], map, ctx)
  expect(m!.title).toBe('West')
  expect(m!.rows[0]!.formatted).toBe('3400')
  const none = flowsFamilies.map!.tooltip!([{ datum: regions.features[3] } as never], map, ctx)
  expect(none!.rows[0]!.formatted).toBe('No data')
})

test('the words come from ctx.t, so apps can translate them', () => {
  const t = {
    ...chartMessages,
    in: 'Entrée',
    out: 'Sortie',
    connections: 'Liens',
    noData: 'Aucune',
  }
  const fr = { ...ctx, t }
  const node = flowsFamilies.sankey!.tooltip!(
    [
      {
        datum: { key: 'Confirmed', incomingLinks: [{ value: 5 }], outgoingLinks: [{ value: 4 }] },
      } as never,
    ],
    sankey,
    fr,
  )
  expect(node!.rows.map((r) => r.label)).toEqual(['Entrée', 'Sortie'])
  const n = flowsFamilies.network!.tooltip!(
    [{ datum: { id: 'A', label: 'A', group: '', degree: 1 } } as never],
    network,
    fr,
  )
  expect(n!.rows[0]!.label).toBe('Liens')
  const m = flowsFamilies.map!.tooltip!([{ datum: regions.features[3] } as never], map, fr)
  expect(m!.rows[0]!.formatted).toBe('Aucune')
  expect(flowsFamilies.map!.legend!(map, fr).at(-1)!.label).toBe('Aucune')
})

test('a sankey with a cycle draws, leaving out the row that closes it', async () => {
  const loop = [
    { from: 'Draft', to: 'Review', n: 10 },
    { from: 'Review', to: 'Draft', n: 4 },
    { from: 'Review', to: 'Done', n: 6 },
    { from: 'Done', to: 'Draft', n: 1 },
  ]
  const chart = { type: 'sankey', data: loop, source: 'from', target: 'to', value: 'n' }
  const host = await draw(chart as never)
  // Review → Draft and Done → Draft each close a loop; the other two bands stay.
  await expect.poll(() => marks(host, 'path.ui-chart-area').length).toBe(2)
  expect(marks(host, 'path.ui-chart-bar')).toHaveLength(3)
  host.remove()
})

test('sankey and network labels have a surface halo', async () => {
  for (const chart of [sankey, network]) {
    const host = await draw(chart as never)
    const labels = marks(host, 'text') as SVGElement[]
    expect(labels.length).toBeGreaterThan(0)
    for (const l of labels) expect(l.style.stroke).toBe('var(--ui-surface)')
    host.remove()
  }
})

test('the arrow keys reach a sankey band, and its tooltip names both ends', async () => {
  const host = await draw(sankey as never)
  host.querySelector<SVGElement>('svg[aria-roledescription="chart"]')!.focus()
  const seen = new Set<string>()
  for (let i = 0; i < 16; i++) {
    await userEvent.keyboard('{ArrowRight}')
    await nextTick()
    seen.add(
      host.querySelector('.ui-chart-tooltip')?.textContent?.replace(/\s+/g, ' ').trim() ?? '',
    )
  }
  expect([...seen].some((t) => /→/.test(t))).toBe(true)
  host.remove()
})

test.each(cases)('%s shows a tooltip from the keyboard', async (_, chart) => {
  const host = await draw(chart as never)
  host.querySelector<SVGElement>('svg[aria-roledescription="chart"]')!.focus()
  await userEvent.keyboard('{ArrowRight}')
  await expect
    .poll(() => host.querySelector('.ui-chart-tooltip.is-on')?.textContent?.trim() ?? '')
    .not.toBe('')
  host.remove()
})

// ---- The docs demos' data, for the screenshots.

// Each row is one flow: guests who went from one stage to the next.
const demoBookings = [
  { from: 'Website', to: 'Confirmed', guests: 420 },
  { from: 'Website', to: 'Cancelled', guests: 64 },
  { from: 'Travel agent', to: 'Confirmed', guests: 258 },
  { from: 'Travel agent', to: 'Cancelled', guests: 38 },
  { from: 'Phone', to: 'Confirmed', guests: 92 },
  { from: 'Walk-in', to: 'Confirmed', guests: 41 },
  { from: 'Confirmed', to: 'Stayed', guests: 731 },
  { from: 'Confirmed', to: 'No-show', guests: 80 },
  { from: 'Stayed', to: 'Reviewed', guests: 296 },
]

// Labels and groups for the nodes; each route row joins two of them.
const demoAirports = [
  { id: 'LHR', label: 'London', group: 'Europe' },
  { id: 'CDG', label: 'Paris', group: 'Europe' },
  { id: 'FRA', label: 'Frankfurt', group: 'Europe' },
  { id: 'MAD', label: 'Madrid', group: 'Europe' },
  { id: 'AMS', label: 'Amsterdam', group: 'Europe' },
  { id: 'JFK', label: 'New York', group: 'Americas' },
  { id: 'ORD', label: 'Chicago', group: 'Americas' },
  { id: 'YYZ', label: 'Toronto', group: 'Americas' },
  { id: 'GRU', label: 'São Paulo', group: 'Americas' },
  { id: 'DXB', label: 'Dubai', group: 'Asia' },
  { id: 'SIN', label: 'Singapore', group: 'Asia' },
  { id: 'HND', label: 'Tokyo', group: 'Asia' },
  { id: 'HKG', label: 'Hong Kong', group: 'Asia' },
]
const demoRoutes = [
  { from: 'LHR', to: 'JFK', flights: 112 },
  { from: 'LHR', to: 'CDG', flights: 98 },
  { from: 'LHR', to: 'FRA', flights: 64 },
  { from: 'LHR', to: 'DXB', flights: 70 },
  { from: 'LHR', to: 'SIN', flights: 28 },
  { from: 'CDG', to: 'MAD', flights: 52 },
  { from: 'CDG', to: 'JFK', flights: 61 },
  { from: 'CDG', to: 'GRU', flights: 14 },
  { from: 'FRA', to: 'AMS', flights: 40 },
  { from: 'FRA', to: 'ORD', flights: 22 },
  { from: 'AMS', to: 'LHR', flights: 77 },
  { from: 'MAD', to: 'GRU', flights: 21 },
  { from: 'JFK', to: 'ORD', flights: 84 },
  { from: 'JFK', to: 'YYZ', flights: 56 },
  { from: 'ORD', to: 'YYZ', flights: 38 },
  { from: 'JFK', to: 'GRU', flights: 18 },
  { from: 'DXB', to: 'SIN', flights: 49 },
  { from: 'DXB', to: 'HKG', flights: 35 },
  { from: 'SIN', to: 'HKG', flights: 66 },
  { from: 'HKG', to: 'HND', flights: 58 },
  { from: 'SIN', to: 'HND', flights: 30 },
  { from: 'HND', to: 'ORD', flights: 12 },
]

type Ring = [number, number][]
// A district's outline in longitude and latitude; the app's own GeoJSON works the same way.
const demoDistrict = (id: string, name: string, ring: Ring) => ({
  type: 'Feature' as const,
  id,
  properties: { name },
  geometry: { type: 'Polygon', coordinates: [ring] },
})

const demoDistricts = {
  type: 'FeatureCollection' as const,
  features: [
    demoDistrict('HAR', 'Harbour', [
      [7.96, 43.93],
      [8.73, 43.99],
      [8.75, 44.58],
      [7.9, 44.75],
      [7.96, 43.93],
    ]),
    demoDistrict('OLD', 'Old Town', [
      [8.73, 43.99],
      [9.85, 44.09],
      [9.83, 44.67],
      [8.75, 44.58],
      [8.73, 43.99],
    ]),
    demoDistrict('RIV', 'Riverside', [
      [9.85, 44.09],
      [10.57, 43.92],
      [10.63, 44.79],
      [9.83, 44.67],
      [9.85, 44.09],
    ]),
    demoDistrict('HIL', 'Hillcrest', [
      [7.9, 44.75],
      [8.75, 44.58],
      [8.87, 45.5],
      [7.97, 45.41],
      [7.9, 44.75],
    ]),
    demoDistrict('MKT', 'Market', [
      [8.75, 44.58],
      [9.83, 44.67],
      [9.97, 45.26],
      [8.87, 45.5],
      [8.75, 44.58],
    ]),
    demoDistrict('VIN', 'Vineyards', [
      [9.83, 44.67],
      [10.63, 44.79],
      [10.59, 45.42],
      [9.97, 45.26],
      [9.83, 44.67],
    ]),
    demoDistrict('PIN', 'Pinewood', [
      [10.63, 44.79],
      [11.53, 44.57],
      [11.58, 45.45],
      [10.59, 45.42],
      [10.63, 44.79],
    ]),
    demoDistrict('HGH', 'Highlands', [
      [8.87, 45.5],
      [9.97, 45.26],
      [9.93, 46.06],
      [8.76, 46.04],
      [8.87, 45.5],
    ]),
    demoDistrict('GLN', 'Glenview', [
      [9.97, 45.26],
      [10.59, 45.42],
      [10.75, 46.07],
      [9.93, 46.06],
      [9.97, 45.26],
    ]),
    demoDistrict('SEA', 'Seaview', [
      [10.59, 45.42],
      [11.58, 45.45],
      [11.56, 46.12],
      [10.75, 46.07],
      [10.59, 45.42],
    ]),
  ],
}

// One row per district with data; Pinewood has none, so it shows as No data.
const demoNights = [
  { district: 'HAR', nights: 8420 },
  { district: 'OLD', nights: 12650 },
  { district: 'RIV', nights: 6310 },
  { district: 'HIL', nights: 2180 },
  { district: 'MKT', nights: 9870 },
  { district: 'VIN', nights: 4120 },
  { district: 'HGH', nights: 1340 },
  { district: 'GLN', nights: 3050 },
  { district: 'SEA', nights: 7240 },
]
const demos = [
  [
    'sankey',
    { type: 'sankey', data: demoBookings, source: 'from', target: 'to', value: 'guests' },
    300,
  ],
  [
    'network',
    {
      type: 'network',
      data: demoRoutes,
      source: 'from',
      target: 'to',
      value: 'flights',
      nodes: demoAirports,
    },
    320,
  ],
  [
    'map',
    { type: 'map', data: demoNights, shapes: demoDistricts, id: 'district', value: 'nights' },
    320,
  ],
] as const

// Screenshots for a design check: VITE_CHART_SHOTS=1 npx vitest run tests/chart-flows.test.ts -t shoot
const shots = import.meta.env.VITE_CHART_SHOTS ? '__screenshots__/chart-flows' : undefined
test.skipIf(!shots).each(demos)('shoot %s', async (name, chart, height) => {
  await page.viewport(900, 700)
  document.body.style.fontFamily = 'system-ui, sans-serif'
  for (const theme of ['light', 'dark']) {
    document.documentElement.dataset.theme = theme
    const host = await draw(chart as never, 640, height)
    await new Promise((r) => setTimeout(r, 300))
    await page.screenshot({ path: `${shots}/${name}-${theme}.png`, element: host })
    host.querySelector<SVGElement>('svg[aria-roledescription="chart"]')!.focus()
    await userEvent.keyboard('{ArrowRight}{ArrowRight}')
    await new Promise((r) => setTimeout(r, 300))
    await page.screenshot({ path: `${shots}/${name}-${theme}-tip.png`, element: host })
    if (name === 'sankey') {
      // On to the first band, for its tooltip.
      for (let i = 0; i < 16 && !/→/.test(host.textContent ?? ''); i++)
        await userEvent.keyboard('{ArrowRight}')
      await new Promise((r) => setTimeout(r, 300))
      await page.screenshot({ path: `${shots}/${name}-${theme}-band.png`, element: host })
    }
    host.remove()
  }
  delete document.documentElement.dataset.theme
})
