// The contrast labels over the indicator copy the buttons' markup without a Button each, unless a
// shared button style animates them, and draw exactly what label Buttons drew.
import '../src/style.css'
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, nextTick } from 'vue'
import type { ComponentPublicInstance } from 'vue'
import Pagination from '../src/components/Pagination/Pagination.vue'
import Button from '../src/components/Button/Button.vue'
import ConfigProvider from '../src/components/ConfigProvider/ConfigProvider.vue'

let buttons = 0
const counting = {
  beforeMount(this: ComponentPublicInstance) {
    if ((this.$options as { __name?: string }).__name === 'Button') buttons++
  },
}
const global = { mixins: [counting] }
const strip = (html: string) => html.replace(/<!--[^]*?-->/g, '').replace(/ class=""/g, '')
const labels = (root: Element) => root.querySelector('.ui-pagination-indicator-labels')!

test('only the real controls are Buttons', async () => {
  buttons = 0
  // Pages 1–5, an ellipsis and 20: six page buttons and four nav buttons. Was 20 with the labels.
  await render(() => h(Pagination, { page: 3, total: 200 }), { global })
  await nextTick()
  expect(buttons).toBe(10)
})

test.each([
  ['', {}],
  [', with a themed content part', { content: 'c' }],
])('a label is the markup a label Button renders, theme and ui included%s', async (_, content) => {
  const theme = {
    button: {
      ui: { root: { class: 'r', style: { color: 'red' } }, inner: 'i', label: 'l', ...content },
    },
  }
  const view = (motion?: object) => () =>
    h(ConfigProvider as never, { theme, motion }, () =>
      h(Pagination, { page: 3, total: 200, ui: { button: { class: 'b', style: { padding: 0 } } } }),
    )
  const plain = await render(view(), { global })
  await nextTick()
  const copied = strip(labels(plain.container).innerHTML)
  plain.unmount()
  buttons = 0
  // A shared button style can animate a Button's appearance: the labels are Buttons again.
  const styled = await render(view({ version: 1, button: { states: {} } }), { global })
  await nextTick()
  expect(buttons).toBe(20)
  expect(copied).toBe(strip(labels(styled.container).innerHTML))
})

test('with the provider motion off, a label is marked as a Button is', async () => {
  const screen = await render(() =>
    h(ConfigProvider as never, { motion: false }, () => h(Pagination, { page: 2, total: 50 })),
  )
  await nextTick()
  const copy = labels(screen.container).querySelector('.ui-button')!
  const real = await render(() =>
    h(ConfigProvider as never, { motion: false }, () => h(Button, { icon: true })),
  )
  await nextTick()
  expect(copy.getAttribute('data-motion')).toBe('off')
  expect(real.container.querySelector('.ui-button')!.getAttribute('data-motion')).toBe('off')
})
