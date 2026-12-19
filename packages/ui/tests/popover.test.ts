import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { describe, expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, nextTick, onMounted, shallowRef, watch } from 'vue'
import Popover from '../src/components/Popover/Popover.vue'
import PopoverFixture from './fixtures/PopoverFixture.vue'
import PopoverOpenAtMountFixture from './fixtures/PopoverOpenAtMountFixture.vue'

function positioner(): HTMLElement {
  const el = document.querySelector<HTMLElement>('.ui-popover-positioner')
  if (!el) throw new Error('positioner not in DOM')
  return el
}

test('#trigger slot: click opens, panel teleports to body, attrs land on the panel', async () => {
  const screen = await render(PopoverFixture)
  expect(document.querySelector('.ui-popover-positioner')).toBeNull()

  await screen.getByTestId('trigger').click()
  await expect.element(screen.getByTestId('content')).toBeVisible()

  expect(screen.container.contains(positioner())).toBe(false)
  expect(document.body.contains(positioner())).toBe(true)
  const panel = document.querySelector<HTMLElement>('.ui-popover-panel')!
  expect(panel.getAttribute('aria-label')).toBe('Test popover')
  expect(positioner().getAttribute('aria-label')).toBeNull()
})

test('resolved placement is exposed as data-side/data-align', async () => {
  const screen = await render(PopoverFixture)
  await screen.getByTestId('trigger').click()
  await expect.element(screen.getByTestId('content')).toBeVisible()

  expect(positioner().dataset.side).toBe('bottom')
  expect(positioner().dataset.align).toBe('center')
})

test('outside click dismisses; closeOnOutside=false leaves it open', async () => {
  const screen = await render(PopoverFixture)
  await screen.getByTestId('trigger').click()
  await expect.element(screen.getByTestId('content')).toBeVisible()

  await screen.getByTestId('outside').click()
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('closed')

  await screen.unmount()
  const pinned = await render(PopoverFixture, { props: { closeOnOutside: false } })
  await pinned.getByTestId('trigger').click()
  await expect.element(pinned.getByTestId('content')).toBeVisible()
  await pinned.getByTestId('outside').click()
  await expect.element(pinned.getByTestId('open-state')).toHaveTextContent('open')
})

test('Escape dismisses; closeOnEsc=false leaves it open', async () => {
  const screen = await render(PopoverFixture)
  await screen.getByTestId('trigger').click()
  await expect.element(screen.getByTestId('content')).toBeVisible()

  await userEvent.keyboard('{Escape}')
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('closed')

  await screen.unmount()
  const pinned = await render(PopoverFixture, { props: { closeOnEsc: false } })
  await pinned.getByTestId('trigger').click()
  await expect.element(pinned.getByTestId('content')).toBeVisible()
  await userEvent.keyboard('{Escape}')
  await expect.element(pinned.getByTestId('open-state')).toHaveTextContent('open')
})

test('forceMount keeps the panel mounted and hidden when closed', async () => {
  const screen = await render(PopoverFixture, { props: { forceMount: true } })

  expect(getComputedStyle(positioner()).display).toBe('none')

  await screen.getByTestId('trigger').click()
  await expect.element(screen.getByTestId('content')).toBeVisible()

  await userEvent.keyboard('{Escape}')
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('closed')
  expect(document.querySelector('.ui-popover-positioner')).not.toBeNull()
  expect(getComputedStyle(positioner()).display).toBe('none')
})

test('openOnTriggerClick: click toggles open with no manual wiring, matching Menu', async () => {
  const screen = await render(PopoverFixture, { props: { openOnTriggerClick: true } })
  expect(document.querySelector('.ui-popover-positioner')).toBeNull()

  await screen.getByTestId('trigger').click()
  await expect.element(screen.getByTestId('content')).toBeVisible()
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('open')

  await screen.getByTestId('trigger').click()
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('closed')
})

test('#trigger with setTriggerEl gets aria-expanded and aria-controls', async () => {
  const screen = await render(PopoverFixture, { props: { openOnTriggerClick: false } })
  const trigger = screen.getByTestId('trigger').element()
  expect(trigger.getAttribute('aria-expanded')).toBe('false')
  await screen.getByTestId('trigger').click()
  await expect.poll(() => trigger.getAttribute('aria-expanded')).toBe('true')
  const panelId = trigger.getAttribute('aria-controls')!
  expect(document.getElementById(panelId)?.classList.contains('ui-popover-panel')).toBe(true)
})

// Regression: a Popover mounted with `open` already true stayed hidden at (0,0).
test('a Popover mounted already open positions itself against its trigger', async () => {
  const screen = await render(PopoverOpenAtMountFixture)
  await screen.getByTestId('mount').click()
  await expect.element(screen.getByTestId('content')).toBeVisible()
  const triggerRect = (
    screen.getByTestId('trigger').element() as HTMLElement
  ).getBoundingClientRect()
  const rect = positioner().getBoundingClientRect()
  expect(rect.top).toBeGreaterThanOrEqual(triggerRect.bottom)
})

test('openPopover closed in the same tick still settles and never shows', async () => {
  const { defineComponent, h } = await import('vue')
  const { openPopover } = await import('../src/composables/usePopoverService')
  const PopoverHost = (await import('../src/components/PopoverHost/PopoverHost.vue')).default
  await render({ render: () => [h(PopoverHost), h('button', { id: 'early-anchor' }, 'Anchor')] })
  const handle = openPopover(defineComponent({ render: () => h('p', 'Body') }), {
    triggerEl: document.getElementById('early-anchor')!,
  })
  handle.close('early')
  await expect(handle.result).resolves.toBe('early')
  await vi.waitFor(() => expect(document.querySelector('.ui-popover-positioner')).toBeNull())
})

test('Escape that ends an IME composition does not close the popover', async () => {
  const screen = await render(PopoverFixture)
  await screen.getByTestId('trigger').click()
  await expect.element(screen.getByTestId('content')).toBeVisible()

  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', isComposing: true }))
  await new Promise((resolve) => setTimeout(resolve, 50))
  expect(screen.getByTestId('open-state').element().textContent).toBe('open')

  await userEvent.keyboard('{Escape}')
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('closed')
})

test('changing side or sideOffset while open repositions the panel', async () => {
  const side = shallowRef<'bottom' | 'top'>('bottom')
  const sideOffset = shallowRef(8)
  const anchor = shallowRef<HTMLElement | null>(null)
  await render(() => [
    h('button', { ref: anchor, id: 'reposition-trigger', style: 'margin: 200px' }, 'anchor'),
    h(
      Popover as never,
      {
        open: true,
        triggerEl: anchor.value,
        side: side.value,
        sideOffset: sideOffset.value,
      },
      () => h('p', 'content'),
    ),
  ])
  const trigger = document.getElementById('reposition-trigger')!
  await vi.waitFor(() => expect(positioner().style.visibility).toBe('visible'))
  expect(positioner().dataset.side).toBe('bottom')

  side.value = 'top'
  await vi.waitFor(() => expect(positioner().dataset.side).toBe('top'))
  const before = positioner().getBoundingClientRect().bottom
  expect(before).toBeLessThanOrEqual(trigger.getBoundingClientRect().top)

  sideOffset.value = 40
  await nextTick()
  await vi.waitFor(() =>
    expect(
      trigger.getBoundingClientRect().top - positioner().getBoundingClientRect().bottom,
    ).toBeCloseTo(40, 0),
  )
})

test('a closing popover lets clicks through to what is under it', async () => {
  const open = shallowRef(true)
  await render(
    () => [
      h(
        'button',
        { 'data-testid': 'under', style: 'position: fixed; inset: 0; z-index: 0' },
        'under',
      ),
      h(
        Popover as never,
        { open: open.value },
        {
          trigger: ({ setTriggerEl }: { setTriggerEl: (el: unknown) => void }) =>
            h(
              'button',
              { ref: setTriggerEl, style: 'position: relative; margin: 120px' },
              'Trigger',
            ),
          default: () => h('p', { style: 'margin: 0; padding: 2rem' }, 'Body'),
        },
      ),
    ],
    { global: { stubs: { transition: false } } },
  )
  const panel = () => document.querySelector<HTMLElement>('.ui-popover-panel')
  await vi.waitFor(() => expect(Number(getComputedStyle(panel()!).opacity)).toBe(1))
  const box = panel()!.getBoundingClientRect()
  const [x, y] = [box.left + box.width / 2, box.top + box.height / 2]
  expect(panel()!.contains(document.elementFromPoint(x, y))).toBe(true)
  open.value = false
  // The moment it starts leaving, a click there lands on what's underneath.
  await vi.waitFor(() =>
    expect(document.querySelector('.ui-popover-positioner[data-ui-leaving]')).not.toBeNull(),
  )
  expect(document.elementFromPoint(x, y)?.getAttribute('data-testid')).toBe('under')
})

test('Tab steps from the trigger into the panel, and past its last element closes it and moves on', async () => {
  const screen = await render(() =>
    h('div', [
      h(
        Popover,
        { openOnTriggerClick: true, motion: false },
        {
          trigger: () => h('button', { 'data-testid': 'trigger' }, 'Open'),
          default: () => [
            h('button', { 'data-testid': 'a' }, 'A'),
            h('button', { 'data-testid': 'b' }, 'B'),
          ],
        },
      ),
      h('button', { 'data-testid': 'after' }, 'After'),
    ]),
  )
  await screen.getByTestId('trigger').click()
  await expect.element(screen.getByTestId('a')).toBeVisible()
  const focused = () => document.activeElement?.getAttribute('data-testid')
  await userEvent.keyboard('{Tab}')
  expect(focused()).toBe('a')
  await userEvent.keyboard('{Tab}')
  expect(focused()).toBe('b')
  await userEvent.keyboard('{Shift>}{Tab}{/Shift}')
  expect(focused()).toBe('a')
  await userEvent.keyboard('{Tab}{Tab}')
  expect(focused()).toBe('after')
  await vi.waitFor(() => expect(document.querySelector('.ui-popover-positioner')).toBeNull())
})

test('Popover: ui.body reaches the element around your content', async () => {
  render(() =>
    h(
      Popover as never,
      { open: true, motion: false, ui: { body: { class: 'tight', style: { padding: '4px' } } } },
      { default: () => 'Body' },
    ),
  )
  await vi.waitFor(() => expect(document.querySelector('.ui-popover-body')).not.toBeNull())
  const body = document.querySelector<HTMLElement>('.ui-popover-body')!
  expect(body).toHaveClass('tight')
  expect(getComputedStyle(body).padding).toBe('4px')
})

test('Popover: the panel is a non-modal dialog named by its trigger, with data-state', async () => {
  const open = shallowRef(false)
  const screen = await render(() =>
    h(
      Popover as never,
      { open: open.value, 'onUpdate:open': (v: boolean) => (open.value = v), motion: false },
      {
        trigger: ({ setTriggerEl }: { setTriggerEl: (el: unknown) => void }) =>
          h('button', { ref: setTriggerEl, onClick: () => (open.value = !open.value) }, 'Filters'),
        default: () => h('button', 'Apply'),
      },
    ),
  )
  await screen.getByRole('button', { name: 'Filters' }).click()
  await expect.element(screen.getByRole('dialog', { name: 'Filters' })).toBeVisible()
  const panel = document.querySelector<HTMLElement>('.ui-popover-panel')!
  expect(panel).toHaveAttribute('aria-modal', 'false')
  expect(panel).toHaveAttribute('data-state', 'open')
})

test('Popover: your own role and name win, and a closed force-mounted panel says closed', async () => {
  render(() =>
    h(
      Popover as never,
      { open: false, forceMount: true, role: 'region', 'aria-label': 'Help' },
      { default: () => 'Help' },
    ),
  )
  await vi.waitFor(() => expect(document.querySelector('.ui-popover-panel')).not.toBeNull())
  const panel = document.querySelector<HTMLElement>('.ui-popover-panel')!
  expect(panel).toHaveAttribute('role', 'region')
  expect(panel).not.toHaveAttribute('aria-modal')
  expect(panel).not.toHaveAttribute('aria-labelledby')
  expect(panel).toHaveAttribute('data-state', 'closed')
})

describe('openOnTriggerHover', () => {
  const panel = () => document.querySelector<HTMLElement>('.ui-popover-panel')
  const shown = () =>
    !!panel() && panel()!.closest<HTMLElement>('.ui-popover-positioner')!.style.display !== 'none'
  async function hoverCard(extra: Record<string, unknown> = {}) {
    const changes: string[] = []
    const screen = await render({
      render: () =>
        h(
          Popover,
          {
            openOnTriggerHover: true,
            openDelay: 60,
            closeDelay: 60,
            'onOpen-change': (value: boolean, details: { reason: string }) =>
              changes.push(`${value}:${details.reason}`),
            ...extra,
          },
          {
            trigger: () => h('a', { href: '#', class: 'who' }, 'Alex'),
            default: () => h('p', { class: 'card' }, 'Alex Morgan, Design'),
          },
        ),
    })
    return { screen, changes, trigger: screen.container.querySelector<HTMLElement>('.who')! }
  }

  test('resting on the trigger opens it after the delay, not before', async () => {
    const { trigger } = await hoverCard()
    await userEvent.hover(trigger)
    await new Promise((r) => setTimeout(r, 20))
    expect(shown()).toBe(false)
    await vi.waitFor(() => expect(shown()).toBe(true))
  })

  test('hover cards are one group: the next opens at once and the one showing closes', async () => {
    const screen = await render({
      render: () =>
        h('div', [
          ...['Alex', 'Sam'].map((name) =>
            h(
              Popover,
              { openOnTriggerHover: true, openDelay: 400, closeDelay: 400, motion: false },
              {
                trigger: () => h('a', { href: '#', class: `who-${name}` }, name),
                default: () => h('p', { class: `card-${name}` }, name),
              },
            ),
          ),
          h('p', { class: 'away' }, 'elsewhere'),
        ]),
    })
    const card = (name: string) => {
      const el = document.querySelector<HTMLElement>(`.card-${name}`)
      const box = el?.closest<HTMLElement>('.ui-popover-positioner')
      return !!box && box.style.display !== 'none'
    }
    await userEvent.hover(screen.container.querySelector('.who-Alex')!)
    await vi.waitFor(() => expect(card('Alex')).toBe(true))
    const start = performance.now()
    await userEvent.hover(screen.container.querySelector('.who-Sam')!)
    await vi.waitFor(() => expect(card('Sam')).toBe(true))
    expect(performance.now() - start).toBeLessThan(300)
    await vi.waitFor(() => expect(card('Alex')).toBe(false))
    // Gone cold: the full wait again.
    await userEvent.hover(screen.container.querySelector('.away')!)
    await vi.waitFor(() => expect(card('Sam')).toBe(false))
    await new Promise((r) => setTimeout(r, 350))
    const cold = performance.now()
    await userEvent.hover(screen.container.querySelector('.who-Alex')!)
    await vi.waitFor(() => expect(card('Alex')).toBe(true))
    expect(performance.now() - cold).toBeGreaterThanOrEqual(380)
  })

  test('a hand-off of your own (as the HoverCard recipe does) closes the last card before the group would', async () => {
    const open = { Alex: shallowRef(false), Sam: shallowRef(false) }
    const handedOver: string[] = []
    const closes: string[] = []
    for (const [name, other] of [
      ['Alex', 'Sam'],
      ['Sam', 'Alex'],
    ] as const)
      watch(open[name], (now) => {
        if (now && open[other].value) {
          handedOver.push(other)
          open[other].value = false
        }
      })
    const screen = await render({
      render: () =>
        h(
          'div',
          (['Alex', 'Sam'] as const).map((name) =>
            h(
              Popover,
              {
                open: open[name].value,
                'onUpdate:open': (v: boolean) => (open[name].value = v),
                'onOpen-change': (v: boolean) => !v && closes.push(name),
                openOnTriggerHover: true,
                openDelay: 60,
                closeDelay: 400,
                motion: false,
              },
              {
                trigger: () => h('a', { href: '#', class: `who-${name}` }, name),
                default: () => h('p', name),
              },
            ),
          ),
        ),
    })
    await userEvent.hover(screen.container.querySelector('.who-Alex')!)
    await vi.waitFor(() => expect(open.Alex.value).toBe(true))
    await userEvent.hover(screen.container.querySelector('.who-Sam')!)
    await vi.waitFor(() => expect(open.Sam.value).toBe(true))
    await new Promise((r) => setTimeout(r, 50))
    expect(open.Alex.value).toBe(false)
    expect(handedOver).toEqual(['Alex'])
    // The group found it already closed: no second close.
    expect(closes).toEqual([])
  })

  test('moving onto the panel keeps it; leaving both closes it, as a hover close', async () => {
    const { trigger, changes } = await hoverCard()
    await userEvent.hover(trigger)
    await vi.waitFor(() => expect(shown()).toBe(true))
    await userEvent.hover(panel()!)
    await new Promise((r) => setTimeout(r, 150))
    expect(shown()).toBe(true)
    await userEvent.hover(document.body)
    await vi.waitFor(() => expect(changes).toContain('false:hover'))
  })

  test('keyboard focus opens it at once, and focus leaving closes it', async () => {
    const { trigger } = await hoverCard()
    await userEvent.tab()
    expect(document.activeElement).toBe(trigger)
    await vi.waitFor(() => expect(shown()).toBe(true))
    await userEvent.tab({ shift: true })
    await vi.waitFor(() => expect(shown()).toBe(false))
  })

  test('a hover in the same tick as mount still opens it, its timers not loaded yet', async () => {
    const pointer = { bubbles: false, pointerType: 'mouse' }
    render({
      setup() {
        const root = shallowRef<HTMLElement>()
        onMounted(() =>
          root
            .value!.querySelector('.ui-popover-trigger')!
            .dispatchEvent(new PointerEvent('pointerenter', pointer)),
        )
        return () =>
          h('div', { ref: root }, [
            h(
              Popover,
              { openOnTriggerHover: true, openDelay: 30 },
              {
                trigger: () => h('a', { href: '#' }, 'Alex'),
                default: () => h('p', 'Alex Morgan'),
              },
            ),
          ])
      },
    })
    await vi.waitFor(() => expect(shown()).toBe(true))
  })

  test('turned on later, the first hover opens it', async () => {
    const on = shallowRef(false)
    const screen = await render({
      render: () =>
        h(
          Popover,
          { openOnTriggerHover: on.value, openDelay: 30 },
          {
            trigger: () => h('a', { href: '#', class: 'who' }, 'Alex'),
            default: () => h('p', 'Alex Morgan'),
          },
        ),
    })
    on.value = true
    await nextTick()
    const trigger = screen.container.querySelector('.ui-popover-trigger')!
    trigger.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
    await vi.waitFor(() => expect(shown()).toBe(true))
    trigger.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }))
    await vi.waitFor(() => expect(shown()).toBe(false))
  })

  test('a click does not toggle a hover-only popover', async () => {
    const { trigger, changes } = await hoverCard({ openDelay: 5000 })
    trigger.addEventListener('click', (event) => event.preventDefault())
    trigger.click()
    await new Promise((r) => setTimeout(r, 50))
    expect(shown()).toBe(false)
    expect(changes).toEqual([])
  })
})
