// No style.css here: an app loads only what it uses, and v-draggable on its own is the case.
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, ref, withDirectives } from 'vue'
import { vDraggable } from '../src/directives/vDraggable'

test("v-draggable's copy keeps the row's look: none of the browser's popover box", async () => {
  const items = ref(['a', 'b', 'c'])
  const { container } = await render(
    defineComponent(
      () => () =>
        withDirectives(
          h(
            'ul',
            { style: 'color: rgb(200, 0, 0); inline-size: 200px' },
            items.value.map((item) =>
              h('li', { key: item, style: 'position: relative; block-size: 40px' }, item),
            ),
          ),
          [[vDraggable, items.value]],
        ),
    ),
  )
  const row = container.querySelector('li')!
  const box = row.getBoundingClientRect()
  const at = (type: string, y: number) =>
    row.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        pointerId: 1,
        button: 0,
        clientX: box.left + 20,
        clientY: y,
      }),
    )
  at('pointerdown', box.top + 10)
  at('pointermove', box.top + 40)
  await expect.poll(() => document.querySelector('[data-sortable-preview]')).toBeTruthy()
  const look = getComputedStyle(document.querySelector('[data-sortable-preview]')!)
  const own = getComputedStyle(row)
  for (const prop of ['overflow', 'borderTopWidth', 'paddingTop', 'backgroundColor'] as const)
    expect([prop, look[prop]]).toEqual([prop, own[prop]])
  at('pointerup', box.top + 40)
})
