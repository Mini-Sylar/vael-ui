// A row moved from the keyboard keeps focus: rendering the new order moves its node, and a moved
// node loses focus. Without it, a second move starts from the top of the page.
import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, ref } from 'vue'
import Sortable from '../src/components/Sortable/Sortable.vue'
import { useSortableGroup } from '../src/composables/useSortableGroup'

for (const props of [
  { handle: 'button' },
  { handle: 'item' },
  { handle: 'item', virtualize: true },
  { handle: 'item', previewMode: 'clone' },
])
  for (const keys of ['{ArrowDown}{ArrowDown}', '{ArrowDown}{ArrowDown}{ArrowDown}{ArrowUp}'])
    test(`${JSON.stringify(props)} ${keys}`, async () => {
      const items = ref(['a', 'b', 'c', 'd', 'e'].map((value) => ({ value, label: value })))
      await render(() =>
        h(Sortable as never, {
          ...props,
          items: items.value,
          'onUpdate:items': (now: typeof items.value) => (items.value = now),
        }),
      )
      const at = () =>
        document.activeElement?.closest<HTMLElement>('[data-sortable-item]')?.dataset.value
      const row = document.querySelector<HTMLElement>('[data-sortable-item]')!
      ;(props.handle === 'item' ? row : row.querySelector<HTMLElement>('button')!).focus()
      await userEvent.keyboard(`[Space]${keys}[Space]`)
      await expect.poll(() => items.value.map((item) => item.value).join('')).toBe('bcade')
      await expect.poll(at).toBe('a')
    })

test('into another list, focus goes to the row, not to a button inside its card', async () => {
  const lists = ref({ a: [{ value: 'x', label: 'x' }], b: [{ value: 'y', label: 'y' }] })
  const board = {
    setup() {
      const group = useSortableGroup({
        onTransfer(_, from, to) {
          const [item] = lists.value[from.groupId as 'a'].splice(from.index, 1)
          lists.value[to.groupId as 'b'].splice(to.index, 0, item!)
        },
      })
      return () =>
        h(
          'div',
          { style: 'display: flex' },
          (['a', 'b'] as const).map((id) =>
            h(
              Sortable as never,
              { handle: 'item', group, groupId: id, items: lists.value[id], style: 'width: 9rem' },
              { item: () => h('p', [h('button', 'Open')]) },
            ),
          ),
        )
    },
  }
  await render(board)
  document.querySelector<HTMLElement>('[data-value="x"]')!.focus()
  await userEvent.keyboard('[Space]{ArrowRight}[Space]')
  await expect.poll(() => lists.value.b.length).toBe(2)
  await expect.poll(() => (document.activeElement as HTMLElement | null)?.dataset.value).toBe('x')
})
