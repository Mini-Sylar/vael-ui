import '../src/style.css'
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h } from 'vue'
import Avatar from '../src/components/Avatar/Avatar.vue'
import Button from '../src/components/Button/Button.vue'
import Drawer from '../src/components/Drawer/Drawer.vue'

const dot = { badge: () => h('i', { style: 'inline-size: 10px; block-size: 10px' }) }

test.each([
  ['ltr', 'top-end', 'right'],
  ['ltr', 'bottom-start', 'left'],
  ['rtl', 'top-end', 'left'],
  ['rtl', 'bottom-start', 'right'],
] as const)('in %s a %s badge hangs over the %s edge', async (dir, badgePlacement, edge) => {
  const { container } = await render({
    render: () =>
      h('div', { dir }, [
        h(Button as never, { badgePlacement, 'aria-label': 'Inbox' }, dot),
        h(Avatar as never, { badgePlacement, name: 'Alex Morgan' }, dot),
      ]),
  } as never)
  for (const name of ['button', 'avatar']) {
    const badge = container.querySelector(`.ui-${name}-badge`)!.getBoundingClientRect()
    const box = container.querySelector(`.ui-${name}`)!.getBoundingClientRect()
    const over = edge === 'right' ? badge.right - box.right : box.left - badge.left
    expect(over).toBeCloseTo(name === 'button' ? 5 : 2.5, 0)
  }
})

test.each([
  ['ltr', 'left', -128],
  ['ltr', 'right', 128],
  ['rtl', 'left', 128],
  ['rtl', 'right', -128],
] as const)('in %s a %s drawer is backed off the page', async (dir, side, x) => {
  document.documentElement.dir = dir
  try {
    await render({
      render: () => h(Drawer as never, { open: true, side, motion: false, title: 'Menu' }),
    } as never)
    const panel = document.querySelector('.ui-dialog-panel')!
    const { left, right } = panel.getBoundingClientRect()
    expect(x < 0 ? left : innerWidth - right).toBeCloseTo(0, 0)
    expect(getComputedStyle(panel).boxShadow).toContain(` ${x}px 0px 0px 0px`)
  } finally {
    document.documentElement.dir = ''
  }
})
