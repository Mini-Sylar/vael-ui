import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, nextTick, shallowRef } from 'vue'
import Tree from '../src/components/Tree/Tree.vue'
import type { TreeNode } from '../src/components/Tree/Tree.vue'
import { loadVirtualTree } from '../src/composables/lazyVirtualTree'

function folders(count: number, perFolder: number, from = 0): TreeNode[] {
  return Array.from({ length: count }, (_, i) => {
    const f = i + from
    return {
      label: `Folder ${f}`,
      value: `f${f}`,
      children: Array.from({ length: perFolder }, (_, c) => ({
        label: `Item ${f}-${c}`,
        value: `f${f}-${c}`,
      })),
    }
  })
}
const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))
const rows = () => [...document.querySelectorAll<HTMLElement>('[role="treeitem"]')]
const row = (value: string) =>
  document.querySelector<HTMLElement>(`[role="treeitem"][data-tree-value="${value}"]`)
const list = () => document.querySelector<HTMLElement>('.ui-tree-list')!
type TreeApi = { expandAll: () => void; expandNode: (v: string) => void }

async function mount(items: { value: TreeNode[] }, props: Record<string, unknown> = {}) {
  const tree = shallowRef<TreeApi | null>(null)
  await render(() =>
    h('div', { style: { blockSize: '300px', display: 'flex' } }, [
      h(Tree as never, {
        items: items.value,
        ref: (el: unknown) => (tree.value = el as TreeApi),
        ...props,
      }),
    ]),
  )
  await vi.waitFor(() => expect(rows().length).toBeGreaterThan(0))
  return tree.value!
}

test('when the tabbable row is removed, another row becomes the tab stop', async () => {
  const items = shallowRef(folders(3, 0).map(({ label, value }) => ({ label, value })))
  await mount(items)
  await vi.waitFor(() => expect(row('f0')!.tabIndex).toBe(0))
  items.value = items.value.slice(1)
  await vi.waitFor(() => expect(row('f0')).toBeNull())
  await nextTick()
  expect(rows().filter((el) => el.tabIndex === 0)).toHaveLength(1)
})

test('sticky folder rows are marked stuck as the list scrolls', async () => {
  const items = shallowRef(folders(3, 30))
  const tree = await mount(items, { stickyScroll: true, motion: false })
  tree.expandNode('f0')
  await vi.waitFor(() => expect(row('f0-29')).not.toBeNull())
  await frame()
  expect(row('f0')!.hasAttribute('data-stuck')).toBe(false)
  list().scrollTop = 300
  await vi.waitFor(() => expect(row('f0')!.hasAttribute('data-stuck')).toBe(true))
})

test('a sticky folder pushed down by new rows above it is no longer marked stuck, with no scroll', async () => {
  const items = shallowRef(folders(2, 30))
  const tree = await mount(items, { stickyScroll: true, motion: false })
  tree.expandNode('f0')
  tree.expandNode('f1')
  await vi.waitFor(() => expect(row('f1-29')).not.toBeNull())
  list().style.overflowAnchor = 'none'
  list().scrollTop += row('f1-5')!.getBoundingClientRect().top - list().getBoundingClientRect().top
  await frame()
  await frame()
  await vi.waitFor(() => expect(row('f1')!.hasAttribute('data-stuck')).toBe(true))
  const [first, second] = items.value
  items.value = [
    { ...first!, children: [...first!.children!, ...folders(1, 30, 9)[0]!.children!] },
    second!,
  ]
  await vi.waitFor(() => expect(row('f9-29')).not.toBeNull())
  await vi.waitFor(() => expect(row('f1')!.hasAttribute('data-stuck')).toBe(false))
})

test('in a large tree, a row scrolled away and back is still the tab stop', async () => {
  await loadVirtualTree()
  const items = shallowRef(folders(40, 50))
  const tree = await mount(items)
  tree.expandAll()
  await vi.waitFor(() => expect(document.querySelector('.ui-tree-rows--virtual')).not.toBeNull())
  await frame()
  row('f0')!.focus()
  for (let i = 0; i < 4; i++) await userEvent.keyboard('{ArrowDown}')
  await vi.waitFor(() => expect(document.activeElement).toBe(row('f0-3')))
  expect(row('f0-3')!.tabIndex).toBe(0)
  ;(document.activeElement as HTMLElement | null)?.blur()
  list().scrollTop = 1500 * 33
  await vi.waitFor(() => expect(row('f0-3')).toBeNull())
  list().scrollTop = 0
  await vi.waitFor(() => expect(row('f0-3')).not.toBeNull())
  await frame()
  expect(row('f0-3')!.tabIndex).toBe(0)
  expect(rows().filter((el) => el.tabIndex === 0)).toHaveLength(1)
})

test('a tree that becomes a flat list from code gives a focused child row its focus back', async () => {
  await loadVirtualTree()
  const items = shallowRef(folders(12, 50))
  const tree = await mount(items)
  for (let f = 0; f < 9; f++) tree.expandNode(`f${f}`)
  await vi.waitFor(() => expect(rows().length).toBe(12 + 9 * 50))
  row('f8-10')!.focus()
  tree.expandNode('f9')
  await vi.waitFor(() => expect(document.querySelector('.ui-tree-rows--virtual')).not.toBeNull())
  await vi.waitFor(() => expect(document.activeElement).toBe(row('f8-10')))
})
