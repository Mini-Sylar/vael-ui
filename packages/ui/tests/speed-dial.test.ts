import '../src/style.css'
import { h } from 'vue'
import ConfigProvider from '../src/components/ConfigProvider/ConfigProvider.vue'
import type { Component } from 'vue'
import { page, userEvent } from 'vitest/browser'
import { beforeAll, expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import type { RenderResult } from 'vitest-browser-vue'
import SpeedDialFixture from './fixtures/SpeedDialFixture.vue'

// Room on every side of the fixture's dial, so it opens the way each test asks.
beforeAll(() => page.viewport(1000, 900))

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

const middle = (el: Element) => {
  const r = el.getBoundingClientRect()
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
}
const twoFrames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))

test.each([
  ['up-left', -1, -1],
  ['up-right', 1, -1],
  ['down-left', -1, 1],
  ['down-right', 1, 1],
  ['quarter-circle', -1, -1],
] as const)(
  'direction="%s": the actions arc from straight up or down round to that side, centred on their spot',
  async (direction, side, vertical) => {
    const { default: SpeedDial } = await import('../src/components/SpeedDial/SpeedDial.vue')
    const screen = await render(SpeedDial, {
      props: {
        items: [{ label: 'A' }, { label: 'B' }, { label: 'C' }],
        direction,
        radius: 100,
        motion: false,
        // Room on every side, so each corner opens as asked.
        style: 'position: fixed; left: 180px; top: 180px',
      },
      global: { stubs: { 'transition-group': false } },
    })
    await userEvent.click(trigger(screen))
    await vi.waitFor(() => expect(actionButtons(screen)).toHaveLength(3))
    const from = middle(trigger(screen))
    const at = actionButtons(screen).map((el) => {
      const m = middle(el)
      return { x: m.x - from.x, y: m.y - from.y }
    })
    expect(at[0]!.x).toBeCloseTo(0, 0)
    expect(at[0]!.y).toBeCloseTo(vertical * 100, 0)
    expect(at[1]!.x).toBeCloseTo(side * 70.71, 0)
    expect(at[1]!.y).toBeCloseTo(vertical * 70.71, 0)
    expect(at[2]!.x).toBeCloseTo(side * 100, 0)
    expect(at[2]!.y).toBeCloseTo(0, 0)
  },
)

test('direction="down-right": Right/Up walk the arc away from the bottom, Left/Down walk back', async () => {
  const screen = await render(SpeedDialFixture, { props: { direction: 'down-right' } })
  const buttons = await openWithKeyboardFocus(screen)
  await userEvent.keyboard('{ArrowRight}')
  expect(document.activeElement).toBe(buttons[1])
  await userEvent.keyboard('{ArrowUp}')
  expect(document.activeElement).toBe(buttons[2])
  await userEvent.keyboard('{ArrowDown}')
  expect(document.activeElement).toBe(buttons[1])
  await userEvent.keyboard('{ArrowLeft}')
  expect(document.activeElement).toBe(buttons[0])
})

test("on an arc, `--ui-speed-dial-home` is the move back onto the trigger's centre, in every corner", async () => {
  const { default: SpeedDial } = await import('../src/components/SpeedDial/SpeedDial.vue')
  for (const direction of ['quarter-circle', 'up-right', 'down-left', 'down-right'] as const) {
    const screen = await render(SpeedDial, {
      props: {
        items: [{ label: 'A' }, { label: 'B' }],
        direction,
        radius: 100,
        motion: {
          initial: { action: { translate: 'var(--ui-speed-dial-home)' } },
          duration: 4000,
        },
        style: 'position: fixed; left: 180px; top: 180px',
      },
      global: { stubs: { 'transition-group': false } },
    })
    await userEvent.click(trigger(screen))
    await vi.waitFor(() => expect(actionButtons(screen)[1]?.getAnimations().length).toBeTruthy())
    const action = actionButtons(screen)[1]!
    action.getAnimations().forEach((run) => {
      run.pause()
      run.currentTime = 0
    })
    const from = middle(trigger(screen))
    const start = middle(action)
    expect(start.x - from.x).toBeCloseTo(0, 0)
    expect(start.y - from.y).toBeCloseTo(0, 0)
    screen.unmount()
  }
})

test("motion states: the icon's turn is yours once a state moves it, and the trigger takes hover", async () => {
  const { default: SpeedDial } = await import('../src/components/SpeedDial/SpeedDial.vue')
  const screen = await render(SpeedDial, {
    props: {
      items: [{ label: 'Home' }],
      motion: {
        states: { open: { icon: { rotate: 135 } }, hover: { trigger: { scale: '1.1' } } },
        duration: 60,
      },
    },
  })
  const icon = screen.container.querySelector<HTMLElement>('.ui-speed-dial-trigger-icon')!
  await userEvent.click(trigger(screen))
  await vi.waitFor(() => {
    const turn = new DOMMatrix(getComputedStyle(icon).transform)
    const own = Number.parseFloat(getComputedStyle(icon).rotate) || 0
    // Only yours: 135, not 135 on top of the built-in 45.
    expect(Math.atan2(turn.b, turn.a) * (180 / Math.PI) + own).toBeCloseTo(135, 0)
  })
  await userEvent.hover(trigger(screen))
  await vi.waitFor(() => expect(getComputedStyle(trigger(screen)).scale).toBe('1.1'))
})

test('exposes its parts by name for your own animation', async () => {
  const { default: SpeedDial } = await import('../src/components/SpeedDial/SpeedDial.vue')
  let exposed: Record<string, HTMLElement | null> = {}
  const screen = await render({
    setup: () => () =>
      h(SpeedDial as Component, {
        items: [{ label: 'Home' }],
        ref: (it: unknown) => {
          if (it) exposed = (it as { parts: typeof exposed }).parts
        },
      }),
  })
  await twoFrames()
  expect(exposed.root).toBe(root(screen))
  expect(exposed.trigger).toBe(trigger(screen))
  expect(exposed.icon?.classList.contains('ui-speed-dial-trigger-icon')).toBe(true)
})

test("an app-wide list entrance nudges an arc's actions from their spots", async () => {
  const { default: ArcDial } = await import('../src/components/SpeedDial/SpeedDial.vue')
  const screen = await render(
    {
      setup: () => () =>
        h(
          ConfigProvider,
          {
            motion: {
              version: 1,
              list: { initial: { opacity: 0, x: -8 } },
              duration: 4000,
            } as never,
          },
          () =>
            h(ArcDial as Component, {
              items: [{ label: 'A' }, { label: 'B' }],
              direction: 'quarter-circle',
              radius: 100,
              style: 'margin: 200px',
            }),
        ),
    },
    { global: { stubs: { 'transition-group': false } } },
  )
  const trigger = screen.container.querySelector<HTMLElement>('[aria-haspopup="menu"]')!
  await userEvent.click(trigger)
  const actions = () => [...screen.container.querySelectorAll<HTMLElement>('[role="menuitem"]')]
  await vi.waitFor(() => expect(actions()[1]?.getAnimations().length).toBeTruthy())
  const action = actions()[1]!
  action.getAnimations().forEach((run) => {
    run.pause()
    run.currentTime = 0
  })
  const from = middle(trigger)
  const start = middle(action)
  // Its spot is (-100, 0): it starts 8px to the left of it.
  expect(start.x - from.x).toBeCloseTo(-108, 0)
  expect(start.y - from.y).toBeCloseTo(0, 0)
})

test.each([
  ['up', 'left: 0; top: 0', 'down'],
  ['up', 'left: 200px; top: 300px', 'up'],
  ['left', 'left: 0; top: 0', 'right'],
  ['up-left', 'left: 0; top: 0', 'down-right'],
  ['quarter-circle', 'left: 0; top: 300px', 'up-right'],
  ['quarter-circle', 'left: 200px; top: 300px', 'quarter-circle'],
  ['down-right', 'right: 0; bottom: 0', 'up-left'],
] as const)(
  'direction="%s" at "%s" opens "%s": it turns away from an edge the actions would not fit against',
  async (direction, place, facing) => {
    const { default: SpeedDial } = await import('../src/components/SpeedDial/SpeedDial.vue')
    const screen = await render(SpeedDial, {
      props: {
        items: [{ label: 'A' }, { label: 'B' }, { label: 'C' }],
        direction,
        motion: false,
        style: `position: fixed; ${place}`,
      },
      global: { stubs: { 'transition-group': false } },
    })
    expect(root(screen).getAttribute('data-direction')).toBe(direction)
    await userEvent.click(trigger(screen))
    await vi.waitFor(() => expect(actionButtons(screen)).toHaveLength(3))
    expect(root(screen).getAttribute('data-direction')).toBe(facing)
    for (const action of actionButtons(screen)) {
      const box = action.getBoundingClientRect()
      expect(box.left).toBeGreaterThanOrEqual(0)
      expect(box.top).toBeGreaterThanOrEqual(0)
      expect(box.right).toBeLessThanOrEqual(window.innerWidth)
      expect(box.bottom).toBeLessThanOrEqual(window.innerHeight)
    }
  },
)

test('a box that clips the dial counts as an edge: the arc turns to stay inside it', async () => {
  const { default: SpeedDial } = await import('../src/components/SpeedDial/SpeedDial.vue')
  const screen = await render({
    setup: () => () =>
      h(
        'div',
        {
          style:
            'position: fixed; left: 150px; top: 150px; width: 260px; height: 260px; overflow: hidden',
        },
        h(SpeedDial as Component, {
          items: [{ label: 'A' }, { label: 'B' }],
          direction: 'up-left',
          motion: false,
        }),
      ),
  })
  await userEvent.click(trigger(screen))
  await vi.waitFor(() => expect(root(screen).getAttribute('data-direction')).toBe('down-right'))
})
