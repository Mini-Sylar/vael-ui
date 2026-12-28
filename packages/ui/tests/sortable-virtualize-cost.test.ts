// What a virtualized Sortable costs, counted: about one screen of rows, whatever the item count.
// Runs of rows away from the screen are one spacer each; a drag renders them all until it ends.
import '../src/style.css'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { userEvent, server } from 'vitest/browser'
import { createApp, h, nextTick, shallowRef } from 'vue'
import Sortable from '../src/components/Sortable/Sortable.vue'
import { useSortableGroup } from '../src/composables/useSortableGroup'
import { tab } from './utils/keys'
import { ROW_BATCH } from '../src/composables/listScroll'

// Up to a batch, less one, more at each edge.
const BATCH = (ROW_BATCH - 1) * 2

const BOX = 480
const frames = (n = 3) =>
  new Promise<void>((resolve) => {
    const step = () => (--n ? requestAnimationFrame(step) : resolve())
    requestAnimationFrame(step)
  })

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
  document.body.innerHTML = ''
})

function mount(count: number, handle: 'button' | 'item' = 'button') {
  const items = shallowRef(Array.from({ length: count }, (_, i) => ({ id: i, title: `Task ${i}` })))
  const host = document.body.appendChild(document.createElement('div'))
  host.style.cssText = `block-size: ${BOX}px; overflow: auto`
  const app = createApp({
    render: () =>
      h(
        Sortable as never,
        {
          items: items.value,
          'onUpdate:items': (next: typeof items.value) => (items.value = next),
          itemKey: 'id',
          labelKey: 'title',
          virtualize: 40,
          handle,
          motion: false,
        },
        { item: ({ item }: { item: { title: string } }) => h('div', item.title) },
      ),
  })
  capturing = true
  let atPaint = -1
  try {
    app.mount(host)
    requestAnimationFrame(() => (atPaint = rows().length))
  } finally {
    capturing = false
  }
  const rows = () => [...host.querySelectorAll<HTMLElement>('[data-sortable-item]')]
  const row = (id: number) =>
    host.querySelector<HTMLElement>(`[data-sortable-item][data-value="${id}"]`)
  // Rows a screen holds: the box over one row and the list's gap.
  const perScreen = () => {
    const [a, b] = rows()
    return BOX / (rect.call(b!).top - rect.call(a!).top)
  }
  return {
    host,
    items,
    rows,
    row,
    perScreen,
    atPaint: () => atPaint,
    nodes: () => host.querySelectorAll('*').length,
    unmount: () => app.unmount(),
  }
}

for (const handle of ['button', 'item'] as const)
  test(`handle="${handle}": nodes and listeners don't grow with the item count`, async () => {
    const small = mount(500, handle)
    await frames()
    const at500 = { nodes: small.nodes(), listeners, rows: small.rows().length }
    small.unmount()
    document.body.innerHTML = ''
    listeners = 0
    const large = mount(1000, handle)
    await frames()
    expect(large.nodes()).toBe(at500.nodes)
    expect(listeners).toBe(at500.listeners)
    expect(large.rows()).toHaveLength(at500.rows)
    // One screen and a little more, from the first paint on.
    const screen = large.perScreen()
    expect(large.atPaint()).toBe(large.rows().length)
    expect(large.rows().length).toBeGreaterThanOrEqual(Math.floor(screen))
    expect(large.rows().length).toBeLessThanOrEqual(Math.ceil(screen * 1.25) + 1 + BATCH)
    // One spacer between what renders and the last row, and the list keeps its whole size.
    expect(large.host.querySelectorAll('[data-sortable-spacer]').length).toBeLessThanOrEqual(1)
    expect(large.host.scrollHeight).toBeGreaterThan(1000 * 40)
  })

test('a whole new list (a filter, a load) renders one screen, not every row it brings', async () => {
  const list = mount(20)
  await frames()
  let mounted = 0
  const watcher = new MutationObserver((records) => {
    for (const record of records)
      for (const node of record.addedNodes)
        if (node instanceof HTMLElement && node.matches('[data-sortable-item]')) mounted++
  })
  watcher.observe(list.host, { childList: true, subtree: true })
  list.items.value = Array.from({ length: 1000 }, (_, i) => ({ id: 5000 + i, title: `New ${i}` }))
  await frames()
  watcher.disconnect()
  expect(mounted).toBeLessThanOrEqual(Math.ceil(list.perScreen() * 1.25) + 2 + BATCH)
})

test('a list that loads after mount, grows, or shrinks mounts one screen each time', async () => {
  const list = mount(0)
  await frames()
  let mounted = 0
  const watcher = new MutationObserver((records) => {
    for (const record of records)
      for (const node of record.addedNodes)
        if (node instanceof HTMLElement && node.matches('[data-sortable-item]')) mounted++
  })
  watcher.observe(list.host, { childList: true, subtree: true })
  const budget = () => Math.ceil(list.perScreen() * 1.25) + 2 + BATCH
  const make = (from: number, count: number) =>
    Array.from({ length: count }, (_, i) => ({ id: from + i, title: `Task ${from + i}` }))
  list.items.value = make(0, 1000)
  await frames()
  expect(mounted).toBeLessThanOrEqual(budget())
  for (const next of [make(0, 1500), make(400, 600), make(20000, 800)]) {
    mounted = 0
    list.items.value = next
    await frames()
    expect(mounted).toBeLessThanOrEqual(budget())
  }
  watcher.disconnect()
})

test('a scroll measures the list once, not each row, and never warns of an unwindowed list', async () => {
  const warn = vi.spyOn(console, 'warn')
  const list = mount(1000)
  await frames()
  list.host.scrollTop = 400
  await frames()
  reads = 0
  list.host.scrollTop = 410
  list.host.dispatchEvent(new Event('scroll'))
  expect(reads).toBeLessThanOrEqual(3)
  for (const top of [4000, 20000, 0]) {
    list.host.scrollTop = top
    await frames()
  }
  expect(warn.mock.calls.filter(([text]) => String(text).includes('Sortable'))).toHaveLength(0)
  warn.mockRestore()
})

test('no row on screen is ever a spacer while the list scrolls', async () => {
  const { host, rows } = mount(1000)
  await frames()
  const box = rect.call(host)
  for (const top of [3000, 3150, 3300, 12000, 11950, 40000, 0]) {
    host.scrollTop = top
    await frames(2)
    for (const spacer of host.querySelectorAll('[data-sortable-spacer]')) {
      const r = rect.call(spacer)
      expect(r.bottom <= box.top || r.top >= box.bottom).toBe(true)
    }
    expect(rows().length).toBeLessThan(25)
  }
})

test('rows say where they sit in the whole list', async () => {
  const { host, rows } = mount(1000)
  await frames()
  host.scrollTop = 20000
  await frames(2)
  const row = rows()[3]!
  expect(row.getAttribute('aria-setsize')).toBe('1000')
  expect(row.getAttribute('aria-posinset')).toBe(String(Number(row.dataset.value) + 1))
})

test('unmounting looks nothing up and measures nothing', async () => {
  const { unmount } = mount(1000)
  await frames()
  queries = reads = 0
  unmount()
  expect(queries).toBe(0)
  expect(reads).toBe(0)
})

test('a row scrolled to renders its grip and content, and reorders by keyboard', async () => {
  const { host, items, rows, row } = mount(1000)
  await frames()
  host.scrollTop = 20000
  await frames(2)
  const id = Number(rows()[4]!.dataset.value)
  expect(id).toBeGreaterThan(400)
  expect(row(id)!.querySelector('.ui-sortable-handle svg')).not.toBeNull()
  expect(row(id)!.querySelector('.ui-sortable-content')!.textContent).toBe(`Task ${id}`)
  row(id)!.querySelector<HTMLElement>('.ui-sortable-handle')!.focus()
  await userEvent.keyboard('{Space}')
  await userEvent.keyboard('{ArrowUp}')
  await userEvent.keyboard('{Space}')
  await expect.poll(() => items.value.findIndex((item) => item.id === id)).toBe(id - 1)
  await nextTick()
  expect(host.querySelector('[role="status"]')!.textContent).not.toBe('')
  expect(document.activeElement).toBe(row(id)!.querySelector('.ui-sortable-handle'))
})

test('the focused row stays while it scrolls away, and Tab walks on through the rows', async () => {
  const { host, row } = mount(1000)
  await frames()
  row(2)!.querySelector<HTMLElement>('.ui-sortable-handle')!.focus()
  host.scrollTop = 30000
  await frames(2)
  expect(document.activeElement).toBe(row(2)!.querySelector('.ui-sortable-handle'))
  host.scrollTop = 0
  await frames(2)
  for (let i = 3; i < 40; i++) {
    await tab()
    expect(document.activeElement).toBe(row(i)?.querySelector('.ui-sortable-handle'))
  }
})

// In Firefox the scrolling list is itself a Tab stop.

test.skipIf(server.browser === 'firefox')(
  'Tab from before the list reaches its first row, and Shift+Tab from after it its last',
  async () => {
    const { host, row } = mount(1000)
    const before = host.insertAdjacentElement(
      'beforebegin',
      document.createElement('button'),
    ) as HTMLElement
    const after = host.insertAdjacentElement(
      'afterend',
      document.createElement('button'),
    ) as HTMLElement
    await frames()
    host.scrollTop = 20000
    await frames(2)
    before.focus()
    await tab()
    expect(document.activeElement).toBe(row(0)!.querySelector('.ui-sortable-handle'))
    await frames(2)
    await tab()
    expect(document.activeElement).toBe(row(1)!.querySelector('.ui-sortable-handle'))
    after.focus()
    await tab({ shift: true })
    expect(document.activeElement).toBe(row(999)!.querySelector('.ui-sortable-handle'))
    await frames(2)
    await tab({ shift: true })
    expect(document.activeElement).toBe(row(998)!.querySelector('.ui-sortable-handle'))
  },
)

test('a drag renders every row, autoscrolls into rows that were not rendered, and lets them go after', async () => {
  const { host, items, rows } = mount(1000)
  await frames()
  const handle = host.querySelector<HTMLElement>('.ui-sortable-handle')!
  const start = rect.call(handle)
  const box = rect.call(host)
  const pointerId = 41
  const at = { clientX: start.left + start.width / 2, clientY: start.top + start.height / 2 }
  handle.dispatchEvent(
    new PointerEvent('pointerdown', { bubbles: true, pointerId, button: 0, ...at }),
  )
  await frames(1)
  const edge = { clientX: at.clientX, clientY: box.bottom - 4 }
  window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId, ...edge }))
  await vi.waitFor(() => expect(rows()).toHaveLength(1000))
  window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId, ...edge }))
  await vi.waitFor(() => expect(host.scrollTop).toBeGreaterThan(600), { timeout: 3000 })
  window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId, ...edge }))
  await vi.waitFor(() => expect(items.value.findIndex((item) => item.id === 0)).toBeGreaterThan(15))
  await vi.waitFor(() => expect(rows().length).toBeLessThan(30))
  // The dropped row is on screen and rendered whole.
  const dropped = host.querySelector<HTMLElement>('[data-sortable-item][data-value="0"]')!
  expect(dropped.querySelector('.ui-sortable-content')!.textContent).toBe('Task 0')
})

test('a press that never drags renders nothing more', async () => {
  const { host, rows } = mount(1000, 'item')
  await frames()
  const before = rows().length
  const row = rows()[1]!
  const box = rect.call(row)
  const at = { clientX: box.left + 8, clientY: box.top + 8 }
  row.dispatchEvent(
    new PointerEvent('pointerdown', { bubbles: true, pointerId: 42, button: 0, ...at }),
  )
  await frames(1)
  expect(rows()).toHaveLength(before)
  window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 42, ...at }))
  row.click()
  await frames(1)
  expect(rows()).toHaveLength(before)
  expect(host.querySelectorAll('[data-sortable-resting]')).toHaveLength(0)
})

test('a card drags into another windowed column and lands where it was let go', async () => {
  const columns = [
    shallowRef(Array.from({ length: 500 }, (_, i) => ({ id: `a${i}`, title: `A ${i}` }))),
    shallowRef(Array.from({ length: 500 }, (_, i) => ({ id: `b${i}`, title: `B ${i}` }))),
  ]
  const board = useSortableGroup({
    onTransfer: (value, from, to) => {
      const source = columns[from.groupId as number]!
      const target = columns[to.groupId as number]!
      const card = source.value[from.index]!
      source.value = source.value.filter((item) => item !== card)
      const next = [...target.value]
      next.splice(to.index, 0, card)
      target.value = next
    },
  })
  const host = document.body.appendChild(document.createElement('div'))
  host.style.cssText = 'display: flex; gap: 16px'
  const app = createApp({
    render: () =>
      columns.map((column, groupId) =>
        h(
          'div',
          { class: 'column', style: `inline-size: 240px; block-size: ${BOX}px; overflow: auto` },
          h(Sortable as never, {
            items: column.value,
            'onUpdate:items': (next: typeof column.value) => (column.value = next),
            itemKey: 'id',
            labelKey: 'title',
            handle: 'item',
            virtualize: 40,
            group: board,
            groupId,
            motion: false,
          }),
        ),
      ),
  })
  app.mount(host)
  await frames()
  const [a, b] = [...host.querySelectorAll<HTMLElement>('.column')]
  const rendered = (column: HTMLElement) => column.querySelectorAll('[data-sortable-item]').length
  expect(rendered(a!) + rendered(b!)).toBeLessThan(60)
  const card = a!.querySelector<HTMLElement>('[data-value="a0"]')!
  const from = rect.call(card)
  const target = rect.call(b!.querySelector<HTMLElement>('[data-value="b3"]')!)
  const pointerId = 43
  card.dispatchEvent(
    new PointerEvent('pointerdown', {
      bubbles: true,
      pointerId,
      button: 0,
      clientX: from.left + 20,
      clientY: from.top + 10,
    }),
  )
  await frames(1)
  const move = (x: number, y: number) =>
    window.dispatchEvent(
      new PointerEvent('pointermove', { bubbles: true, pointerId, clientX: x, clientY: y }),
    )
  move(from.left + 40, from.top + 30)
  await frames(1)
  // Both columns render every card for the drag.
  expect(rendered(a!)).toBe(500)
  expect(rendered(b!)).toBe(500)
  move(target.left + 20, target.top + target.height / 2)
  await frames(1)
  move(target.left + 20, target.top + target.height / 2 + 1)
  await frames(1)
  window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId }))
  await vi.waitFor(() =>
    expect(columns[1]!.value.findIndex((item) => item.id === 'a0')).toBeGreaterThan(1),
  )
  expect(columns[1]!.value.findIndex((item) => item.id === 'a0')).toBeLessThan(6)
  expect(columns[0]!.value).toHaveLength(499)
  await vi.waitFor(() => expect(rendered(a!) + rendered(b!)).toBeLessThan(60))
  app.unmount()
})

for (const dir of ['ltr', 'rtl'] as const)
  test(`axis="x" (${dir}): a row of items renders what's on screen as it scrolls`, async () => {
    const items = Array.from({ length: 1000 }, (_, i) => ({ id: i, title: `T${i}` }))
    const host = document.body.appendChild(document.createElement('div'))
    host.dir = dir
    host.style.cssText = `inline-size: ${BOX}px; overflow-x: auto`
    const app = createApp({
      render: () =>
        h(
          Sortable as never,
          { items, itemKey: 'id', labelKey: 'title', axis: 'x', virtualize: 80, motion: false },
          {
            item: ({ item }: { item: { title: string } }) =>
              h('div', { style: 'inline-size: 60px' }, item.title),
          },
        ),
    })
    app.mount(host)
    await frames()
    const rows = () => host.querySelectorAll('[data-sortable-item]').length
    expect(rows()).toBeLessThan(15)
    const box = rect.call(host)
    for (const left of [4000, 12000, 30000]) {
      host.scrollLeft = dir === 'rtl' ? -left : left
      await frames(2)
      for (const spacer of host.querySelectorAll('[data-sortable-spacer]')) {
        const r = rect.call(spacer)
        expect(r.right <= box.left + 1 || r.left >= box.right - 1).toBe(true)
      }
      expect(rows()).toBeLessThan(15)
    }
    app.unmount()
  })
