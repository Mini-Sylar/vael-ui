// A button's contents stay inside it, so a list that ends in one gets no scrollbar.
import { afterEach, expect, test } from 'vitest'
import { cleanup, render } from 'vitest-browser-vue'
import '../src/style.css'
import Button from '../src/components/Button/Button.vue'

afterEach(cleanup)

test.each(['sm', 'md', 'lg'] as const)('nothing hangs out of a %s button', async (size) => {
  const { container } = await render(Button, {
    props: { size, block: true },
    slots: { default: 'Typing' },
  })
  container.style.overflow = 'auto'
  expect(container.scrollHeight).toBe(container.clientHeight)
  const inner = container.querySelector('.ui-button-inner')!.getBoundingClientRect()
  const root = container.querySelector('.ui-button')!.getBoundingClientRect()
  expect(inner.top + inner.bottom).toBeCloseTo(root.top + root.bottom, 1)
})
