// Run `pnpm build` before this test — it consumes the built output, not source.
// A virtualized Sortable's rows away from the screen stay an <li> and a handle in Vapor too.
import { afterEach, beforeEach, expect, test } from 'vitest'
import { userEvent } from 'vitest/browser'
import { createVaporApp } from 'vue'
import SortableVirtualVaporRoot from './fixtures/SortableVirtualVaporRoot.vue'

const ROWS = 500
const frames = (n = 3) =>
  new Promise<void>((resolve) => {
    const step = () => (--n ? requestAnimationFrame(step) : resolve())
    requestAnimationFrame(step)
  })

let host: HTMLElement
let unmount = () => {}
let observed = 0
let reads = 0
let queries = 0
const observe = IntersectionObserver.prototype.observe
const rect = Element.prototype.getBoundingClientRect
const querySelector = Element.prototype.querySelector
beforeEach(async () => {
  observed = reads = queries = 0
  IntersectionObserver.prototype.observe = function (this: IntersectionObserver, target) {
    observed++
    return observe.call(this, target)
  }
  Element.prototype.getBoundingClientRect = function (this: Element) {
    reads++
    return rect.call(this)
  }
  Element.prototype.querySelector = function (this: Element, selector: string) {
    queries++
    return querySelector.call(this, selector)
  } as typeof querySelector
  host = document.body.appendChild(document.createElement('div'))
  const app = createVaporApp(SortableVirtualVaporRoot)
  app.mount(host)
  let mounted = true
  unmount = () => mounted && ((mounted = false), app.unmount())
  await frames()
})
afterEach(() => {
  IntersectionObserver.prototype.observe = observe
  Element.prototype.getBoundingClientRect = rect
  Element.prototype.querySelector = querySelector
  unmount()
  host.remove()
})

const resting = () => [...host.querySelectorAll<HTMLElement>('[data-sortable-resting]')]

test('a resting row is its <li> and named handle; nothing measures it; unmount looks nothing up', () => {
  expect(resting().length).toBeGreaterThan(ROWS - 60)
  for (const row of resting()) expect(row.querySelectorAll('*')).toHaveLength(1)
  expect(observed).toBe(ROWS)
  expect(reads).toBe(0)
  queries = reads = 0
  unmount()
  expect(queries).toBe(0)
  expect(reads).toBe(0)
})

test('a resting row comes near with its grip and still reorders by keyboard', async () => {
  const row = resting()[0]!
  const value = Number(row.dataset.value)
  row.scrollIntoView()
  await expect.poll(() => row.hasAttribute('data-sortable-resting')).toBe(false)
  expect(row.querySelector('.ui-sortable-handle svg')).not.toBeNull()
  row.querySelector<HTMLElement>('.ui-sortable-handle')!.focus()
  await userEvent.keyboard('{Space}')
  await userEvent.keyboard('{ArrowUp}')
  await userEvent.keyboard('{Space}')
  const order = () =>
    [...host.querySelectorAll<HTMLElement>('[data-sortable-item]')].map((el) => el.dataset.value)
  await expect.poll(() => order().indexOf(String(value))).toBe(value - 1)
})
