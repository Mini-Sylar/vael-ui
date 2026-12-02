import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import type { RenderResult } from 'vitest-browser-vue'
import SpeedDialFixture from './fixtures/SpeedDialFixture.vue'

function trigger(screen: RenderResult<unknown>): HTMLButtonElement {
  return screen.container.querySelector<HTMLButtonElement>('[aria-haspopup="menu"]')!
}
function actionButtons(screen: RenderResult<unknown>): HTMLButtonElement[] {
  return Array.from(screen.container.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'))
}
function root(screen: RenderResult<unknown>): HTMLElement {
  return screen.container.querySelector<HTMLElement>('.ui-speed-dial')!
}

test('motion hooks: each action goes through your enter and leave as `action`, held where it fanned out to', async () => {
  const { default: SpeedDial } = await import('../src/components/SpeedDial/SpeedDial.vue')
  const entered: Element[] = []
  const left: Element[] = []
  const screen = await render(SpeedDial, {
    props: {
      items: [{ label: 'Home' }, { label: 'Settings' }],
      motion: {
        enter: ({ action }: { action: HTMLElement }) => void entered.push(action),
        leave: ({ action }: { action: HTMLElement }) => {
          left.push(action)
          return action.animate([{ opacity: 1 }, { opacity: 0 }], 200)
        },
      },
    },
    global: { stubs: { 'transition-group': false } },
  })

  await userEvent.click(trigger(screen))
  await vi.waitFor(() => expect(entered).toHaveLength(2))
  expect(entered[0]!.getAttribute('role')).toBe('menuitem')

  await userEvent.click(trigger(screen))
  await vi.waitFor(() => expect(left).toHaveLength(2))
  // Held in place (not lifted out) while it leaves.
  expect((left[0] as HTMLElement).style.position).not.toBe('absolute')
  expect(actionButtons(screen)).toHaveLength(2)
  await vi.waitFor(() => expect(actionButtons(screen)).toHaveLength(0), { timeout: 1000 })
})

test("with motion, the list engine's marker sits on the actions' menu, with no Vue warning", async () => {
  const { default: SpeedDial } = await import('../src/components/SpeedDial/SpeedDial.vue')
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const screen = await render(SpeedDial, {
    props: { items: [{ label: 'Home' }], motion: { initial: { action: { opacity: 0 } } } },
    global: { stubs: { 'transition-group': false } },
  })
  await userEvent.click(trigger(screen))
  await vi.waitFor(() => expect(actionButtons(screen)).toHaveLength(1))
  expect(screen.container.querySelector('[role="menu"]')!.hasAttribute('data-ui-list')).toBe(true)
  expect(warn.mock.calls.flat().join(' ')).not.toContain('data-ui-list')
  warn.mockRestore()
})

test('motion=false also disables the action-move CSS transition (not just enter/leave)', async () => {
  // Same gap as DataTable's row-move: Vue's TransitionGroup move animation
  // isn't gated by the css prop, only enter/leave are, so this needs its own
  // lever — see data-motion="off" in SpeedDial.vue/css.
  const { default: SpeedDial } = await import('../src/components/SpeedDial/SpeedDial.vue')
  const screen = await render(SpeedDial, {
    props: { items: [{ label: 'Home' }, { label: 'Settings' }], motion: false },
  })
  const actions = screen.container.querySelector<HTMLElement>('.ui-speed-dial-actions')!
  expect(actions.getAttribute('data-motion')).toBe('off')

  const probe = document.createElement('button')
  probe.className = 'ui-speed-dial-action-move'
  actions.appendChild(probe)
  const duration = getComputedStyle(probe).transitionDuration
  probe.remove()
  expect(duration).toBe('0s')
})

test('closed by default: trigger renders but no action items are in the DOM', async () => {
  const screen = await render(SpeedDialFixture, {})
  await expect.element(trigger(screen)).toBeInTheDocument()
  expect(actionButtons(screen)).toHaveLength(0)
  expect(trigger(screen).getAttribute('aria-expanded')).toBe('false')
  expect(root(screen).getAttribute('data-state')).toBe('closed')
})

test('exposes the root as el and the trigger icon wrapper as iconEl', async () => {
  const screen = await render(SpeedDialFixture, {})
  await expect.element(screen.getByTestId('exposed-el')).toHaveTextContent('yes')
  await expect.element(screen.getByTestId('exposed-icon-el')).toHaveTextContent('yes')
})

test('clicking the trigger opens the dial: items appear, aria-expanded/data-state flip', async () => {
  const screen = await render(SpeedDialFixture, {})
  await userEvent.click(trigger(screen))
  await vi.waitFor(() => expect(actionButtons(screen)).toHaveLength(4))
  expect(trigger(screen).getAttribute('aria-expanded')).toBe('true')
  expect(root(screen).getAttribute('data-state')).toBe('open')
  expect(actionButtons(screen).map((b) => b.getAttribute('aria-label'))).toEqual([
    'Home',
    'Folder',
    'Message',
    'Trash',
  ])
})

test('clicking the trigger again closes it', async () => {
  const screen = await render(SpeedDialFixture, {})
  await userEvent.click(trigger(screen))
  await vi.waitFor(() => expect(actionButtons(screen)).toHaveLength(4))
  await userEvent.click(trigger(screen))
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('false')
})

test('data-direction reflects the direction prop', async () => {
  const screen = await render(SpeedDialFixture, { props: { direction: 'left' } })
  expect(root(screen).getAttribute('data-direction')).toBe('left')
})

test("selecting an action fires @select with the item and the item's own onSelect", async () => {
  const screen = await render(SpeedDialFixture, {})
  await userEvent.click(trigger(screen))
  await vi.waitFor(() => expect(actionButtons(screen)).toHaveLength(4))

  await userEvent.click(actionButtons(screen)[0]!) // "Home" — carries its own onSelect
  await expect.element(screen.getByTestId('selected')).toHaveTextContent('home')
  await expect.element(screen.getByTestId('select-count')).toHaveTextContent('1')
  await expect.element(screen.getByTestId('home-select-count')).toHaveTextContent('1')
})

test('closeOnSelect (default true): selecting an action closes the dial and returns focus to the trigger', async () => {
  const screen = await render(SpeedDialFixture, {})
  await userEvent.click(trigger(screen))
  await vi.waitFor(() => expect(actionButtons(screen)).toHaveLength(4))

  await userEvent.click(actionButtons(screen)[1]!) // "Folder"
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('false')
  await vi.waitFor(() => expect(document.activeElement).toBe(trigger(screen)))
})

test('closeOnSelect=false keeps the dial open after selecting', async () => {
  const screen = await render(SpeedDialFixture, { props: { closeOnSelect: false } })
  await userEvent.click(trigger(screen))
  await vi.waitFor(() => expect(actionButtons(screen)).toHaveLength(4))

  await userEvent.click(actionButtons(screen)[1]!)
  await expect.element(screen.getByTestId('select-count')).toHaveTextContent('1')
  expect(root(screen).getAttribute('data-state')).toBe('open')
})

test('a disabled action is a real disabled <button> — never fires @select', async () => {
  const screen = await render(SpeedDialFixture, {})
  await userEvent.click(trigger(screen))
  await vi.waitFor(() => expect(actionButtons(screen)).toHaveLength(4))

  const trash = actionButtons(screen)[3]!
  expect(trash.disabled).toBe(true)
  trash.click() // native click on a disabled button is a no-op
  await expect.element(screen.getByTestId('select-count')).toHaveTextContent('0')
})

test('disabled SpeedDial: trigger is a real disabled button and never opens', async () => {
  const screen = await render(SpeedDialFixture, { props: { disabled: true } })
  expect(trigger(screen).disabled).toBe(true)
  trigger(screen).click()
  expect(actionButtons(screen)).toHaveLength(0)
})

test('openOn="hover": mouseenter opens, mouseleave closes after a short delay', async () => {
  const screen = await render(SpeedDialFixture, { props: { openOn: 'hover' } })
  await userEvent.hover(root(screen))
  await vi.waitFor(() => expect(actionButtons(screen)).toHaveLength(4))

  await userEvent.unhover(root(screen))
  await vi.waitFor(
    () => expect(screen.getByTestId('open-state').element().textContent).toBe('false'),
    { timeout: 1000 },
  )
})

test('openOn="click" (default): hovering the root alone never opens it', async () => {
  const screen = await render(SpeedDialFixture, {})
  await userEvent.hover(root(screen))
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  expect(actionButtons(screen)).toHaveLength(0)
})

test('Escape closes the dial and returns focus to the trigger', async () => {
  const screen = await render(SpeedDialFixture, {})
  await userEvent.click(trigger(screen))
  await vi.waitFor(() => expect(actionButtons(screen)).toHaveLength(4))

  await userEvent.keyboard('{Escape}')
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('false')
  await vi.waitFor(() => expect(document.activeElement).toBe(trigger(screen)))
})

test('Tab from an action closes the dial, even when focus lands on its own trigger', async () => {
  const screen = await render(SpeedDialFixture, {})
  await userEvent.click(trigger(screen))
  await vi.waitFor(() => expect(actionButtons(screen)).toHaveLength(4))
  await vi.waitFor(() => expect(actionButtons(screen)).toContain(document.activeElement))

  await userEvent.keyboard('{Tab}')
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('false')
  expect(trigger(screen).getAttribute('aria-expanded')).toBe('false')
})

test('a pointerdown outside the dial closes it', async () => {
  const screen = await render(SpeedDialFixture, {})
  await userEvent.click(trigger(screen))
  await vi.waitFor(() => expect(actionButtons(screen)).toHaveLength(4))

  // Dispatched directly rather than userEvent.click: the open action list's
  // layout can visually cover other fixture elements regardless of their
  // document position, which trips Playwright's real-pointer actionability
  // checks even though nothing is actually blocking THIS component's own
  // capturing document `pointerdown` listener.
  document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('false')
})

test('once open, ArrowDown/ArrowUp roll the roving tabindex across actions, skipping the disabled one, and wrap', async () => {
  const screen = await render(SpeedDialFixture, {})
  await userEvent.click(trigger(screen))
  await vi.waitFor(() => expect(actionButtons(screen)).toHaveLength(4))
  const buttons = actionButtons(screen)
  await vi.waitFor(() => expect(document.activeElement).toBe(buttons[0]))

  await userEvent.keyboard('{ArrowDown}')
  expect(document.activeElement).toBe(buttons[1])

  await userEvent.keyboard('{ArrowDown}')
  expect(document.activeElement).toBe(buttons[2])

  // One more ArrowDown wraps past the disabled last item straight back to the first.
  await userEvent.keyboard('{ArrowDown}')
  expect(document.activeElement).toBe(buttons[0])

  await userEvent.keyboard('{ArrowUp}')
  expect(document.activeElement).toBe(buttons[2]) // wraps backward, skipping disabled again
})

test('Home/End jump to the first/last enabled action', async () => {
  const screen = await render(SpeedDialFixture, {})
  await userEvent.click(trigger(screen))
  await vi.waitFor(() => expect(actionButtons(screen)).toHaveLength(4))
  const buttons = actionButtons(screen)
  buttons[1]!.focus()

  await userEvent.keyboard('{End}')
  expect(document.activeElement).toBe(buttons[2]) // last ENABLED action, not the disabled Trash

  await userEvent.keyboard('{Home}')
  expect(document.activeElement).toBe(buttons[0])
})

test('Enter/Space activates the focused action via a real click', async () => {
  const screen = await render(SpeedDialFixture, {})
  await userEvent.click(trigger(screen))
  await vi.waitFor(() => expect(actionButtons(screen)).toHaveLength(4))
  const buttons = actionButtons(screen)
  buttons[1]!.focus() // "Folder"

  await userEvent.keyboard('{Enter}')
  await expect.element(screen.getByTestId('selected')).toHaveTextContent('folder')
})

test('defineExpose: open()/close()/toggle() drive the dial programmatically', async () => {
  const screen = await render(SpeedDialFixture, {})

  await screen.getByTestId('call-open').click()
  await vi.waitFor(() => expect(actionButtons(screen)).toHaveLength(4))

  await screen.getByTestId('call-close').click()
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('false')

  await screen.getByTestId('call-toggle').click()
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('true')
})

async function openWithKeyboardFocus(screen: RenderResult<unknown>) {
  trigger(screen).click()
  await vi.waitFor(() => expect(actionButtons(screen)).toHaveLength(4))
  const buttons = actionButtons(screen)
  await vi.waitFor(() => expect(document.activeElement).toBe(buttons[0]))
  return buttons
}

test('direction="up": ArrowUp moves away from the trigger, ArrowDown back toward it', async () => {
  const screen = await render(SpeedDialFixture, { props: { direction: 'up' } })
  const buttons = await openWithKeyboardFocus(screen)
  expect(screen.container.querySelector('[role="menu"]')!.getAttribute('aria-orientation')).toBe(
    'vertical',
  )
  await userEvent.keyboard('{ArrowUp}')
  expect(document.activeElement).toBe(buttons[1])
  await userEvent.keyboard('{ArrowUp}')
  expect(document.activeElement).toBe(buttons[2])
  await userEvent.keyboard('{ArrowDown}')
  expect(document.activeElement).toBe(buttons[1])
  // Left/Right mean nothing on a vertical dial.
  await userEvent.keyboard('{ArrowLeft}')
  await userEvent.keyboard('{ArrowRight}')
  expect(document.activeElement).toBe(buttons[1])
})

test('direction="left"/"right": horizontal arrows follow the fan-out and aria-orientation is horizontal', async () => {
  for (const [direction, away, back] of [
    ['left', 'ArrowLeft', 'ArrowRight'],
    ['right', 'ArrowRight', 'ArrowLeft'],
  ] as const) {
    const screen = await render(SpeedDialFixture, { props: { direction } })
    const buttons = await openWithKeyboardFocus(screen)
    expect(screen.container.querySelector('[role="menu"]')!.getAttribute('aria-orientation')).toBe(
      'horizontal',
    )
    await userEvent.keyboard(`{${away}}`)
    expect(document.activeElement).toBe(buttons[1])
    await userEvent.keyboard(`{${back}}`)
    expect(document.activeElement).toBe(buttons[0])
    await userEvent.keyboard('{ArrowDown}')
    expect(document.activeElement).toBe(buttons[0])
    await screen.unmount()
  }
})

test('direction="quarter-circle": Left/Down walk the arc away from the top, Right/Up walk back', async () => {
  const screen = await render(SpeedDialFixture, { props: { direction: 'quarter-circle' } })
  const buttons = await openWithKeyboardFocus(screen)
  expect(screen.container.querySelector('[role="menu"]')!.hasAttribute('aria-orientation')).toBe(
    false,
  )
  await userEvent.keyboard('{ArrowLeft}')
  expect(document.activeElement).toBe(buttons[1])
  await userEvent.keyboard('{ArrowDown}')
  expect(document.activeElement).toBe(buttons[2])
  await userEvent.keyboard('{ArrowUp}')
  expect(document.activeElement).toBe(buttons[1])
  await userEvent.keyboard('{ArrowRight}')
  expect(document.activeElement).toBe(buttons[0])
})

test('openOn="hover": the click that follows a hover-open keeps the dial open; the next click closes it', async () => {
  const screen = await render(SpeedDialFixture, { props: { openOn: 'hover' } })
  await userEvent.hover(trigger(screen))
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('true')
  await userEvent.click(trigger(screen))
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  expect(screen.getByTestId('open-state').element().textContent).toBe('true')
  await userEvent.click(trigger(screen))
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('false')
})

test('motion=false turns off every built-in transition: trigger icon, trigger and actions', async () => {
  const { default: SpeedDial } = await import('../src/components/SpeedDial/SpeedDial.vue')
  const screen = await render(SpeedDial, {
    props: { items: [{ label: 'Home' }, { label: 'Settings' }], motion: false },
  })
  const icon = screen.container.querySelector<HTMLElement>('.ui-speed-dial-trigger-icon')!
  expect(getComputedStyle(icon).transitionProperty).toBe('none')
  expect(getComputedStyle(icon).transitionDuration).toBe('0s')
  expect(getComputedStyle(trigger(screen)).transitionProperty).toBe('none')

  await userEvent.click(trigger(screen))
  await vi.waitFor(() => expect(actionButtons(screen)).toHaveLength(2))
  for (const action of actionButtons(screen)) {
    expect(getComputedStyle(action).transitionProperty).toBe('none')
  }
})

test('motion=false still turns the trigger icon by state, instantly', async () => {
  const { default: SpeedDial } = await import('../src/components/SpeedDial/SpeedDial.vue')
  const screen = await render(SpeedDial, {
    props: { items: [{ label: 'Home' }], motion: false },
  })
  const icon = screen.container.querySelector<HTMLElement>('.ui-speed-dial-trigger-icon')!
  expect(getComputedStyle(icon).transform).toBe('none')

  await userEvent.click(trigger(screen))
  await vi.waitFor(() => expect(root(screen).getAttribute('data-state')).toBe('open'))
  // Read in the same frame as the state change: a running transition would still be near 0deg.
  const [a, b] = getComputedStyle(icon)
    .transform.match(/matrix\(([^)]+)\)/)![1]!
    .split(',')
    .map(Number)
  expect(Math.atan2(b!, a!) * (180 / Math.PI)).toBeCloseTo(45, 1)

  await userEvent.click(trigger(screen))
  await vi.waitFor(() => expect(root(screen).getAttribute('data-state')).toBe('closed'))
  expect(getComputedStyle(icon).transform).toBe('none')
})

test('motion defaults keep the trigger icon turn transition', async () => {
  const { default: SpeedDial } = await import('../src/components/SpeedDial/SpeedDial.vue')
  const screen = await render(SpeedDial, { props: { items: [{ label: 'Home' }] } })
  const icon = screen.container.querySelector<HTMLElement>('.ui-speed-dial-trigger-icon')!
  expect(getComputedStyle(icon).transitionProperty).toBe('transform')
})

test('the trigger icon sits exactly in the middle of the button', async () => {
  const { default: SpeedDial } = await import('../src/components/SpeedDial/SpeedDial.vue')
  const screen = await render(SpeedDial, { props: { items: [{ label: 'Home' }] } })
  const trigger = screen.container.querySelector<HTMLElement>('.ui-speed-dial-trigger')!
  const box = trigger.getBoundingClientRect()
  const icon = trigger.querySelector('svg')!.getBoundingClientRect()
  // Inline, the icon sat on the text baseline a pixel above centre.
  expect(icon.top + icon.height / 2).toBeCloseTo(box.top + box.height / 2, 1)
  expect(icon.left + icon.width / 2).toBeCloseTo(box.left + box.width / 2, 1)
})
