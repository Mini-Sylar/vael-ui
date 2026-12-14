import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, nextTick, shallowRef } from 'vue'
import Tree from '../src/components/Tree/Tree.vue'
import type { TreeNode } from '../src/components/Tree/Tree.vue'

// Its own file: the flat list's code loads once per page, so here it hasn't loaded yet.
const folders: TreeNode[] = Array.from({ length: 9 }, (_, f) => ({
  label: `Folder ${f}`,
  value: `f${f}`,
  children: Array.from({ length: 50 }, (_, c) => ({
    label: `Item ${f}-${c}`,
    value: `f${f}-${c}`,
  })),
}))
const leaves: TreeNode[] = Array.from({ length: 60 }, (_, i) => ({
  label: `Leaf ${i}`,
  value: `l${i}`,
}))

test('a scrolled tree growing past 500 rows before the flat list loads shows the rows where it was', async () => {
  const items = shallowRef(folders)
  const tree = shallowRef<{ expandAll: () => void } | null>(null)
  await render(() =>
    h('div', { style: { blockSize: '300px', display: 'flex' } }, [
      h(Tree as never, { items: items.value, ref: (el: unknown) => (tree.value = el as never) }),
    ]),
  )
  tree.value!.expandAll()
  const list = document.querySelector<HTMLElement>('.ui-tree-list')!
  await vi.waitFor(() => expect(document.querySelectorAll('[role="treeitem"]').length).toBe(459))
  list.scrollTop = 300 * 33
  items.value = [...folders, ...leaves]
  await nextTick()
  expect(document.querySelector('[role="tree"][aria-busy="true"]')).not.toBeNull()
  const first = document.querySelector<HTMLElement>('[role="treeitem"]')!
  expect(first.dataset.treeValue).not.toBe('f0')
})
