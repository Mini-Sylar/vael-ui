// A hovered row that slides (a row above it leaves, `v-animate` `layout`): the highlight goes with it.
import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, shallowRef, withDirectives } from 'vue'
import { vHoverIndicator } from '../src/directives/vHoverIndicator'
import { vAnimate } from '../src/motion/vAnimate'

const MS = 300

test('the highlight follows a hovered row up when a row above it leaves', async () => {
  const items = shallowRef(['One', 'Two', 'Three'])
  const screen = await render(
    defineComponent({
      setup: () => () =>
        withDirectives(
          h(
            'div',
            { class: 'list', style: 'width: 200px; height: 200px; position: relative' },
            items.value.map((label) =>
              withDirectives(
                h(
                  'div',
                  { key: label, class: 'row', style: 'display: block; height: 32px' },
                  label,
                ),
                [[vAnimate, { layout: true, exit: { opacity: 0 }, duration: MS }]],
              ),
            ),
          ),
          [[vHoverIndicator, '.row']],
        ),
    }),
  )
  const indicator = () => document.querySelector<HTMLElement>('.list > .ui-indicator')!
  await userEvent.hover(screen.getByText('Three'))
  await vi.waitFor(() => expect(indicator().style.translate).toBe('0px 64px'))
  items.value = ['Two', 'Three']
  // It heads for where the row comes to rest as the slide starts, not once it ends.
  await vi.waitFor(() => expect(indicator().style.translate).toBe('0px 32px'), {
    timeout: MS / 2,
  })
})

test('a row above swapped for a shorter one: the highlight follows the slide', async () => {
  const items = shallowRef(['One', 'Two', 'Three'])
  const screen = await render(
    defineComponent({
      setup: () => () =>
        withDirectives(
          h('div', { class: 'list', style: 'width: 200px; height: 200px; position: relative' }, [
            items.value.includes('One')
              ? withDirectives(
                  h('div', { key: 'One', class: 'row', style: 'height: 32px' }, 'One'),
                  [[vAnimate, { layout: true, duration: MS }]],
                )
              : withDirectives(h('div', { key: 'gap', style: 'height: 8px' }), [
                  [vAnimate, { layout: true, duration: MS }],
                ]),
            ...['Two', 'Three'].map((label) =>
              withDirectives(h('div', { key: label, class: 'row', style: 'height: 32px' }, label), [
                [vAnimate, { layout: true, duration: MS }],
              ]),
            ),
          ]),
          [[vHoverIndicator, '.row']],
        ),
    }),
  )
  const indicator = () => document.querySelector<HTMLElement>('.list > .ui-indicator')!
  await userEvent.hover(screen.getByText('Three'))
  await vi.waitFor(() => expect(indicator().style.translate).toBe('0px 64px'))
  items.value = ['Two', 'Three']
  await vi.waitFor(() => expect(indicator().style.translate).toBe('0px 40px'), {
    timeout: MS / 2,
  })
})
