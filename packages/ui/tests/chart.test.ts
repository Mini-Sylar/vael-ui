import '../src/style.css'
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { userEvent } from 'vitest/browser'
import { h, nextTick, ref } from 'vue'
import Chart from '../src/components/Chart/Chart.vue'
import type { ChartConfig } from '../src/components/Chart/Chart.vue'

const week = [
  { day: 'Mon', suites: 4, doubles: 7 },
  { day: 'Tue', suites: 3, doubles: 6 },
  { day: 'Wed', suites: 5, doubles: 2 },
]

// Drawn once TanStack has measured the container and handed over its scene.
async function draw(chart: ChartConfig<(typeof week)[number]>) {
  const host = document.createElement('div')
  host.style.width = '480px'
  document.body.append(host)
  render(() => h(Chart, { chart: chart as never, motion: false, 'aria-label': 'Nights' }), {
    container: host,
  })
  await expect.poll(() => host.querySelector('svg[aria-roledescription="chart"]')).toBeTruthy()
  await nextTick()
  return host
}
const marks = (host: HTMLElement, sel: string) =>
  host.querySelectorAll(`.ui-chart-layer--marks ${sel}`).length

test.each([
  ['bar', { type: 'bar', data: week, x: 'day', y: 'suites' }, 'path.ui-chart-bar', 3],
  [
    'grouped',
    { type: 'bar', data: week, x: 'day', y: ['suites', 'doubles'] },
    'path.ui-chart-bar',
    6,
  ],
  [
    'stacked',
    { type: 'bar', data: week, x: 'day', y: ['suites', 'doubles'], stacked: true },
    'path.ui-chart-bar',
    6,
  ],
  [
    'across',
    { type: 'bar', data: week, x: 'day', y: 'suites', horizontal: true },
    'path.ui-chart-bar',
    3,
  ],
  [
    'line',
    { type: 'line', data: week, x: 'day', y: ['suites', 'doubles'] },
    'path.ui-chart-line',
    2,
  ],
  ['area', { type: 'area', data: week, x: 'day', y: 'suites' }, 'path.ui-chart-area', 1],
  ['pie', { type: 'pie', data: week, name: 'day', value: 'suites' }, 'path.ui-chart-area', 3],
  ['donut', { type: 'donut', data: week, name: 'day', value: 'suites' }, 'path.ui-chart-area', 3],
] as const)('%s draws its marks', async (_, chart, sel, count) => {
  const host = await draw(chart as never)
  await expect.poll(() => marks(host, sel)).toBe(count)
  // Every mark has its shape: no path is left without geometry.
  for (const el of host.querySelectorAll(`.ui-chart-layer--marks ${sel}`))
    expect(el.getAttribute('d')).toMatch(/^M/)
  host.remove()
})

test('several series get a legend; one gets none', async () => {
  const two = await draw({ type: 'bar', data: week, x: 'day', y: ['suites', 'doubles'] })
  expect(two.querySelectorAll('.ui-chart-legend-item')).toHaveLength(2)
  two.remove()
  const one = await draw({ type: 'bar', data: week, x: 'day', y: 'suites' })
  expect(one.querySelector('.ui-chart-legend')).toBeNull()
  one.remove()
})

test('a click or Enter on a mark selects it, with its row', async () => {
  const selected: unknown[] = []
  const host = document.createElement('div')
  host.style.width = '480px'
  document.body.append(host)
  render(
    () =>
      h(Chart, {
        chart: { type: 'bar', data: week, x: 'day', y: 'suites' } as never,
        motion: false,
        'aria-label': 'Nights',
        onSelect: (e: { row: unknown; title: string }) => selected.push(e),
      }),
    { container: host },
  )
  await expect.poll(() => host.querySelectorAll('path.ui-chart-bar').length).toBe(3)
  const tue = host.querySelector<SVGPathElement>('path.ui-chart-bar[data-x="Tue"]')!
  const box = tue.getBoundingClientRect()
  await userEvent.click(tue, { position: { x: box.width / 2, y: box.height - 4 } })
  await expect.poll(() => selected.length).toBe(1)
  expect(selected[0]).toMatchObject({ row: week[1], title: 'Tue' })
  host.querySelector<SVGElement>('svg[aria-roledescription="chart"]')!.focus()
  await userEvent.keyboard('{ArrowRight}{Enter}')
  await expect.poll(() => selected.length).toBe(2)
  expect((selected[1] as { row: unknown }).row).toBeDefined()
  host.remove()
})

test('v-model:active follows focus and lights a row set from outside', async () => {
  const active = ref<(typeof week)[number] | undefined>()
  const host = document.createElement('div')
  host.style.width = '480px'
  document.body.append(host)
  render(
    () =>
      h(Chart, {
        chart: { type: 'bar', data: week, x: 'day', y: ['suites', 'doubles'] } as never,
        motion: false,
        'aria-label': 'Nights',
        active: active.value,
        'onUpdate:active': (v: unknown) => (active.value = v as (typeof week)[number] | undefined),
      }),
    { container: host },
  )
  await expect.poll(() => host.querySelectorAll('path.ui-chart-bar').length).toBe(6)
  active.value = week[2]
  await expect.poll(() => host.querySelectorAll('[data-active][data-x="Wed"]').length).toBe(2)
  expect(host.querySelectorAll('[data-active]')).toHaveLength(2)
  host.querySelector<SVGElement>('svg[aria-roledescription="chart"]')!.focus()
  await userEvent.keyboard('{Escape}')
  await expect.poll(() => active.value).toBeUndefined()
  host.remove()
})

test('every bar names its series and category for CSS', async () => {
  const host = await draw({ type: 'bar', data: week, x: 'day', y: ['suites', 'doubles'] })
  await expect
    .poll(() => host.querySelectorAll('[data-series="doubles"][data-x="Mon"]').length)
    .toBe(1)
  host.remove()
})

test('a series is named by its key, whatever its label, on bars, lines and areas', async () => {
  const y = [
    { key: 'suites', label: 'Suiten' },
    { key: 'doubles', label: 'Doppelzimmer' },
  ] as const
  for (const type of ['bar', 'area'] as const) {
    const host = await draw({ type, data: week, x: 'day', y: y as never })
    const sel = type === 'bar' ? '.ui-chart-bar' : '.ui-chart-line, .ui-chart-area'
    await expect
      .poll(() => host.querySelectorAll(`[data-series="doubles"]`).length)
      .toBeGreaterThan(0)
    const named = [...host.querySelectorAll(sel)].map((m) => m.getAttribute('data-series'))
    expect(new Set(named)).toEqual(new Set(['suites', 'doubles']))
    host.remove()
  }
})

test('a part’s initial plays on its marks, mark by mark, then onAfterEnter', async () => {
  let entered = 0
  const host = document.createElement('div')
  host.style.width = '480px'
  document.body.append(host)
  render(
    () =>
      h(Chart, {
        chart: { type: 'bar', data: week, x: 'day', y: 'suites' } as never,
        motion: {
          when: 'mount',
          initial: { bar: { opacity: 0, y: 8 } },
          onAfterEnter: () => entered++,
        },
        'aria-label': 'Nights',
      }),
    { container: host },
  )
  await expect.poll(() => host.querySelectorAll('path.ui-chart-bar').length).toBe(3)
  const bars = [...host.querySelectorAll<SVGPathElement>('path.ui-chart-bar')]
  // Drawn at their full height at once; the appearance moves them, not the bar's own rise.
  await expect.poll(() => bars.some((el) => Number(getComputedStyle(el).opacity) < 1)).toBe(true)
  expect(getComputedStyle(bars[0]!).transformBox).toBe('fill-box')
  await expect.poll(() => entered, { timeout: 4000 }).toBe(1)
  for (const el of bars) {
    expect(getComputedStyle(el).opacity).toBe('1')
    expect(getComputedStyle(el).translate).toBe('none')
  }
  host.remove()
})

test('replay plays a part’s initial again', async () => {
  let entered = 0
  const replay = ref(0)
  const host = document.createElement('div')
  host.style.width = '480px'
  document.body.append(host)
  render(
    () =>
      h(Chart, {
        chart: { type: 'bar', data: week, x: 'day', y: 'suites' } as never,
        motion: {
          when: 'mount',
          initial: { bar: { opacity: 0 } },
          replay: replay.value,
          onAfterEnter: () => entered++,
        },
        'aria-label': 'Nights',
      }),
    { container: host },
  )
  await expect.poll(() => entered, { timeout: 4000 }).toBe(1)
  const bar = host.querySelector<SVGPathElement>('path.ui-chart-bar')!
  replay.value++
  await expect.poll(() => Number(getComputedStyle(bar).opacity) < 1).toBe(true)
  await expect.poll(() => entered, { timeout: 4000 }).toBe(2)
  expect(getComputedStyle(bar).opacity).toBe('1')
  host.remove()
})

test('your own CSS fill or mask wins over the series colour', async () => {
  const style = document.createElement('style')
  style.textContent = `.own-fill .ui-chart-bar[data-x='Mon'] { fill: url(#own) } .own-fill .ui-chart-bar[data-x='Tue'] { mask: url(#own-mask) }`
  document.head.append(style)
  const host = await draw({ type: 'bar', data: week, x: 'day', y: 'suites' })
  host.classList.add('own-fill')
  const mon = host.querySelector<SVGPathElement>('.ui-chart-bar[data-x="Mon"]')!
  const tue = host.querySelector<SVGPathElement>('.ui-chart-bar[data-x="Tue"]')!
  const wed = host.querySelector<SVGPathElement>('.ui-chart-bar[data-x="Wed"]')!
  expect(getComputedStyle(mon).fill).toContain('#own')
  // Masked, it keeps its series colour under your pattern.
  expect(getComputedStyle(tue).mask).toContain('#own-mask')
  expect(getComputedStyle(tue).fill).toBe(getComputedStyle(wed).fill)
  expect(getComputedStyle(wed).fill).toMatch(/^(rgb|color|oklch)/)
  style.remove()
  host.remove()
})

const refs = (host: HTMLElement) =>
  [...host.querySelectorAll<SVGLineElement>('line.ui-chart-reference')].map((l) => ({
    x1: Number(l.getAttribute('x1')),
    y1: Number(l.getAttribute('y1')),
    x2: Number(l.getAttribute('x2')),
    y2: Number(l.getAttribute('y2')),
  }))

test('a reference line at a value runs across the plot, named at its end', async () => {
  const host = await draw({
    type: 'bar',
    data: week,
    x: 'day',
    y: 'suites',
    referenceLines: [{ y: 4, label: 'Average', color: 'danger' }],
  })
  const [line] = refs(host)
  expect(line.y1).toBe(line.y2)
  expect(line.x2 - line.x1).toBeGreaterThan(300)
  const label = host.querySelector<SVGTextElement>('.ui-chart-reference-label')!
  expect(label.textContent?.trim()).toBe('Average')
  expect(getComputedStyle(label).fill).toBe(
    getComputedStyle(host.querySelector('line.ui-chart-reference')!).stroke,
  )
  expect(getComputedStyle(label).fill).not.toBe(
    getComputedStyle(host.querySelector('.ui-chart-tick')!).fill,
  )
  host.remove()
})

test('a reference line at a category stands mid-band and on a date in a line chart', async () => {
  const bars = await draw({
    type: 'bar',
    data: week,
    x: 'day',
    y: ['suites', 'doubles'],
    referenceLines: [{ x: 'Tue', label: 'Today' }],
  })
  const tue = [...bars.querySelectorAll('.ui-chart-bar[data-x="Tue"]')]
  const mid =
    (Math.min(...tue.map((b) => (b as SVGGraphicsElement).getBBox().x)) +
      Math.max(
        ...tue.map((b) => {
          const r = (b as SVGGraphicsElement).getBBox()
          return r.x + r.width
        }),
      )) /
    2
  expect(refs(bars)[0].x1).toBeCloseTo(mid, 0)
  bars.remove()

  const days = [1, 2, 3, 4].map((d) => ({ day: new Date(Date.UTC(2026, 0, d)), left: 10 - d * 2 }))
  const host = document.createElement('div')
  host.style.width = '480px'
  document.body.append(host)
  render(
    () =>
      h(Chart, {
        chart: {
          type: 'line',
          data: days,
          x: 'day',
          y: 'left',
          referenceLines: [{ x: new Date(Date.UTC(2026, 0, 4)), label: 'Today' }],
        } as never,
        motion: false,
        'aria-label': 'Left',
      }),
    { container: host },
  )
  await expect.poll(() => host.querySelector('line.ui-chart-reference')).toBeTruthy()
  const [line] = refs(host)
  const last = host.querySelector<SVGPathElement>('path.ui-chart-line')!
  const end = last.getBBox()
  expect(line.x1).toBeCloseTo(end.x + end.width, 0)
  // At the right edge its name sits on its left, inside the plot.
  expect(host.querySelector('.ui-chart-reference-label')!.getAttribute('text-anchor')).toBe('end')
  host.remove()
})

test('a reference line on horizontal bars runs down the value axis', async () => {
  const host = await draw({
    type: 'bar',
    data: week,
    x: 'day',
    y: 'suites',
    horizontal: true,
    referenceLines: [{ y: 4 }],
  })
  const [line] = refs(host)
  expect(line.x1).toBe(line.x2)
  expect(host.querySelector('.ui-chart-reference-label')).toBeNull()
  host.remove()
})

test('the arrow keys and hover pass reference lines by', async () => {
  const host = await draw({
    type: 'bar',
    data: week,
    x: 'day',
    y: 'suites',
    referenceLines: [{ y: 4, label: 'Average' }],
  })
  const plot = host.querySelector<SVGElement>('svg[aria-roledescription="chart"]')!
  plot.focus()
  const seen = new Set<string>()
  for (let i = 0; i < 5; i++) {
    await userEvent.keyboard('{ArrowRight}')
    await nextTick()
    const title = host.querySelector('.ui-chart-tooltip')?.textContent ?? ''
    seen.add(title.trim().split(/\s/)[0])
  }
  expect([...seen].filter(Boolean).length).toBeGreaterThan(1)
  expect([...seen].some((t) => /Average|^4$/.test(t))).toBe(false)
  host.remove()
})

test('a series you dash in CSS keeps its dashes through the entrance', async () => {
  const style = document.createElement('style')
  style.textContent = `.dashed .ui-chart-line[data-series='doubles'] { stroke-dasharray: 4 4 }`
  document.head.append(style)
  const host = document.createElement('div')
  host.style.width = '480px'
  host.className = 'dashed'
  document.body.append(host)
  render(
    () =>
      h(Chart, {
        chart: { type: 'line', data: week, x: 'day', y: ['suites', 'doubles'] } as never,
        'aria-label': 'Nights',
      }),
    { container: host },
  )
  const line = (key: string) =>
    host.querySelector<SVGPathElement>(`.ui-chart-line[data-series='${key}']`)
  await expect.poll(() => line('doubles')).toBeTruthy()
  // Drawn in, the plain line hands its stroke back; the dashed one never measured itself as 1 long.
  await expect.poll(() => line('suites')!.hasAttribute('pathLength'), { timeout: 4000 }).toBe(false)
  expect(line('doubles')!.hasAttribute('pathLength')).toBe(false)
  expect(getComputedStyle(line('doubles')!).strokeDasharray).toBe('4px, 4px')
  expect(getComputedStyle(line('suites')!).strokeDasharray).toBe('none')
  style.remove()
  host.remove()
})

test('a series ui styles only that series, and its dashes survive the entrance', async () => {
  const host = document.createElement('div')
  host.style.width = '480px'
  document.body.append(host)
  render(
    () =>
      h(Chart, {
        chart: {
          type: 'line',
          data: week,
          x: 'day',
          y: [
            'suites',
            { key: 'doubles', ui: { line: { class: 'ideal', style: { strokeDasharray: '4 4' } } } },
          ],
        } as never,
        'aria-label': 'Nights',
      }),
    { container: host },
  )
  const line = (key: string) =>
    host.querySelector<SVGPathElement>(`.ui-chart-line[data-series='${key}']`)
  await expect.poll(() => line('doubles')).toBeTruthy()
  await expect.poll(() => line('suites')!.hasAttribute('pathLength'), { timeout: 4000 }).toBe(false)
  expect(line('doubles')!.classList).toContain('ideal')
  expect(line('suites')!.classList).not.toContain('ideal')
  expect(getComputedStyle(line('doubles')!).strokeDasharray).toBe('4px, 4px')
  expect(getComputedStyle(line('suites')!).strokeDasharray).toBe('none')
  host.remove()
})

test('a theme that loads its parts later still gives the chart its brand colour', async () => {
  const { default: ConfigProvider } =
    await import('../src/components/ConfigProvider/ConfigProvider.vue')
  const host = document.createElement('div')
  host.style.width = '480px'
  document.body.append(host)
  // A part makes the theme wait for its extras before its colours are written.
  const theme = { primary: '#c6ff00', button: { root: { letterSpacing: '0.02em' } } }
  render(
    () =>
      h(ConfigProvider, { theme }, () =>
        h(Chart, {
          chart: { type: 'bar', data: week, x: 'day', y: 'suites' } as never,
          motion: false,
          'aria-label': 'Nights',
        }),
      ),
    { container: host },
  )
  await expect
    .poll(() => {
      const el = host.querySelector<HTMLElement>('.ui-chart')
      return el && getComputedStyle(el).getPropertyValue('--ui-chart-1').trim()
    })
    .toBe('#c6ff00')
})

test('axes: false draws no axis, and `x` keeps only the categories', async () => {
  const labels = (host: HTMLElement) => host.querySelectorAll('.ui-chart-layer--axes text').length
  const both = await draw({ type: 'bar', data: week, x: 'day', y: 'suites' })
  expect(labels(both)).toBeGreaterThan(3)
  const none = await draw({ type: 'bar', data: week, x: 'day', y: 'suites', axes: false })
  expect(labels(none)).toBe(0)
  expect(marks(none, 'path, rect')).toBeGreaterThan(0)
  const onlyX = await draw({ type: 'bar', data: week, x: 'day', y: 'suites', axes: 'x' })
  const texts = [...onlyX.querySelectorAll('.ui-chart-layer--axes text')].map((t) => t.textContent)
  expect(texts).toEqual(['Mon', 'Tue', 'Wed'])
})

test('server-rendered, it holds its height until drawn, so the page below does not move', async () => {
  const { createSSRApp } = await import('vue')
  const { renderToString } = await import('vue/server-renderer')
  const app = createSSRApp({
    render: () =>
      h(Chart, {
        chart: { type: 'bar', data: week, x: 'day', y: 'suites' } as never,
        height: 112,
        'aria-label': 'Nights',
      }),
  })
  const html = await renderToString(app)
  const box = document.createElement('div')
  box.style.width = '480px'
  box.innerHTML = html
  document.body.append(box)
  expect(box.querySelector('svg')).toBeNull()
  expect(Math.round(box.firstElementChild!.getBoundingClientRect().height)).toBeGreaterThanOrEqual(
    112,
  )
  box.remove()
})
