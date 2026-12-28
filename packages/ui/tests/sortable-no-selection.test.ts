import '../src/style.css'
import { expect, test } from 'vitest'
import { createApp, h } from 'vue'
import Sortable from '../src/components/Sortable/Sortable.vue'

// Safari goes on selecting from the pressed text, through every card the held one passes.
test('a pressed row starts no text selection, and one can start again after', () => {
  const host = document.body.appendChild(document.createElement('div'))
  const app = createApp(() =>
    h(
      Sortable as never,
      {
        items: [{ id: 'One word' }, { id: 'Two words' }],
        itemKey: 'id',
        labelKey: 'id',
        handle: 'item',
      },
      { item: ({ item }: { item: { id: string } }) => h('p', item.id) },
    ),
  )
  app.mount(host)
  const text = host.querySelector('p')!
  const starts = () =>
    text.dispatchEvent(new Event('selectstart', { bubbles: true, cancelable: true }))
  const pointer = (type: string) =>
    text.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 3, button: 0 }))
  expect(starts()).toBe(true)
  pointer('pointerdown')
  expect(starts()).toBe(false)
  pointer('pointerup')
  expect(starts()).toBe(true)
  app.unmount()
  host.remove()
})
