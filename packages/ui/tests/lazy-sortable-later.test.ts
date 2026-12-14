import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, nextTick, shallowRef } from 'vue'
import Tree from '../src/components/Tree/Tree.vue'

// Counts loads of the drag engine.
const engine = vi.hoisted(() => ({ loads: 0 }))
vi.mock('../src/composables/useSortable', async (importOriginal) => {
  engine.loads++
  return importOriginal()
})

test('a tree that turns reordering on after mounting loads the drag engine then', async () => {
  const reorderable = shallowRef(false)
  const items = [
    { label: 'One', value: 1 },
    { label: 'Two', value: 2 },
  ]
  const screen = await render(() => h(Tree as never, { items, reorderable: reorderable.value }))
  await new Promise((resolve) => setTimeout(resolve, 50))
  expect(engine.loads).toBe(0)
  reorderable.value = true
  await nextTick()
  await vi.waitFor(() => expect(engine.loads).toBe(1))
  screen.unmount()
})
