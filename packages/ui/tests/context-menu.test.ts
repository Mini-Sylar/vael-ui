import '../src/style.css'
import { page, userEvent } from 'vitest/browser'
import { beforeEach, expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import ContextMenuFixture from './fixtures/ContextMenuFixture.vue'
import { h } from 'vue'
import ContextMenu from '../src/components/ContextMenu/ContextMenu.vue'
import { clickAndFocus } from './utils/keys'

beforeEach(() => {
  // Teleported positioners can outlive a fixture torn down mid-transition —
  // same cleanup as menu.test.ts, since ContextMenu wraps a real <Menu>.
  for (const el of document.querySelectorAll('.ui-menu-positioner')) el.remove()
})

function rightClick(el: Element, clientX: number, clientY: number) {
  el.dispatchEvent(
    new MouseEvent('contextmenu', { clientX, clientY, bubbles: true, cancelable: true }),
  )
}

test('right-click opens the menu positioned at the click point, with header/footer forwarded to Menu', async () => {
  const screen = await render(ContextMenuFixture)
  const target = screen.container.querySelector('.ui-context-menu-trigger')!

  rightClick(target, 120, 200)
  await expect.element(screen.getByRole('menu')).toBeInTheDocument()
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('open')
  await expect.element(screen.getByTestId('context-menu-header')).toBeInTheDocument()
  await expect.element(screen.getByTestId('context-menu-footer')).toBeInTheDocument()

  const panel = document.querySelector<HTMLElement>('.ui-menu-panel')!
  const rect = panel.getBoundingClientRect()
  // sideOffset is 2px and align is 'start' — the panel's top-left corner
  // should land within a few px of the click point, not centered on the
  // whole target or anchored to its top-left corner.
  expect(Math.abs(rect.left - 120)).toBeLessThan(10)
  expect(Math.abs(rect.top - 200)).toBeLessThan(10)
})

test.each([
  ['a container-query', 'container-type: inline-size'],
  ['a transformed', 'transform: translate(40px, 30px)'],
])('opens at the click point inside %s ancestor', async (_, style) => {
  const host = document.createElement('div')
  host.setAttribute('style', `${style}; margin: 80px 0 0 60px; inline-size: 400px`)
  document.body.append(host)
  const screen = await render(ContextMenuFixture, { container: host })
  const target = screen.container.querySelector('.ui-context-menu-trigger')!

  rightClick(target, 150, 220)
  // The menu teleports to <body>, outside this custom container.
  await expect.element(page.getByRole('menu')).toBeInTheDocument()

  const rect = document.querySelector<HTMLElement>('.ui-menu-panel')!.getBoundingClientRect()
  expect(Math.abs(rect.left - 150)).toBeLessThan(10)
  expect(Math.abs(rect.top - 220)).toBeLessThan(10)
  host.remove()
})

test('opening focuses the first item; clicking an item fires select with it and closes the menu', async () => {
  const screen = await render(ContextMenuFixture)
  const target = screen.container.querySelector('.ui-context-menu-trigger')!
  rightClick(target, 50, 50)
  await expect.element(screen.getByRole('menu')).toBeInTheDocument()
  await vi.waitFor(() => expect(document.activeElement?.textContent?.trim()).toBe('Rename'))

  await screen.getByRole('menuitem', { name: 'Duplicate' }).click()
  await expect.element(screen.getByTestId('selected')).toHaveTextContent('duplicate')
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('closed')
})

test('Escape dismisses without selecting', async () => {
  const screen = await render(ContextMenuFixture)
  const target = screen.container.querySelector('.ui-context-menu-trigger')!
  rightClick(target, 50, 50)
  await expect.element(screen.getByRole('menu')).toBeInTheDocument()

  await userEvent.keyboard('{Escape}')
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('closed')
  await expect.element(screen.getByTestId('selected')).toHaveTextContent('')
})

test('right-clicking a NEW point while already open moves the menu instead of stacking a second one', async () => {
  const screen = await render(ContextMenuFixture)
  const target = screen.container.querySelector('.ui-context-menu-trigger')!
  rightClick(target, 50, 50)
  await expect.element(screen.getByRole('menu')).toBeInTheDocument()
  expect(document.querySelectorAll('.ui-menu-panel').length).toBe(1)

  rightClick(target, 150, 250)
  await vi.waitFor(() => {
    const rect = document.querySelector<HTMLElement>('.ui-menu-panel')!.getBoundingClientRect()
    expect(Math.abs(rect.left - 150)).toBeLessThan(10)
  })
  await expect.poll(() => document.querySelectorAll('.ui-menu-panel').length).toBe(1)
})

test('disabled suppresses the contextmenu trigger entirely', async () => {
  const screen = await render(ContextMenuFixture, { props: { disabled: true } })
  const target = screen.container.querySelector('.ui-context-menu-trigger')!
  rightClick(target, 50, 50)
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('closed')
  expect(document.querySelector('.ui-menu-panel')).toBeNull()
})

test('native browser context menu is suppressed (preventDefault on contextmenu)', async () => {
  const screen = await render(ContextMenuFixture)
  const target = screen.container.querySelector('.ui-context-menu-trigger')!
  const event = new MouseEvent('contextmenu', {
    clientX: 50,
    clientY: 50,
    bubbles: true,
    cancelable: true,
  })
  target.dispatchEvent(event)
  expect(event.defaultPrevented).toBe(true)
})

test('ContextMenu: the menu is named by your aria-label, never by its hidden anchor', async () => {
  render(() =>
    h(
      ContextMenu as never,
      { items: [{ label: 'Copy', value: 'copy' }], 'aria-label': 'Note actions' },
      () => h('div', { class: 'area', style: 'block-size: 80px' }, 'Right-click me'),
    ),
  )
  await userEvent.click(document.querySelector('.area')!, { button: 'right' })
  const menu = await vi.waitFor(() => document.querySelector('[role="menu"]')!)
  expect(menu.getAttribute('aria-label')).toBe('Note actions')
  expect(menu.getAttribute('aria-labelledby')).toBeNull()
})

test.each([['{Shift>}{F10}{/Shift}'], ['{ContextMenu}']])(
  '%s on a focused element opens the menu below it, on every OS',
  async (keys) => {
    const screen = await render(ContextMenu, {
      props: { items: [{ label: 'Rename', value: 'rename' }] },
      slots: { default: () => h('button', { type: 'button' }, 'File') },
    })
    const file = screen.getByRole('button', { name: 'File' })
    await clickAndFocus(file.element())
    await userEvent.keyboard(keys)
    await expect.element(page.getByRole('menu')).toBeInTheDocument()
    await vi.waitFor(() => expect(document.activeElement?.textContent?.trim()).toBe('Rename'))
    const panel = document.querySelector<HTMLElement>('.ui-menu-panel')!.getBoundingClientRect()
    const button = file.element().getBoundingClientRect()
    expect(Math.abs(panel.left - button.left)).toBeLessThan(10)
    expect(Math.abs(panel.top - button.bottom)).toBeLessThan(10)

    await userEvent.keyboard('{Escape}')
    await vi.waitFor(() => expect(document.activeElement).toBe(file.element()))
  },
)
