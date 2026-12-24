// The selected pill keeps to the list's padding on every side, as its tab does.
import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h } from 'vue'
import Tabs from '../src/components/Tabs/Tabs.vue'

async function open(props: Record<string, unknown>) {
  render(() => h(Tabs as never, { items: ['one', 'two'], active: 'two', ...props }))
  const list = document.querySelector<HTMLElement>('[role="tablist"]')!
  await vi.waitFor(() => expect(list.hasAttribute('data-indicator-placed')).toBe(true))
  const box = (selector: string) => {
    const { left, top, width, height } = list.querySelector(selector)!.getBoundingClientRect()
    return [left, top, width, height].map(Math.round)
  }
  return {
    list,
    pill: () => box('.ui-tabs-indicator'),
    tab: () => box('[aria-selected="true"]'),
  }
}

test.each(['horizontal', 'vertical'])(
  'a padded %s list: the pill is its tab',
  async (orientation) => {
    const { pill, tab } = await open({
      orientation,
      motion: false,
      ui: { list: { style: { padding: '6px 10px 4px' } } },
    })
    await vi.waitFor(() => expect(pill()).toEqual(tab()))
  },
)

test('padding that changes with the room it has is followed', async () => {
  const style = { inlineSize: '300px', boxSizing: 'border-box' }
  const { list, pill, tab } = await open({ motion: false, ui: { list: { style } } })
  list.style.padding = '8px'
  await vi.waitFor(() => expect(pill()).toEqual(tab()))
})

test('an underline stays on the list edge, and your own inset wins', async () => {
  const { list } = await open({
    motion: false,
    indicator: 'underline',
    ui: { list: { style: { padding: '6px' } } },
  })
  const line = list.querySelector('.ui-tabs-indicator')!.getBoundingClientRect()
  expect(Math.round(line.bottom)).toBe(Math.round(list.getBoundingClientRect().bottom))
  document.body.innerHTML = ''
  const own = await open({
    motion: false,
    ui: { list: { style: { padding: '6px' } }, indicator: { style: { insetBlock: '1px' } } },
  })
  expect(getComputedStyle(own.list.querySelector('.ui-tabs-indicator')!).top).toBe('1px')
})
