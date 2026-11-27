// What a row of a virtualized Sortable costs while it's away from the screen, counted: an <li> of its
// size with its handle's name, and no more until it comes near.
import '../src/style.css'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { userEvent } from 'vitest/browser'
import { createApp, h, nextTick, shallowRef } from 'vue'
import Sortable from '../src/components/Sortable/Sortable.vue'

const ROWS = 500
const frames = (n = 3) =>
  new Promise<void>((resolve) => {
    const step = () => (--n ? requestAnimationFrame(step) : resolve())
    requestAnimationFrame(step)
  })

let observed = 0
let reads = 0
let queries = 0
let listeners = 0
let capturing = false
const observe = IntersectionObserver.prototype.observe
const rect = Element.prototype.getBoundingClientRect
const querySelector = Element.prototype.querySelector
const addEventListener = EventTarget.prototype.addEventListener
beforeEach(() => {
  observed = reads = queries = listeners = 0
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
  EventTarget.prototype.addEventListener = function (this: EventTarget, type: string, ...rest) {
    if (capturing && this instanceof Element) listeners++
    return addEventListener.call(this, type, ...(rest as [EventListener]))
  } as typeof addEventListener
})
afterEach(() => {
  IntersectionObserver.prototype.observe = observe
  Element.prototype.getBoundingClientRect = rect
  Element.prototype.querySelector = querySelector
  EventTarget.prototype.addEventListener = addEventListener
  document.body.innerHTML = ''
})

function mount(handle: 'button' | 'item') {
  const items = shallowRef(Array.from({ length: ROWS }, (_, i) => ({ id: i, title: `Task ${i}` })))
  const host = document.body.appendChild(document.createElement('div'))
  host.style.cssText = 'block-size: 480px; overflow: auto'
  const app = createApp({
    render: () =>
      h(
        Sortable as never,
        {
          items: items.value,
          'onUpdate:items': (next: typeof items.value) => (items.value = next),
          itemKey: 'id',
          labelKey: 'title',
          virtualize: 48,
          handle,
          motion: false,
        },
        { item: ({ item }: { item: { title: string } }) => h('div', item.title) },
      ),
  })
  capturing = true
  try {
    app.mount(host)
  } finally {
    capturing = false
  }
  const resting = () => [...host.querySelectorAll<HTMLElement>('[data-sortable-resting]')]
  return { host, items, resting, unmount: () => app.unmount() }
}

test('a resting row is its <li> and its handle, measured by nothing, watched by the one observer', async () => {
  const { host, resting } = mount('button')
  await frames()
  const away = resting()
  expect(away.length).toBeGreaterThan(ROWS - 60)
  // Its grip draws once it's near: two nodes, not nine (the button's six-dot svg).
  for (const row of away) expect(row.querySelectorAll('*')).toHaveLength(1)
  // Still a named tab stop.
  const handle = away[0]!.querySelector<HTMLElement>('.ui-sortable-handle')!
  expect(handle.getAttribute('aria-label')).toBe(`Task ${away[0]!.dataset.value}`)
  // One observer for the list, each row observed once; no row measured while it mounts.
  expect(observed).toBe(ROWS)
  expect(reads).toBe(0)
  // Each row's pointerdown and keydown, on the row and its handle.
  expect(listeners / ROWS).toBeLessThanOrEqual(4.01)
  expect(host.querySelectorAll('*').length).toBeLessThan(ROWS * 2 + 400)
})

test('a resting row in a whole-row handle list is one <li>', async () => {
  const { resting } = mount('item')
  await frames()
  for (const row of resting()) expect(row.children).toHaveLength(0)
  expect(listeners / ROWS).toBeLessThanOrEqual(2.01)
})

test('unmounting looks nothing up and measures nothing (was a query and a rect per row)', async () => {
  const { unmount } = mount('button')
  await frames()
  queries = reads = 0
  unmount()
  expect(queries).toBe(0)
  expect(reads).toBe(0)
})

test('a resting row comes near, draws its grip and content, and still reorders by keyboard', async () => {
  const { host, items, resting } = mount('button')
  await frames()
  const row = resting()[0]!
  const value = Number(row.dataset.value)
  row.scrollIntoView()
  await expect.poll(() => row.hasAttribute('data-sortable-resting')).toBe(false)
  expect(row.querySelector('.ui-sortable-handle svg')).not.toBeNull()
  expect(row.querySelector('.ui-sortable-content')!.textContent).toBe(`Task ${value}`)
  row.querySelector<HTMLElement>('.ui-sortable-handle')!.focus()
  await userEvent.keyboard('{Space}')
  await userEvent.keyboard('{ArrowUp}')
  await userEvent.keyboard('{Space}')
  await expect.poll(() => items.value.findIndex((item) => item.id === value)).toBe(value - 1)
  await nextTick()
  expect(host.querySelector('[role="status"]')!.textContent).not.toBe('')
})
