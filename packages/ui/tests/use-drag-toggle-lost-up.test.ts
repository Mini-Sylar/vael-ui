import '../src/style.css'
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, ref, shallowRef } from 'vue'
import { useDragToggle } from '../src/composables/useDragToggle'

test('a press let go where the page could not hear it ends the drag at the next move', async () => {
  const selected = ref<number[]>([])
  await render(
    defineComponent(() => {
      const box = shallowRef<HTMLElement | null>(null)
      useDragToggle({ el: box, selected })
      return () =>
        h(
          'div',
          { ref: box },
          [0, 1, 2, 3].map((i) => h('button', { id: `t${i}` }, String(i))),
        )
    }),
  )
  const send = (type: string, i: number, buttons: number) =>
    document
      .getElementById(`t${i}`)!
      .dispatchEvent(
        new PointerEvent(type, { bubbles: true, pointerId: 3, pointerType: 'mouse', buttons }),
      )
  send('pointerdown', 0, 1)
  send('pointermove', 1, 1)
  expect(selected.value).toEqual([0, 1])
  send('pointermove', 3, 0)
  expect(selected.value).toEqual([0, 1])
  expect(document.documentElement.style.userSelect).toBe('')
})
