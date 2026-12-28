// A popover whose content swaps to a smaller view: the old one leaves whole, clipped by the panel
// as it shrinks, with no scrollbar in between.
import '../src/style.css'
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, nextTick, shallowRef } from 'vue'
import Popover from '../src/components/Popover/Popover.vue'

test('the leaving view is not cut off by the new one’s size', async () => {
  const view = shallowRef('big')
  const sizes = { big: '400px', small: '160px' } as Record<string, string>
  const popover = () =>
    h(
      Popover as never,
      {
        open: true,
        motion: { swap: 'sync' },
        ui: { body: { class: 'body', style: { overflowY: 'auto' } } },
      },
      {
        trigger: () => h('button', 'Open'),
        default: () =>
          h('div', { key: view.value, class: 'view', style: { inlineSize: sizes[view.value] } }, [
            view.value,
          ]),
      },
    )
  await render(popover, { global: { stubs: { transition: false } } })
  const body = () => document.querySelector<HTMLElement>('.body')!
  await expect.poll(() => body()?.getAnimations().length).toBe(0)
  await new Promise((resolve) => setTimeout(resolve, 500))
  expect(getComputedStyle(body()).overflowY).toBe('auto')

  view.value = 'small'
  await nextTick()
  await new Promise(requestAnimationFrame)
  expect(document.querySelectorAll('.view')).toHaveLength(2)
  expect(getComputedStyle(body()).overflowY).toBe('visible')

  await expect.poll(() => document.querySelectorAll('.view').length).toBe(1)
  expect(getComputedStyle(body()).overflowY).toBe('auto')
})
