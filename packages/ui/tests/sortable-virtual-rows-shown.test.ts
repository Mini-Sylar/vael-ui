// A virtual Sortable with list motion: rows the window adds while the motion code still loads
// were left hidden for good, so a board column showed a gap you could click but not see.
// Its own file: the motion code must load cold, as on an app's first page.
import '../src/style.css'
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, ref } from 'vue'
import Sortable from '../src/components/Sortable/Sortable.vue'

type Row = { id: string; tall: boolean }
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const hidden = () =>
  [...document.querySelectorAll<HTMLElement>('[data-sortable-item]')]
    .filter((row) => getComputedStyle(row).opacity !== '1')
    .map((row) => row.dataset.value)

test('every row the window renders is shown, on mount and as rows arrive later', async () => {
  const open = ['a', 'b', 'c'].map((id) => ({ id, tall: true }))
  const done = ['w', 'x', 'y', 'z'].map((id) => ({ id, tall: false }))
  const items = ref<Row[]>(open)
  await render(
    {
      setup: () => () =>
        h(
          'div',
          { style: 'display: flex; flex-direction: column; max-height: 800px; overflow: auto' },
          [
            h(
              Sortable as never,
              {
                items: items.value,
                itemKey: 'id',
                virtualize: true,
                motion: { exit: { item: { opacity: 0 } } },
              },
              {
                item: ({ item }: { item: Row }) =>
                  h('article', { style: `block-size: ${item.tall ? 130 : 44}px` }, item.id),
              },
            ),
          ],
        ),
    },
    { global: { stubs: { 'transition-group': false } } },
  )
  await wait(700)
  expect(document.querySelectorAll('[data-sortable-item]')).toHaveLength(3)
  expect(hidden()).toEqual([])
  // Finished tasks loading after the open ones, in their places among them.
  items.value = [open[0]!, done[0]!, open[1]!, done[1]!, done[2]!, done[3]!, open[2]!]
  await wait(700)
  expect(document.querySelectorAll('[data-sortable-item]')).toHaveLength(7)
  expect(hidden()).toEqual([])
})
