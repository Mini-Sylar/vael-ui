import '../src/style.css'
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h } from 'vue'
import Button from '../src/components/Button/Button.vue'
import Toolbar from '../src/components/Toolbar/Toolbar.vue'
import Separator from '../src/components/Separator/Separator.vue'

test('horizontal (default): role=separator, no aria-orientation, no text spans', async () => {
  const screen = await render(Separator)
  const el = screen.container.querySelector('.ui-separator')!
  expect(el.getAttribute('role')).toBe('separator')
  expect(el.getAttribute('aria-orientation')).toBeNull()
  expect(el.querySelector('.ui-separator-text')).toBeNull()
})

test('vertical: aria-orientation="vertical"', async () => {
  const screen = await render(Separator, { props: { orientation: 'vertical' } })
  expect(screen.container.querySelector('.ui-separator')!.getAttribute('aria-orientation')).toBe(
    'vertical',
  )
})

test('slot content renders as a centered label flanked by two line spans', async () => {
  const screen = await render(Separator, { slots: { default: 'OR' } })
  const el = screen.container.querySelector('.ui-separator')!
  expect(el.querySelectorAll('.ui-separator-line').length).toBe(2)
  await expect.element(el.querySelector<HTMLElement>('.ui-separator-text')!).toHaveTextContent('OR')
})

test('a vertical Separator shows between the buttons of a Toolbar, and keeps a size of its own', async () => {
  const line = (style?: string) => h(Separator, { orientation: 'vertical', style })
  const screen = await render(() =>
    h(Toolbar, { 'aria-label': 'Format' }, () => [
      h(Button, () => 'Bold'),
      line(),
      h(Button, () => 'Left'),
      line('block-size: 9px'),
    ]),
  )
  const [shown, own] = Array.from(screen.container.querySelectorAll('.ui-separator'), (el) =>
    el.getBoundingClientRect(),
  )
  expect(shown!.height).toBe(20)
  expect(shown!.width).toBe(1)
  expect(own!.height).toBe(9)
})
