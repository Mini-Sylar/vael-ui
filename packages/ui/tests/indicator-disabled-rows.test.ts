// Over a disabled row the highlight stays on its row, then glides to the next: no fade, no early start.
import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h } from 'vue'
import type { Component } from 'vue'
import Menu from '../src/components/Menu/Menu.vue'
import MenuList from '../src/components/MenuList/MenuList.vue'
import Tree from '../src/components/Tree/Tree.vue'

const items = [
  { label: 'Alpha', value: 'a' },
  { label: 'Off one', value: 'off1', disabled: true },
  { label: 'Off two', value: 'off2', disabled: true },
  { label: 'Omega', value: 'z' },
  { label: 'Off last', value: 'off3', disabled: true },
]
const trigger = ({ toggle }: { toggle: () => void }) =>
  h('button', { class: 'open', onClick: toggle }, 'Open')

for (const [name, is, row, slots] of [
  ['Tree', Tree, '.ui-tree-row', undefined],
  ['MenuList', MenuList, '[data-menu-item]', undefined],
  ['Menu', Menu, '[role="menuitem"]', { trigger }],
] as const) {
  test(`${name}: the highlight stays through disabled rows, and glides to the next`, async () => {
    const screen = await render(() =>
      h('div', { style: 'width: 240px' }, [
        h(is as Component, { items, 'aria-label': 'List' }, slots),
      ]),
    )
    document.querySelector<HTMLElement>('.open')?.click()
    const rows = () => [...document.querySelectorAll<HTMLElement>(row)]
    await vi.waitFor(() => expect(rows()).toHaveLength(5))
    await new Promise((resolve) => setTimeout(resolve, 400))
    const on = () => rows().findIndex((el) => el.hasAttribute('data-indicated'))
    const over = (i: number) => userEvent.hover(rows()[i]!, { force: true })

    await over(0)
    await vi.waitFor(() => expect(on()).toBe(0))
    const highlight = [...document.querySelectorAll<HTMLElement>('.ui-indicator')].at(-1)!
    await vi.waitFor(() => expect(getComputedStyle(highlight).opacity).toBe('1'))
    for (const i of [1, 2]) {
      await over(i)
      await new Promise((resolve) => setTimeout(resolve, 60))
      expect(on()).toBe(0)
      expect(getComputedStyle(highlight).opacity).toBe('1')
    }
    await over(3)
    await vi.waitFor(() => expect(on()).toBe(3))
    expect(getComputedStyle(highlight).opacity).toBe('1')
    await over(4)
    await new Promise((resolve) => setTimeout(resolve, 60))
    expect(on()).toBe(3)
    // What Enter picks is what's highlighted.
    if (name === 'Menu') expect(document.activeElement).toBe(rows()[3])
    screen.unmount()
  })
}
