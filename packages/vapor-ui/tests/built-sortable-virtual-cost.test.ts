// Run `pnpm build` before this test — it consumes the built output, not source.
// A virtualized Sortable in Vapor renders about one screen of rows, whatever the item count.
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { createVaporApp } from 'vue'
import SortableVirtualVaporRoot from './fixtures/SortableVirtualVaporRoot.vue'

const BOX = 480
const frames = (n = 3) =>
  new Promise<void>((resolve) => {
    const step = () => (--n ? requestAnimationFrame(step) : resolve())
    requestAnimationFrame(step)
  })

let host: HTMLElement
let unmount = () => {}
let reads = 0
let queries = 0
let listeners = 0
let capturing = false
const rect = Element.prototype.getBoundingClientRect
const querySelector = Element.prototype.querySelector
const addEventListener = EventTarget.prototype.addEventListener
beforeEach(() => {
  reads = queries = listeners = 0
  Element.prototype.getBoundingClientRect = function (this: Element) {
    reads++
    return rect.call(this)
  }
  Element.prototype.querySelector = function (this: Element, selector: string) {
    queries++
    return querySelector.call(this, selector)
  } as typeof querySelector
  EventTarget.prototype.addEventListener = function (this: EventTarget, type: string, ...rest) {
    if (capturing && this instanceof Element) listeners++
    return addEventListener.call(this, type, ...(rest as [EventListener]))
  } as typeof addEventListener
})
afterEach(() => {
  Element.prototype.getBoundingClientRect = rect
  Element.prototype.querySelector = querySelector
  EventTarget.prototype.addEventListener = addEventListener
  unmount()
  host?.remove()
})

async function mount(count: number) {
  host = document.body.appendChild(document.createElement('div'))
  const app = createVaporApp(SortableVirtualVaporRoot, { count })
  let atPaint = -1
  capturing = true
  try {
    app.mount(host)
    requestAnimationFrame(() => (atPaint = rows().length))
  } finally {
    capturing = false
  }
  let mounted = true
  unmount = () => mounted && ((mounted = false), app.unmount())
  await frames()
  return { atPaint, nodes: host.querySelectorAll('*').length, listeners }
}
const scroller = () => host.querySelector<HTMLElement>('.scroller')!
const rows = () => [...host.querySelectorAll<HTMLElement>('[data-sortable-item]')]
const row = (id: number) =>
  host.querySelector<HTMLElement>(`[data-sortable-item][data-value="${id}"]`)

test("nodes and listeners don't grow with the item count; the first paint is about one screen", async () => {
  const small = await mount(500)
  const rendered = rows().length
  unmount()
  host.remove()
  listeners = 0
  const large = await mount(1000)
  expect(large.nodes).toBe(small.nodes)
  expect(large.listeners).toBe(small.listeners)
  expect(rows()).toHaveLength(rendered)
  expect(large.atPaint).toBe(rendered)
  const [a, b] = rows()
  const perScreen = BOX / (rect.call(b!).top - rect.call(a!).top)
  expect(rendered).toBeGreaterThanOrEqual(Math.floor(perScreen))
  expect(rendered).toBeLessThanOrEqual(Math.ceil(perScreen * 1.25) + 1)
  expect(scroller().scrollHeight).toBeGreaterThan(1000 * 40)
})

test('unmounting looks nothing up and measures nothing', async () => {
  await mount(1000)
  queries = reads = 0
  unmount()
  expect(queries).toBe(0)
  expect(reads).toBe(0)
})

test('a row scrolled to renders its grip and still reorders by keyboard', async () => {
  await mount(1000)
  scroller().scrollTop = 20000
  await frames(2)
  const id = Number(rows()[4]!.dataset.value)
  expect(id).toBeGreaterThan(400)
  expect(row(id)!.querySelector('.ui-sortable-handle svg')).not.toBeNull()
  row(id)!.querySelector<HTMLElement>('.ui-sortable-handle')!.focus()
  await userEvent.keyboard('{Space}')
  await userEvent.keyboard('{ArrowUp}')
  await userEvent.keyboard('{Space}')
  const order = () => rows().map((el) => el.dataset.value)
  await expect.poll(() => order()[order().indexOf(String(id)) + 1]).toBe(String(id - 1))
  expect(document.activeElement).toBe(row(id)!.querySelector('.ui-sortable-handle'))
})

test('a drag renders every row, autoscrolls past what was rendered, and lets them go after', async () => {
  await mount(1000)
  const handle = host.querySelector<HTMLElement>('.ui-sortable-handle')!
  const start = rect.call(handle)
  const box = rect.call(scroller())
  const pointerId = 51
  const at = { clientX: start.left + start.width / 2, clientY: start.top + start.height / 2 }
  handle.dispatchEvent(
    new PointerEvent('pointerdown', { bubbles: true, pointerId, button: 0, ...at }),
  )
  await frames(1)
  const edge = { clientX: at.clientX, clientY: box.bottom - 4 }
  window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId, ...edge }))
  await vi.waitFor(() => expect(rows()).toHaveLength(1000))
  window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId, ...edge }))
  await vi.waitFor(() => expect(scroller().scrollTop).toBeGreaterThan(600), { timeout: 3000 })
  window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId, ...edge }))
  await vi.waitFor(() => expect(rows().length).toBeLessThan(30))
  expect(Number(row(0)!.getAttribute('aria-posinset'))).toBeGreaterThan(15)
})
