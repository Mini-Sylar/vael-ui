// A wrapper (Dialog, Menu) answers its panel with its own v-model and re-emits once: the parent's
// listener never reaches the panel too.
import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h } from 'vue'
import type { Component } from 'vue'
import Drawer from '../src/components/Drawer/Drawer.vue'
import Dialog from '../src/components/Dialog/Dialog.vue'
import Menu from '../src/components/Menu/Menu.vue'

for (const [name, C] of [
  ['Drawer', Drawer],
  ['Dialog', Dialog],
] as const)
  test(`${name}: one outside click emits once while the parent hasn't answered`, async () => {
    const calls: boolean[] = []
    const screen = await render(
      defineComponent({
        setup: () => () =>
          h(
            C as any,
            {
              open: true,
              closeOnOverlay: true,
              showClose: false,
              'onUpdate:open': (v: boolean) => calls.push(v),
            },
            { default: () => h('p', 'body') },
          ),
      }),
    )
    await new Promise((r) => setTimeout(r, 800))
    await userEvent.click(document.body, { position: { x: 10, y: 10 } })
    await new Promise((r) => setTimeout(r, 600))
    expect(calls).toEqual([false])
    screen.unmount()
  })

test('Menu: Escape emits once', async () => {
  const calls: boolean[] = []
  const screen = await render(
    defineComponent({
      setup: () => () =>
        h(
          Menu as Component,
          { open: true, items: [{ label: 'A' }], 'onUpdate:open': (v: boolean) => calls.push(v) },
          { trigger: () => h('button', 'T') },
        ),
    }),
  )
  await new Promise((r) => setTimeout(r, 500))
  await userEvent.keyboard('{Escape}')
  await new Promise((r) => setTimeout(r, 400))
  expect(calls).toEqual([false])
  screen.unmount()
})
