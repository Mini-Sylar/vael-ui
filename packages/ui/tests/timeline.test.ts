import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import TimelineFixture from './fixtures/TimelineFixture.vue'
import Timeline from '../src/components/Timeline/Timeline.vue'

function stepsIn(
  screen: Awaited<ReturnType<typeof render>>,
  testId: string,
): NodeListOf<HTMLElement> {
  return screen.container.querySelectorAll<HTMLElement>(
    `[data-testid="${testId}"] .ui-timeline-step`,
  )
}

test('items are opaque — plain strings render via the bare fallback with no assumed shape', async () => {
  const screen = await render(TimelineFixture, {})
  const steps = stepsIn(screen, 'plain')
  expect(steps).toHaveLength(3)
  await expect.element(steps[0]!).toHaveTextContent('Order placed')
})

test('with neither completed/active/current given, no data attrs are set and every connector is unfilled', async () => {
  const screen = await render(TimelineFixture, {})
  const steps = stepsIn(screen, 'plain')
  steps.forEach((step) => {
    expect(step.hasAttribute('data-completed')).toBe(false)
    expect(step.hasAttribute('data-active')).toBe(false)
  })
  const connectors = screen.container.querySelectorAll(
    '[data-testid="plain"] .ui-timeline-connector',
  )
  connectors.forEach((c) => expect(c.hasAttribute('data-filled')).toBe(false))
})

test('completed is derived from the item via the consumer-supplied function, not a field on it', async () => {
  const screen = await render(TimelineFixture, {})
  const steps = stepsIn(screen, 'completed')
  expect(steps[0]!.hasAttribute('data-completed')).toBe(true)
  expect(steps[1]!.hasAttribute('data-completed')).toBe(false)
  const connectors = screen.container.querySelectorAll(
    '[data-testid="completed"] .ui-timeline-connector',
  )
  expect(connectors[0]!.hasAttribute('data-filled')).toBe(true)
})

test('completed and active are independent — a step can be both at once', async () => {
  const screen = await render(TimelineFixture, {})
  const step = stepsIn(screen, 'both-flags')[0]!
  expect(step.hasAttribute('data-completed')).toBe(true)
  expect(step.hasAttribute('data-active')).toBe(true)
})

test('the #item slot fully controls content — a range-shaped item with start/end renders however the consumer wants', async () => {
  const screen = await render(TimelineFixture, {})
  await expect
    .element(
      screen.container.querySelector<HTMLElement>('[data-testid="range"] .ui-timeline-content')!,
    )
    .toHaveTextContent('Mon – Wed')
})

test('the #marker slot fully overrides the default dot and receives completed/active independently', async () => {
  const screen = await render(TimelineFixture, {})
  expect(screen.container.querySelector('[data-testid="marker"] .ui-timeline-dot')).toBeNull()
  await expect
    .element(
      screen.container.querySelector<HTMLElement>('[data-testid="marker"] .ui-timeline-marker')!,
    )
    .toHaveTextContent('marker:false:true')
})

test('itemKey lets a consumer identify items other than by index', async () => {
  const screen = await render(TimelineFixture, {})
  expect(stepsIn(screen, 'keyed')).toHaveLength(2)
  await expect.element(stepsIn(screen, 'keyed')[0]!).toHaveTextContent('A')
})

test('orientation prop drives the root modifier class', async () => {
  const screen = await render(TimelineFixture, {})
  expect(screen.container.querySelector('[data-testid="plain"] .ui-timeline')!.className).toContain(
    'ui-timeline--vertical',
  )
  expect(
    screen.container.querySelector('[data-testid="horizontal"] .ui-timeline')!.className,
  ).toContain('ui-timeline--horizontal')
})

test('the #opposite slot renders on the other side of the line and only reserves that column when used', async () => {
  const screen = await render(TimelineFixture, {})
  await expect
    .element(
      screen.container.querySelector<HTMLElement>(
        '[data-testid="opposite"] .ui-timeline-opposite',
      )!,
    )
    .toHaveTextContent('May 2025')
  // No #opposite given elsewhere — that column shouldn't exist there at all.
  expect(screen.container.querySelector('[data-testid="plain"] .ui-timeline-opposite')).toBeNull()
  expect(
    screen.container.querySelector('[data-testid="opposite"] .ui-timeline')!.className,
  ).toContain('ui-timeline--has-opposite')
})

test('the connector actually reaches from one marker to the next, regardless of content height', async () => {
  const screen = await render(TimelineFixture, {})
  const markers = screen.container.querySelectorAll<HTMLElement>(
    '[data-testid="completed"] .ui-timeline-marker',
  )
  const connector = screen.container.querySelector<HTMLElement>(
    '[data-testid="completed"] .ui-timeline-connector',
  )!
  const firstMarkerRect = markers[0]!.getBoundingClientRect()
  const secondMarkerRect = markers[1]!.getBoundingClientRect()
  const connectorRect = connector.getBoundingClientRect()
  // Allow a couple px of slack for the marker's own halo/border box.
  expect(connectorRect.top).toBeLessThanOrEqual(firstMarkerRect.bottom + 2)
  expect(connectorRect.bottom).toBeGreaterThanOrEqual(secondMarkerRect.top - 2)
})

test("with #opposite, every row's marker lands at the same X regardless of that row's own opposite text width", async () => {
  const screen = await render(TimelineFixture, {})
  const markers = screen.container.querySelectorAll<HTMLElement>(
    '[data-testid="opposite"] .ui-timeline-marker',
  )
  expect(markers.length).toBeGreaterThan(1)
  const lefts = [...markers].map((m) => m.getBoundingClientRect().left)
  lefts.forEach((left) => expect(left).toBeCloseTo(lefts[0]!, 1))
})

test('pulse is off by default — no animation on the active marker unless the pulse prop is set', async () => {
  const screen = await render(TimelineFixture, {})
  const offRoot = screen.container.querySelector('[data-testid="pulse-off"] .ui-timeline')!
  const onRoot = screen.container.querySelector('[data-testid="pulse-on"] .ui-timeline')!
  expect(offRoot.className).not.toContain('ui-timeline--pulse')
  expect(onRoot.className).toContain('ui-timeline--pulse')

  const offBefore = getComputedStyle(
    screen.container.querySelector('[data-testid="pulse-off"] .ui-timeline-marker')!,
    '::before',
  )
  expect(offBefore.animationName).toBe('none')
})

test('motion=false also disables the dot and connector transitions, not just list add/remove', async () => {
  const screen = await render(TimelineFixture, {})

  const offDot = getComputedStyle(
    screen.container.querySelector('[data-testid="no-motion"] .ui-timeline-dot')!,
  )
  expect(offDot.transitionProperty).toBe('background-color')

  const offConnectorAfter = getComputedStyle(
    screen.container.querySelector('[data-testid="no-motion"] .ui-timeline-connector')!,
    '::after',
  )
  expect(offConnectorAfter.transitionDuration).toBe('0s')

  const onConnectorAfter = getComputedStyle(
    screen.container.querySelector('[data-testid="motion-on"] .ui-timeline-connector')!,
    '::after',
  )
  expect(onConnectorAfter.transitionDuration).not.toBe('0s')
})

test('current derives completed/active from a plain linear index', async () => {
  const screen = await render(TimelineFixture, {})
  const steps = stepsIn(screen, 'current')
  expect(steps[0]!.hasAttribute('data-active')).toBe(true)
  expect(steps[0]!.hasAttribute('data-completed')).toBe(false)
  expect(steps[1]!.hasAttribute('data-active')).toBe(false)
  expect(steps[1]!.hasAttribute('data-completed')).toBe(false)

  await screen.getByTestId('advance').click()
  await expect.poll(() => stepsIn(screen, 'current')[0]!.hasAttribute('data-completed')).toBe(true)
  expect(stepsIn(screen, 'current')[1]!.hasAttribute('data-active')).toBe(true)
})

test('completed and active fall back to current independently, per-flag', async () => {
  const screen = await render(TimelineFixture, {})
  const steps = stepsIn(screen, 'current-with-completed')
  // `completed` is explicit (item.done); `active` wasn't given at all, so it still falls back
  // to current=0 on its own — the two flags resolve independently, not as an all-or-nothing pair.
  expect(steps[0]!.hasAttribute('data-completed')).toBe(true)
  expect(steps[0]!.hasAttribute('data-active')).toBe(true)
  expect(steps[1]!.hasAttribute('data-completed')).toBe(false)
  expect(steps[1]!.hasAttribute('data-active')).toBe(false)
})

test('pushing a new item renders an additional step reactively', async () => {
  const screen = await render(TimelineFixture, {})
  expect(stepsIn(screen, 'reactive')).toHaveLength(1)

  await screen.getByTestId('push-item').click()
  await expect.poll(() => stepsIn(screen, 'reactive').length).toBe(2)
})

test('motion hooks get the entering step and its parts, including the line leading into it', async () => {
  const onEnter = vi.fn((_parts: Record<string, HTMLElement>) => undefined)
  const screen = await render(Timeline, {
    props: { items: ['a', 'b'], motion: { enter: onEnter } },
    global: { stubs: { 'transition-group': false } },
  })
  await screen.rerender({ items: ['a', 'b', 'c'] })
  await vi.waitFor(() => expect(onEnter).toHaveBeenCalled())

  const [parts] = onEnter.mock.calls.at(-1)!
  const steps = screen.container.querySelectorAll('.ui-timeline-step')
  expect(parts.item).toBe(steps[2])
  expect(parts.marker).toBe(steps[2]!.querySelector('.ui-timeline-marker'))
  expect(parts.content).toBe(steps[2]!.querySelector('.ui-timeline-content'))
  // The last step has no line below it.
  expect(parts.connector).toBeUndefined()
  expect(parts.previousConnector).toBe(steps[1]!.querySelector('.ui-timeline-connector'))
})

test("motion values for a step's parts play on them with the step; `false` adds at once", async () => {
  const screen = await render(Timeline, {
    props: {
      items: ['a'],
      motion: { initial: { marker: { scale: 0.5 } }, spring: { damping: 1, response: 0.4 } },
    },
    global: { stubs: { 'transition-group': false } },
  })
  await screen.rerender({ items: ['a', 'b'] })
  const steps = () => screen.container.querySelectorAll('.ui-timeline-step')
  await vi.waitFor(() => expect(steps()).toHaveLength(2))
  const marker = steps()[1]!.querySelector<HTMLElement>('.ui-timeline-marker')!
  await vi.waitFor(() => expect(marker.getAnimations().length).toBeGreaterThan(0))
  // And the step itself, on its built-in look.
  expect(steps()[1]!.getAnimations().length).toBeGreaterThan(0)
  screen.unmount()

  const off = await render(Timeline, {
    props: { items: ['a'], motion: false },
    global: { stubs: { 'transition-group': false } },
  })
  await off.rerender({ items: ['a', 'b'] })
  const added = off.container.querySelectorAll<HTMLElement>('.ui-timeline-step')[1]!
  expect(added.getAnimations()).toHaveLength(0)
})

test.each(['horizontal', 'vertical'] as const)(
  'a %s timeline list carries no aria-orientation, which <ol> does not allow',
  async (orientation) => {
    const screen = await render(Timeline, {
      props: { items: ['a', 'b'], orientation },
      global: { stubs: { 'transition-group': false } },
    })
    const list = screen.container.querySelector('ol')!
    expect(list.hasAttribute('aria-orientation')).toBe(false)
  },
)

test('a step whose parts have exits stays opaque around them', async () => {
  const screen = await render(Timeline, {
    props: {
      items: ['a', 'b'],
      itemKey: (item: unknown) => String(item),
      motion: { exit: { marker: { scale: 0.4 } } },
    },
    global: { stubs: { 'transition-group': false } },
  })
  const first = () => screen.container.querySelector<HTMLElement>('.ui-timeline-step')!
  await vi.waitFor(() => expect(first()).not.toBeNull())
  const leaving = first()
  await screen.rerender({ items: ['b'] })
  let opacity = 1
  expect(leaving.isConnected).toBe(true)
  for (let i = 0; i < 20 && leaving.isConnected; i++) {
    await new Promise(requestAnimationFrame)
    // Gone during the frame: a detached element has no computed opacity.
    if (leaving.isConnected) opacity = Math.min(opacity, Number(getComputedStyle(leaving).opacity))
  }
  expect(opacity).toBe(1)
})

test("held while it closes, the steps after it don't jump back once it's gone", async () => {
  const screen = await render(Timeline, {
    props: {
      items: ['a', 'b'],
      itemKey: (item: unknown) => String(item),
      motion: {
        leaving: 'hold',
        exit: { item: { height: { value: 0, duration: 300, easing: 'linear' } } },
      },
    },
    global: { stubs: { 'transition-group': false } },
  })
  const steps = () => [...screen.container.querySelectorAll<HTMLElement>('.ui-timeline-step')]
  await vi.waitFor(() => expect(steps()).toHaveLength(2))
  const second = steps()[1]!
  const start = second.getBoundingClientRect().top
  await screen.rerender({ items: ['b'] })
  const tops: number[] = []
  for (let i = 0; i < 40; i++) {
    await new Promise(requestAnimationFrame)
    tops.push(second.getBoundingClientRect().top - start)
  }
  // It moved up as the step closed; it never went back down after.
  const up = tops.findIndex((t) => t < -10)
  expect(up).toBeGreaterThan(-1)
  expect(Math.max(...tops.slice(up + 1))).toBeLessThan(tops[up]! + 5)
})

test("held while your leave hook closes it, the steps after it don't jump back once it's gone", async () => {
  const screen = await render(Timeline, {
    props: {
      items: ['a', 'b'],
      itemKey: (item: unknown) => String(item),
      motion: {
        leaving: 'hold',
        leave: ({ item }: { item: HTMLElement }) =>
          item.animate([{ height: `${item.offsetHeight}px` }, { height: '0px' }], {
            duration: 300,
            fill: 'forwards',
          }),
      },
    },
    global: { stubs: { 'transition-group': false } },
  })
  const steps = () => [...screen.container.querySelectorAll<HTMLElement>('.ui-timeline-step')]
  await vi.waitFor(() => expect(steps()).toHaveLength(2))
  const second = steps()[1]!
  const start = second.getBoundingClientRect().top
  await screen.rerender({ items: ['b'] })
  const tops: number[] = []
  for (let i = 0; i < 40; i++) {
    await new Promise(requestAnimationFrame)
    tops.push(second.getBoundingClientRect().top - start)
  }
  const up = tops.findIndex((t) => t < -10)
  expect(up).toBeGreaterThan(-1)
  expect(Math.max(...tops.slice(up + 1))).toBeLessThan(tops[up]! + 5)
})

test('steps leaving together know their place and how many go: a close that staggers in reverse', async () => {
  const screen = await render(Timeline, {
    props: {
      items: ['a', 'b', 'c', 'd'],
      itemKey: (item: unknown) => String(item),
      motion: {
        exit: {
          item: ({ index, count = 1 }: { index: number; count?: number }) => ({
            opacity: { value: 0, duration: 200, delay: (count - 1 - index) * 0.1 },
          }),
        },
      },
    },
    global: { stubs: { 'transition-group': false } },
  })
  const steps = () => [...screen.container.querySelectorAll<HTMLElement>('.ui-timeline-step')]
  await vi.waitFor(() => expect(steps()).toHaveLength(4))
  const leaving = steps().slice(0, 3)
  await screen.rerender({ items: ['d'] })
  await vi.waitFor(() => expect(leaving[0]!.getAnimations().length).toBeGreaterThan(0))
  const delays = leaving.map((el) =>
    Math.round(Number(el.getAnimations()[0]!.effect!.getTiming().delay)),
  )
  expect(delays).toEqual([200, 100, 0])
})

test('with the built-in dots the line runs dot centre to dot centre, so a dot without a halo sits on it', async () => {
  const screen = await render(Timeline, { props: { items: ['One', 'Two', 'Three'] } })
  const dots = [...screen.container.querySelectorAll('.ui-timeline-dot')].map((el) =>
    el.getBoundingClientRect(),
  )
  const line = screen.container.querySelector('.ui-timeline-connector')!.getBoundingClientRect()
  const centre = (r: DOMRect) => r.top + r.height / 2
  expect(Math.abs(line.top - centre(dots[0]!))).toBeLessThanOrEqual(0.5)
  expect(Math.abs(line.bottom - centre(dots[1]!))).toBeLessThanOrEqual(0.5)
  // Behind the dot, which paints over it.
  const dot = screen.container.querySelector('.ui-timeline-dot')!
  const x = dots[0]!.left + dots[0]!.width / 2
  expect(document.elementFromPoint(x, centre(dots[0]!))).toBe(dot)
})

test('continues runs the line on past the last item, to the end of its row', async () => {
  const screen = await render(Timeline, { props: { items: ['One', 'Two'], continues: true } })
  const steps = screen.container.querySelectorAll('.ui-timeline-step')
  const last = steps[1]!.getBoundingClientRect()
  const line = steps[1]!.querySelector('.ui-timeline-connector')
  expect(line).not.toBeNull()
  expect(Math.abs(line!.getBoundingClientRect().bottom - last.bottom)).toBeLessThanOrEqual(0.5)
})
