// One Menu opened from many buttons: `triggerEl` moves, and only the current one carries the menu's id.
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, nextTick, shallowRef } from 'vue'
import type { Component } from 'vue'
import Menu from '../src/components/Menu/Menu.vue'

test('a menu that moves between triggers gives its id to one at a time', async () => {
  const trigger = shallowRef<HTMLElement | null>(null)
  const open = shallowRef(false)
  const screen = await render(
    defineComponent(() => () => [
      h('button', { 'data-testid': 'a' }, 'A'),
      h('button', { 'data-testid': 'b' }, 'B'),
      h(Menu as Component, {
        open: open.value,
        triggerEl: trigger.value,
        items: [{ value: 1, label: 'One' }],
      }),
    ]),
  )
  const a = screen.getByTestId('a').element() as HTMLElement
  const b = screen.getByTestId('b').element() as HTMLElement
  trigger.value = a
  open.value = true
  await nextTick()
  expect(a.id).not.toBe('')
  trigger.value = b
  await nextTick()
  expect(b.id).not.toBe('')
  expect(a.id).toBe('')
})
