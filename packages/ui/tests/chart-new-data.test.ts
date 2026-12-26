import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, shallowRef } from 'vue'
import { defineChart } from '@tanstack/charts'
import { lineY } from '@tanstack/charts/line'
import { scaleLinear } from '@tanstack/charts/scales/linear'
import Chart from '../src/components/Chart/Chart.vue'
import { sectorOf, sectorPath } from '../src/components/Chart/chartData'

const NS = 'http://www.w3.org/2000/svg'
const frame = () => new Promise((r) => requestAnimationFrame(r))
function mount(chart: object, first: object[], extra: object = {}) {
  const data = shallowRef(first)
  const host = document.createElement('div')
  host.style.width = '480px'
  document.body.append(host)
  render(() => h(Chart as any, { chart: { ...chart, data: data.value }, ...extra }), {
    container: host,
  })
  const marks = () => [...host.querySelectorAll<SVGElement>('.ui-chart-layer--marks [data-k]')]
  const still = () => host.getAnimations({ subtree: true }).length === 0
  return { data, host, marks, still }
}
/** The angle a slice ends at, in radians: its start is the top. */
const reach = (el: SVGElement) => sweepOf(el.getAttribute('d')!)
function sweepOf(d: string) {
  const path = document.createElementNS(NS, 'path')
  path.setAttribute('d', d)
  const n = 200
  const pts = Array.from({ length: n }, (_, i) =>
    path.getPointAtLength((path.getTotalLength() * i) / n),
  )
  return {
    d,
    length: path.getTotalLength(),
    far: Math.max(...pts.map((p) => Math.hypot(p.x, p.y))),
  }
}

for (const type of ['pie', 'donut'] as const)
  test(`a ${type}'s slices turn to new data along the circle`, async () => {
    const rows = [
      { k: 'a', n: 1 },
      { k: 'b', n: 3 },
    ]
    const { data, host, marks, still } = mount({ type, name: 'k', value: 'n' }, rows)
    await expect.poll(() => marks().filter((m) => m.getAttribute('d')).length).toBe(2)
    await expect.poll(still).toBe(true)
    const el = marks()[0]!
    const from = reach(el)
    data.value = [{ k: 'a', n: 3 }, rows[1]!]
    const seen = new Map<string, ReturnType<typeof reach>>()
    const until = performance.now() + 900
    while (performance.now() < until) {
      const at = reach(el)
      seen.set(at.d, at)
      await frame()
    }
    const all = [...seen.values()]
    expect(marks()[0]).toBe(el)
    expect(all.length).toBeGreaterThan(8)
    // The outer edge never dips inside the circle on the way.
    for (const s of all) expect(s.far).toBeCloseTo(from.far, 0)
    // And it only grows.
    for (let i = 1; i < all.length; i++)
      expect(all[i]!.length).toBeGreaterThan(all[i - 1]!.length - 0.5)
    host.remove()
  })

test('a sector read back from its outline draws the same shape', async () => {
  const cases = [
    [{ type: 'pie', name: 'k', value: 'n' }, [1, 5, 2]],
    [{ type: 'donut', name: 'k', value: 'n' }, [1, 5, 2]],
    [{ type: 'radialBar', name: 'k', value: 'n' }, [1, 5, 2]],
    [{ type: 'gauge', name: 'k', value: 'n', max: 6 }, [4]],
    [{ type: 'rose', name: 'k', value: 'n' }, [1, 5, 2]],
    [{ type: 'sunburst', path: ['k'], value: 'n' }, [1, 5, 2]],
  ] as const
  for (const [chart, ns] of cases) {
    const { host, marks } = mount(
      chart,
      ns.map((n, i) => ({ k: `r${i}`, n })),
      { motion: false },
    )
    const arcs = () => marks().filter((el) => el.getAttribute('d')?.includes('A'))
    await expect.poll(() => arcs().length).toBeGreaterThan(0)
    for (const el of arcs()) {
      const d = el.getAttribute('d')!
      const path = document.createElementNS(NS, 'path')
      path.setAttribute('d', d)
      const long = path.getTotalLength()
      // As TanStack lists them: along the outline, without the closing line.
      path.setAttribute('d', d.replace(/Z.*$/, ''))
      const open = path.getTotalLength()
      const points = Array.from({ length: 400 }, (_, i) => {
        const p = path.getPointAtLength((open * i) / 399)
        return [p.x, p.y] as const
      })
      const mine = sweepOf(sectorPath(sectorOf({ path: d, points })!))
      expect(Math.abs(mine.length - long) / long, `${chart.type} ${d}`).toBeLessThan(0.02)
    }
    host.remove()
  }
})

test('a full ring closes with no seam', () => {
  const at = (i: number, r: number) =>
    [r * Math.sin((i / 60) * 2 * Math.PI), -r * Math.cos((i / 60) * 2 * Math.PI)] as const
  const out = Array.from({ length: 61 }, (_, i) => at(i, 100))
  const back = Array.from({ length: 61 }, (_, i) => at(60 - i, 60))
  const s = sectorOf({ path: 'M0,-100A100,100,0,1,1,0,100Z', points: [...out, ...back] })!
  expect(s.a1 - s.a0).toBeCloseTo(2000 * Math.PI, 3)
  expect(sectorPath(s)).not.toContain('L')
  expect(sweepOf(sectorPath(s)).length).toBeCloseTo(320 * Math.PI, -1)
})

test('maps and contours are not sectors', () => {
  expect(sectorOf({ path: 'M0,0L1,1Z', points: [[0, 0]] })).toBeUndefined()
  expect(sectorOf({ path: 'M0,0a4,4 0 1,1 0,-8z', points: [[0, 0]] })).toBeUndefined()
})

test('a mark that arrives with new data dims like the rest', async () => {
  const active = shallowRef<object>()
  const rows = [
    { k: 'a', n: 1 },
    { k: 'b', n: 3 },
  ]
  const { data, host, marks, still } = mount({ type: 'pie', name: 'k', value: 'n' }, rows, {
    get active() {
      return active.value
    },
  })
  await expect.poll(() => marks().length).toBe(2)
  await expect.poll(still).toBe(true)
  data.value = [...rows, { k: 'c', n: 2 }]
  await expect.poll(() => marks().length).toBe(3)
  await expect.poll(still).toBe(true)
  active.value = rows[0]
  await expect.poll(() => host.querySelectorAll('.is-dim').length).toBe(2)
  await expect.poll(() => Number(getComputedStyle(marks()[2]!).opacity)).toBeLessThan(0.6)
  host.remove()
})

test('a bar whose row comes back while it leaves is whole again', async () => {
  const rows = [
    { k: 'a', n: 1 },
    { k: 'b', n: 3 },
  ]
  const { data, host, marks, still } = mount({ type: 'bar', x: 'k', y: 'n' }, rows)
  await expect.poll(() => marks().length).toBe(2)
  await expect.poll(still).toBe(true)
  await new Promise((r) => setTimeout(r, 900))
  const box = () => (marks()[1] as SVGGraphicsElement).getBBox().height
  const full = box()
  data.value = [rows[0]!]
  await new Promise((r) => setTimeout(r, 120))
  data.value = rows
  await new Promise((r) => setTimeout(r, 900))
  expect(Number(getComputedStyle(marks()[1]!).opacity)).toBe(1)
  expect(box()).toBeCloseTo(full, 0)
  host.remove()
})

test('a line whose data changes every frame keeps up with it', async () => {
  const rows = (n: number) => [
    { x: 0, y: 0 },
    { x: 1, y: n },
    { x: 2, y: 100 },
  ]
  const { data, marks, still } = mount({ type: 'line', x: 'x', y: 'y' }, rows(0))
  const height = () => {
    const [, mid] = marks()[0]!.getAttribute('d')!.split('L')
    return Number(mid!.split(',')[1])
  }
  await expect.poll(() => marks()[0]?.getAttribute('d')).toBeTruthy()
  await expect.poll(still).toBe(true)
  const from = height()
  const start = performance.now()
  let share = 0
  while (share < 0.8) {
    share = Math.min(0.8, (performance.now() - start) / 600)
    data.value = rows(share * 100)
    await frame()
  }
  const during = height()
  data.value = rows(80)
  await expect
    .poll(async () => {
      const at = height()
      await frame()
      await frame()
      return at !== during && at === height()
    })
    .toBe(true)
  // Restarting from a standstill each frame left it under a third of the way.
  expect((from - during) / (from - height())).toBeGreaterThan(0.5)
})

const definitionOf = (dashed: boolean, rows: number[]) =>
  defineChart({
    marks: [
      lineY(
        rows.map((y, x) => ({ x, y })),
        { id: 'a', x: 'x', y: 'y', ...(dashed ? { strokeDasharray: '2 6' } : {}) },
      ),
    ],
    scales: { x: { scale: scaleLinear }, y: { scale: scaleLinear } },
  })
for (const dashed of [true, false])
  test(`a definition's ${dashed ? 'dashed line keeps its dashes' : 'line draws in'} when its look draws it`, async () => {
    const host = document.createElement('div')
    host.style.width = '480px'
    document.body.append(host)
    render(
      () =>
        h(Chart as any, {
          definition: definitionOf(dashed, [1, 3, 2]),
          motion: { initial: { line: { pathLength: 0 } }, duration: 400 },
        }),
      { container: host },
    )
    const line = () => host.querySelector<SVGPathElement>('.ui-chart-layer--marks path')
    await expect.poll(() => line()?.getAttribute('d')).toBeTruthy()
    await expect.poll(() => line()!.getAttribute('pathLength')).toBe(dashed ? null : '1')
    await expect.poll(() => host.getAnimations({ subtree: true }).length).toBe(0)
    if (dashed) expect(getComputedStyle(line()!).strokeDasharray).toBe('2px, 6px')
  })
