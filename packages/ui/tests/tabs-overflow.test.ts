// A tab row wider than its space scrolls inside it, and both highlights follow the scroll.
import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { userEvent } from 'vitest/browser'
import { h, shallowRef } from 'vue'
import Tabs from '../src/components/Tabs/Tabs.vue'

test('fifteen tabs in a narrow box scroll inside it; End reaches the last, with its indicator', async () => {
  const items = Array.from({ length: 15 }, (_, i) => `tab-${i + 1}`)
  const active = shallowRef(items[0])
  render(() =>
    h('div', { style: 'inline-size: 320px' }, [
      h(
        Tabs as never,
        {
          items,
          active: active.value,
          'onUpdate:active': (value: string) => (active.value = value),
          'aria-label': 'Sections',
        },
        {
          default: ({ itemProps, indicatorProps }: Record<string, (...a: unknown[]) => object>) => [
            h('span', indicatorProps!()),
            ...items.map((item) => h('button', itemProps!(item), `Section ${item}`)),
          ],
        },
      ),
    ]),
  )
  const list = document.querySelector<HTMLElement>('[role="tablist"]')!
  await vi.waitFor(() => expect(list.scrollWidth).toBeGreaterThan(list.clientWidth))
  // Scrolls from its first paint, once the fade has decided it overflows.
  await vi.waitFor(() => expect(list).toHaveClass('scroll-fade-x'))
  // The page itself never scrolls sideways.
  expect(list.getBoundingClientRect().width).toBeLessThanOrEqual(320)
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth)

  document.querySelector<HTMLElement>('[role="tab"]')!.focus()
  await userEvent.keyboard('{End}')
  await vi.waitFor(() => expect(active.value).toBe('tab-15'))
  const last = [...document.querySelectorAll<HTMLElement>('[role="tab"]')].at(-1)!
  const box = list.getBoundingClientRect()
  await vi.waitFor(() => {
    const tab = last.getBoundingClientRect()
    expect(tab.right).toBeLessThanOrEqual(box.right + 1)
    const indicator = list.querySelector('.ui-tabs-indicator')!.getBoundingClientRect()
    expect(Math.abs(indicator.left - tab.left)).toBeLessThan(2)
    expect(Math.abs(indicator.width - tab.width)).toBeLessThan(2)
  })
})

test('a long label stays on one line: the row scrolls instead of the tab wrapping', async () => {
  const items = ['Assigned and following', 'By due date', 'Created by me']
  render(() =>
    h('div', { style: 'inline-size: 260px' }, [
      h(Tabs as never, { items, active: items[0], 'aria-label': 'Scope' }),
    ]),
  )
  const tabs = await vi.waitFor(() => {
    const found = [...document.querySelectorAll<HTMLElement>('.ui-tabs-item')]
    expect(found).toHaveLength(3)
    return found
  })
  const heights = tabs.map((tab) => tab.getBoundingClientRect().height)
  expect(new Set(heights).size).toBe(1)
  const row = document.querySelector<HTMLElement>('.ui-tabs')!
  expect(row.scrollWidth).toBeGreaterThan(row.clientWidth)
})

test('a row that grows past its box after mount scrolls, not spills', async () => {
  const items = shallowRef(['a', 'b'])
  render(() =>
    h('div', { style: 'inline-size: 320px' }, [
      h(Tabs as never, { items: items.value, active: 'a', 'aria-label': 'Sections' }),
    ]),
  )
  const list = document.querySelector<HTMLElement>('[role="tablist"]')!
  await vi.waitFor(() => expect(list).toHaveAttribute('data-indicator-placed'))
  items.value = Array.from({ length: 15 }, (_, i) => `Section ${i + 1}`)
  await vi.waitFor(() => expect(list).toHaveClass('scroll-fade-x'))
  expect(getComputedStyle(list).overflowX).toBe('auto')
  expect(list.getBoundingClientRect().width).toBeLessThanOrEqual(320)
})
