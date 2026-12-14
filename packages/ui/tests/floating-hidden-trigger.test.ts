// A panel whose trigger scrolls out of its box hides with it, and a panel never outgrows the screen.
import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { page } from 'vitest/browser'
import { render } from 'vitest-browser-vue'
import { defineComponent, h } from 'vue'
import Menu from '../src/components/Menu/Menu.vue'
import Popover from '../src/components/Popover/Popover.vue'

test('a panel hides while its trigger is scrolled out of view, and returns with it', async () => {
  const screen = await render(
    defineComponent({
      setup: () => () =>
        h('div', { 'data-testid': 'box', style: 'height: 200px; overflow-y: auto' }, [
          h('div', { style: 'height: 80px' }),
          h(
            Popover as never,
            { openOnTriggerClick: true, 'aria-label': 'Panel' },
            { trigger: () => h('button', 'Open'), default: () => 'Panel' },
          ),
          h('div', { style: 'height: 1000px' }),
        ]),
    }),
    { global: { stubs: { transition: false } } },
  )
  await screen.getByRole('button', { name: 'Open' }).click()
  const box = document.querySelector<HTMLElement>('[data-testid="box"]')!
  const positioner = () => document.querySelector<HTMLElement>('.ui-popover-positioner')!
  const visibility = () => getComputedStyle(positioner()).visibility
  await vi.waitFor(() => expect(visibility()).toBe('visible'))

  box.scrollTop = 400
  // It fades out first, then is out of the way.
  await vi.waitFor(() => expect(visibility()).toBe('hidden'))
  expect(positioner().style.pointerEvents).toBe('none')

  box.scrollTop = 0
  await vi.waitFor(() => expect(visibility()).toBe('visible'))
})

test('a panel is never wider than the screen: a long menu wraps instead of spilling off it', async () => {
  await page.viewport(320, 640)
  const screen = await render(
    defineComponent({
      setup: () => () =>
        h(
          Menu as never,
          {
            items: [
              { label: 'An item whose label is far longer than a phone screen is wide, by a lot' },
            ],
          },
          { trigger: () => h('button', 'Open') },
        ),
    }),
    { global: { stubs: { transition: false } } },
  )
  await screen.getByRole('button', { name: 'Open' }).click()
  const positioner = () => document.querySelector<HTMLElement>('.ui-menu-positioner')!
  await vi.waitFor(() => expect(getComputedStyle(positioner()).visibility).toBe('visible'))
  const box = positioner().getBoundingClientRect()
  expect(box.left).toBeGreaterThanOrEqual(0)
  expect(box.right).toBeLessThanOrEqual(320)
})

test('a panel whose trigger is hidden (display: none) stays where it was instead of flying to 0,0', async () => {
  const screen = await render(
    defineComponent({
      setup: () => () =>
        h('div', { style: 'padding: 200px' }, [
          h(
            Popover as never,
            { openOnTriggerClick: true, 'aria-label': 'Panel' },
            { trigger: () => h('button', 'Open'), default: () => 'Panel' },
          ),
        ]),
    }),
    { global: { stubs: { transition: false } } },
  )
  await screen.getByRole('button', { name: 'Open' }).click()
  const positioner = () => document.querySelector<HTMLElement>('.ui-popover-positioner')!
  await vi.waitFor(() => expect(getComputedStyle(positioner()).visibility).toBe('visible'))
  const before = positioner().getBoundingClientRect()
  expect(before.top).toBeGreaterThan(100)

  document.querySelector<HTMLElement>('button')!.style.display = 'none'
  // A resize re-measures the trigger.
  window.dispatchEvent(new Event('resize'))
  await new Promise((done) => setTimeout(done, 100))
  const after = positioner().getBoundingClientRect()
  expect(after.top).toBe(before.top)
  expect(after.left).toBe(before.left)
})
