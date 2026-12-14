// --ui-button-px sets a Button's side padding and keeps the icon side 2px tighter.
import '../src/style.css'
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h } from 'vue'
import Button from '../src/components/Button/Button.vue'

const icon = () => h('svg', { width: 16, height: 16 })

async function pads(props: Record<string, unknown>, label: string | null, leading = false) {
  const { container } = await render({
    render: () =>
      h(Button, props, {
        ...(label ? { default: () => label } : {}),
        ...(leading ? { leading: icon } : {}),
      }),
  })
  const style = getComputedStyle(container.querySelector<HTMLElement>('.ui-button')!)
  return [parseFloat(style.paddingInlineStart), parseFloat(style.paddingInlineEnd)]
}

test('unset, each size keeps its padding: 13, 17 and 21px, the icon side 2px less', async () => {
  expect(await pads({ size: 'sm' }, 'Save')).toEqual([13, 13])
  expect(await pads({ size: 'md' }, 'Save')).toEqual([17, 17])
  expect(await pads({ size: 'lg' }, 'Save')).toEqual([21, 21])
  expect(await pads({ size: 'sm' }, 'Save', true)).toEqual([11, 13])
})

test('set, it is the label side and the icon side stays 2px tighter', async () => {
  const style = { '--ui-button-px': '8px' }
  expect(await pads({ size: 'sm', style }, 'Add tag')).toEqual([8, 8])
  expect(await pads({ size: 'sm', style }, 'Add tag', true)).toEqual([6, 8])
  expect(await pads({ size: 'lg', style }, 'Add tag', true)).toEqual([6, 8])
})

test('set on an element around them, every Button inside follows', async () => {
  const { container } = await render({
    render: () =>
      h('div', { style: { '--ui-button-px': '10px' } }, [
        h(Button, { size: 'md' }, { default: () => 'One', leading: icon }),
      ]),
  })
  const style = getComputedStyle(container.querySelector<HTMLElement>('.ui-button')!)
  expect([parseFloat(style.paddingInlineStart), parseFloat(style.paddingInlineEnd)]).toEqual([
    8, 10,
  ])
})

test('a lone leading icon sits centred: even padding, set or not', async () => {
  expect(await pads({ size: 'sm', 'aria-label': 'Add' }, null, true)).toEqual([13, 13])
  expect(
    await pads({ size: 'sm', 'aria-label': 'Add', style: { '--ui-button-px': '8px' } }, null, true),
  ).toEqual([8, 8])
})
