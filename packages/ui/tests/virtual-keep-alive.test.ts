// A page kept alive leaves the document: its scroll boxes go back to the top with no scroll event.
import '../src/style.css'
import { expect, test } from 'vitest'
import { h, KeepAlive, shallowRef } from 'vue'
import type { VNode } from 'vue'
import { render } from 'vitest-browser-vue'
import Sortable from '../src/components/Sortable/Sortable.vue'
import Tree from '../src/components/Tree/Tree.vue'
import DataTableVirtualizeFixture from './fixtures/DataTableVirtualizeFixture.vue'
import VirtualPage from './fixtures/VirtualPage.vue'

const rows = Array.from({ length: 1000 }, (_, id) => ({ id, name: `Row ${id}` }))
const Away = { render: () => h('p', 'Away') }
const page = (draw: () => VNode) => ({
  render: () => h('div', { class: 'box', style: 'block-size: 300px; overflow-y: auto' }, [draw()]),
})

const pages: [name: string, page: object][] = [
  ['useVirtualizer', { render: () => h(VirtualPage) }],
  ['useVirtualizer, dynamic', { render: () => h(VirtualPage, { dynamic: true }) }],
  [
    'Sortable',
    page(() =>
      h(
        Sortable as never,
        { items: rows, itemKey: 'id', virtualize: true },
        { item: ({ item }: { item: { name: string } }) => item.name },
      ),
    ),
  ],
  [
    'Tree',
    page(() =>
      h(Tree as never, {
        items: rows.map((row) => ({ value: String(row.id), label: row.name })),
        virtualize: true,
      }),
    ),
  ],
  ['DataTable', { render: () => h(DataTableVirtualizeFixture, { rowCount: 1000 }) }],
]

const scroller = () =>
  [...document.querySelectorAll<HTMLElement>('*')].find(
    (el) =>
      el.scrollHeight > el.clientHeight + 1000 &&
      ['auto', 'scroll'].includes(getComputedStyle(el).overflowY),
  )
/** The rows a person sees in the scroll box. */
function seen(): string[] {
  const box = scroller()
  if (!box) return []
  const { top, bottom } = box.getBoundingClientRect()
  const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT)
  const found: string[] = []
  while (walker.nextNode()) {
    const text = walker.currentNode.textContent!.trim()
    const rect = walker.currentNode.parentElement!.getBoundingClientRect()
    if (/^Row \d+$/.test(text) && rect.bottom > top && rect.top < bottom) found.push(text)
  }
  return found
}

test.for(pages)('%s shows its rows on coming back to its page', async ([, Page]) => {
  const away = shallowRef(false)
  await render({ render: () => h(KeepAlive, () => h(away.value ? Away : Page)) })
  await expect.poll(seen).toContain('Row 1')
  scroller()!.scrollTop = 12_000
  await expect.poll(() => seen().length > 3 && !seen().includes('Row 1')).toBe(true)

  away.value = true
  await expect.poll(() => document.body.textContent).toContain('Away')
  await new Promise(requestAnimationFrame)
  await new Promise(requestAnimationFrame)
  away.value = false
  await expect.poll(scroller).toBeTruthy()
  await expect.poll(() => (scroller()!.scrollTop === 0 ? seen() : ['Row 1'])).toContain('Row 1')
  expect(seen().length).toBeGreaterThan(3)
})

test('a box hidden with v-show shows its rows on coming back', async () => {
  const shown = shallowRef(true)
  await render({
    render: () => h('div', { style: { display: shown.value ? '' : 'none' } }, [h(VirtualPage)]),
  })
  await expect.poll(seen).toContain('Row 1')
  scroller()!.scrollTop = 12_000
  await expect.poll(() => seen().length > 3 && !seen().includes('Row 1')).toBe(true)
  shown.value = false
  await expect.poll(() => scroller()).toBeUndefined()
  await new Promise(requestAnimationFrame)
  shown.value = true
  await expect.poll(() => seen().length).toBeGreaterThan(3)
})
