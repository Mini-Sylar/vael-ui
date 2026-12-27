// Safari's scroll misses a refresh each time rows change, so a virtual list swaps them in batches
// there. Other browsers swap a row at a time, as before.
import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, nextTick } from 'vue'
import { WEBKIT } from '../src/composables/dom'
import { inBatches, ROW_BATCH } from '../src/composables/listScroll'
import { Sortable, Tree } from '../src/index'
import VirtualizerFixture from './fixtures/VirtualizerFixture.vue'

const frame = () => new Promise(requestAnimationFrame)
const ROWS = 24

/** How often the rows change over a scroll of 24 rows, one at a time, and whether they filled the box. */
async function scrollRows(box: HTMLElement, row: string, pitch: number) {
  const seen = () => [...box.querySelectorAll<HTMLElement>(row)]
  const ids = () =>
    seen()
      .map((el) => el.textContent?.trim())
      .join()
  box.scrollTop = pitch * 40
  await frame()
  await nextTick()
  await frame()
  let changes = 0
  let last = ids()
  let gaps = 0
  for (let i = 1; i <= ROWS; i++) {
    box.scrollTop = pitch * (40 + i)
    await frame()
    await nextTick()
    await frame()
    if (ids() !== last) changes++
    last = ids()
    const view = box.getBoundingClientRect()
    const rects = seen().map((el) => el.getBoundingClientRect())
    if (Math.min(...rects.map((r) => r.top)) > view.top + 1) gaps++
    if (Math.max(...rects.map((r) => r.bottom)) < view.bottom - 1) gaps++
  }
  return { changes, gaps }
}

test('a batch holds the window it was asked for, inside the list', () => {
  for (const [start, end, total] of [
    [0, 1, 1],
    [5, 23, 24],
    [7, 9, 1000],
  ] as const) {
    const batch = inBatches(start, end, total)
    expect(batch.start).toBeLessThanOrEqual(start)
    expect(batch.end).toBeGreaterThanOrEqual(end)
    expect(batch.end).toBeLessThanOrEqual(total)
  }
  expect(ROW_BATCH).toBe(WEBKIT ? 4 : 1)
})

const most = Math.ceil(ROWS / ROW_BATCH) * (WEBKIT ? 2 : 1)

test('useVirtualizer changes its rows once a batch', async () => {
  const screen = await render(VirtualizerFixture, { props: { itemSize: 40 } })
  const box = screen.getByTestId('container').element() as HTMLElement
  const { changes, gaps } = await scrollRows(box, '[data-virtual-index]', 40)
  expect(gaps).toBe(0)
  expect(changes).toBeGreaterThan(0)
  expect(changes).toBeLessThanOrEqual(most)
})

const items = Array.from({ length: 300 }, (_, n) => ({ label: `Row ${n}`, value: n }))
const boxed = (child: () => unknown) => ({
  render: () =>
    h('div', { id: 'box', style: 'block-size:200px;overflow-y:auto' }, [child()] as never),
})

test('Sortable changes its rows once a batch', async () => {
  await render(
    boxed(() =>
      h(Sortable as never, { items, itemKey: 'value', labelKey: 'label', virtualize: true }),
    ),
  )
  const box = document.querySelector<HTMLElement>('#box')!
  await frame()
  const [a, b] = [...box.querySelectorAll('[data-sortable-item]')].map(
    (el) => el.getBoundingClientRect().top,
  )
  const { changes, gaps } = await scrollRows(box, '[data-sortable-item]', b! - a!)
  expect(gaps).toBe(0)
  expect(changes).toBeGreaterThan(0)
  expect(changes).toBeLessThanOrEqual(most)
})

// Enough rows that Tree draws only those in view.
const many = Array.from({ length: 2000 }, (_, n) => ({ label: `Row ${n}`, value: n }))
test('Tree changes its rows once a batch', async () => {
  await render(boxed(() => h(Tree as never, { items: many })))
  const box = document.querySelector<HTMLElement>('#box')!
  await vi.waitFor(() => expect(box.querySelector('.ui-tree-rows--virtual')).not.toBeNull())
  await frame()
  const [a, b] = [...box.querySelectorAll('[role="treeitem"]')].map(
    (el) => el.getBoundingClientRect().top,
  )
  const { changes, gaps } = await scrollRows(box, '[role="treeitem"]', b! - a!)
  expect(gaps).toBe(0)
  expect(changes).toBeGreaterThan(0)
  expect(changes).toBeLessThanOrEqual(most)
})
