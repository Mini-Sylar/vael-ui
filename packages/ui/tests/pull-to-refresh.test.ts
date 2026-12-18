import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, nextTick } from 'vue'
import PullToRefresh from '../src/components/PullToRefresh/PullToRefresh.vue'
import PullToRefreshFixture from './fixtures/PullToRefreshFixture.vue'

/**
 * vueuse's `useEventListener` attaches to a computed target ref via a
 * `watch` that flushes a tick after mount, not synchronously within
 * `render()` — a pointerdown dispatched immediately after `render()` can
 * race ahead of that attachment and land on no listener at all. Real
 * pointer input always arrives well after mount, so this is purely a test
 * artifact; this tick absorbs it.
 */
async function settle() {
  await nextTick()
}

function root(): HTMLElement {
  const el = document.querySelector<HTMLElement>('.ptr-fixture')
  if (!el) throw new Error('root not in DOM')
  return el
}

function zone(): HTMLElement {
  const el = document.querySelector<HTMLElement>('.ui-pull-to-refresh-zone')
  if (!el) throw new Error('zone not in DOM')
  return el
}

// How far the pull has opened: the content moves down by transform, the zone slides with it.
function zoneHeight(): number {
  const track = root().querySelector('.ui-pull-to-refresh-track')!
  const transform = getComputedStyle(track).transform
  return transform === 'none' ? 0 : new DOMMatrix(transform).m42
}

function state(): string | undefined {
  return zone().dataset.state
}

function makeTouch(target: EventTarget, y: number, id = 1): Touch {
  return new Touch({
    identifier: id,
    target: target as Element,
    clientX: 0,
    clientY: y,
    pageX: 0,
    pageY: y,
  })
}

/** Returns false when the listener called preventDefault() (i.e. it held the native scroll back). */
function fireTouch(el: Element, type: string, live: Touch[], changed: Touch[]): boolean {
  return el.dispatchEvent(
    new TouchEvent(type, {
      bubbles: true,
      cancelable: true,
      touches: live,
      targetTouches: live,
      changedTouches: changed,
    }),
  )
}

type InputKind = 'pointer' | 'touch'

/** One gesture through either PointerEvents or TouchEvents; `move` returns false when preventDefaulted. */
function gesture(kind: InputKind, el: Element) {
  const pointerId = 1
  const pointer = (type: string, clientY: number) =>
    el.dispatchEvent(new PointerEvent(type, { clientY, pointerId, bubbles: true }))
  const touch = (type: string, y: number, live: boolean) => {
    const t = makeTouch(el, y)
    return fireTouch(el, type, live ? [t] : [], [t])
  }
  return {
    start: (y: number) =>
      kind === 'pointer' ? pointer('pointerdown', y) : touch('touchstart', y, true),
    move: (y: number) =>
      kind === 'pointer' ? pointer('pointermove', y) : touch('touchmove', y, true),
    end: (y: number) =>
      kind === 'pointer' ? pointer('pointerup', y) : touch('touchend', y, false),
  }
}

async function drag(kind: InputKind, el: Element, startY: number, endY: number, ms: number) {
  const g = gesture(kind, el)
  g.start(startY)
  // Real wait: release velocity uses elapsed time.
  await new Promise((r) => setTimeout(r, ms))
  const notPrevented = g.move(endY)
  g.end(endY)
  return { movePrevented: notPrevented === false }
}

const inputs: InputKind[] = ['pointer', 'touch']

test.each(inputs)(
  '%s: a slow pull below threshold releases back to idle without calling onRefresh',
  async (kind) => {
    const onRefresh = vi.fn().mockResolvedValue(undefined)
    await render(PullToRefreshFixture, { props: { onRefresh } })
    await settle()

    // delta 30 (below the 60px threshold) over 150ms — 0.2px/ms, well under
    // the 0.5px/ms flick gate, so distance is the only thing being exercised.
    await drag(kind, root(), 20, 50, 150)

    await vi.waitFor(() => expect(state()).toBe('idle'))
    await vi.waitFor(() => expect(zoneHeight()).toBeCloseTo(0, 0))
    expect(onRefresh).not.toHaveBeenCalled()
  },
)

test.each(inputs)(
  '%s: a pull past threshold walks pulling -> ready -> loading -> done -> idle and calls onRefresh once',
  async (kind) => {
    const onRefresh = vi.fn().mockResolvedValue(undefined)
    await render(PullToRefreshFixture, { props: { onRefresh } })
    await settle()
    const g = gesture(kind, root())

    g.start(20)
    g.move(60) // delta 40
    await vi.waitFor(() => expect(state()).toBe('pulling'))

    g.move(110) // delta 90
    await vi.waitFor(() => expect(state()).toBe('ready'))

    g.end(110)
    await vi.waitFor(() => expect(['loading', 'done']).toContain(state()))
    await vi.waitFor(() => expect(state()).toBe('idle'), { timeout: 1500 })

    expect(onRefresh).toHaveBeenCalledTimes(1)
  },
)

test.each(inputs)(
  '%s: a drag while scrollTop > 0 never engages and never preventDefaults — pull-to-refresh is top-only',
  async (kind) => {
    const onRefresh = vi.fn().mockResolvedValue(undefined)
    await render(PullToRefreshFixture, { props: { onRefresh } })
    await settle()

    root().scrollTop = 100
    const { movePrevented } = await drag(kind, root(), 20, 140, 10)

    expect(movePrevented).toBe(false) // native scroll keeps the gesture
    expect(state()).toBe('idle')
    expect(zoneHeight()).toBeCloseTo(0, 0)
    expect(onRefresh).not.toHaveBeenCalled()
  },
)

test('a fast short flick below threshold still calls onRefresh', async () => {
  const onRefresh = vi.fn().mockResolvedValue(undefined)
  await render(PullToRefreshFixture, { props: { onRefresh } })
  await settle()

  // delta 35 (below the 60px threshold) over 20ms — 1.75px/ms, a decisive
  // flick that should commit despite not reaching the raw distance.
  await drag('pointer', root(), 20, 55, 20)

  await vi.waitFor(() => expect(onRefresh).toHaveBeenCalledOnce())
})

test('programmatic refresh() walks the same loading/done state machine', async () => {
  const onRefresh = vi.fn().mockResolvedValue(undefined)
  const screen = await render(PullToRefreshFixture, { props: { onRefresh } })
  await settle()

  await screen.getByTestId('programmatic-refresh').click()
  await vi.waitFor(() => expect(['loading', 'done']).toContain(state()))
  await vi.waitFor(() => expect(state()).toBe('idle'), { timeout: 1500 })

  expect(onRefresh).toHaveBeenCalledTimes(1)
})

test('the #indicator slot receives state and progress', async () => {
  const onRefresh = vi.fn().mockResolvedValue(undefined)
  const screen = await render(PullToRefreshFixture, { props: { onRefresh, customIndicator: true } })
  await settle()
  const pointerId = 1

  // Holds mid-drag (no release) so `ready` stays observable instead of
  // racing straight into `loading` the instant a release commits.
  root().dispatchEvent(new PointerEvent('pointerdown', { clientY: 20, pointerId, bubbles: true }))
  root().dispatchEvent(new PointerEvent('pointermove', { clientY: 110, pointerId, bubbles: true }))

  await vi.waitFor(() =>
    expect.element(screen.getByTestId('custom-indicator')).toHaveTextContent('ready:1.00'),
  )
})

test('an onRefresh that rejects still settles back to idle instead of getting stuck loading', async () => {
  const onRefresh = vi.fn().mockRejectedValue(new Error('boom'))
  const screen = await render(PullToRefreshFixture, { props: { onRefresh } })
  await settle()

  await screen.getByTestId('programmatic-refresh').click()
  await vi.waitFor(() => expect(['loading', 'done']).toContain(state()))
  await vi.waitFor(() => expect(state()).toBe('idle'), { timeout: 2000 })

  expect(onRefresh).toHaveBeenCalledTimes(1)
})

// ── Touch input ─────────────────────────────────────────────────────────────
// The engine is touch-first: a non-passive `touchmove` + `preventDefault()` is
// the only thing a browser actually honours to hold back the native scroll /
// overscroll-bounce for the span of a pull. These cover that path directly.

test('touchmove during a pull is preventDefaulted, so the container cannot scroll under it', async () => {
  const onRefresh = vi.fn().mockResolvedValue(undefined)
  await render(PullToRefreshFixture, { props: { onRefresh } })
  await settle()

  const start = makeTouch(root(), 20)
  fireTouch(root(), 'touchstart', [start], [start])

  const move = makeTouch(root(), 70) // downward, from the top
  const notPrevented = fireTouch(root(), 'touchmove', [move], [move])
  fireTouch(root(), 'touchend', [], [move])

  expect(notPrevented).toBe(false) // preventDefault() ran
})

test('a touch that starts on something that owns its drag (touch-action: none) is not a pull', async () => {
  const onRefresh = vi.fn().mockResolvedValue(undefined)
  await render(PullToRefreshFixture, { props: { onRefresh } })
  await settle()

  const handle = document.createElement('div')
  handle.style.touchAction = 'none'
  root().appendChild(handle)
  const start = makeTouch(handle, 20)
  fireTouch(handle, 'touchstart', [start], [start])
  const move = makeTouch(handle, 90)
  const notPrevented = fireTouch(handle, 'touchmove', [move], [move])
  fireTouch(handle, 'touchend', [], [move])
  handle.remove()

  expect(notPrevented).toBe(true)
  expect(state()).toBe('idle')
})

test('a touch that starts as an upward move at the top does not engage', async () => {
  const onRefresh = vi.fn().mockResolvedValue(undefined)
  await render(PullToRefreshFixture, { props: { onRefresh } })
  await settle()

  const start = makeTouch(root(), 80)
  fireTouch(root(), 'touchstart', [start], [start])
  const move = makeTouch(root(), 40) // upward
  const notPrevented = fireTouch(root(), 'touchmove', [move], [move])
  fireTouch(root(), 'touchend', [], [move])

  expect(notPrevented).toBe(true)
  expect(state()).toBe('idle')
  expect(onRefresh).not.toHaveBeenCalled()
})

test('wrapping content in a grid, it shrinks with the grid instead of growing to its widest row', async () => {
  const { h } = await import('vue')
  const { default: PullToRefresh } =
    await import('../src/components/PullToRefresh/PullToRefresh.vue')
  const screen = await render({
    render: () =>
      h('div', { class: 'grid', style: 'display: grid; inline-size: 320px' }, [
        h(
          PullToRefresh,
          { onRefresh: () => {}, scrollEl: document.documentElement },
          // A wide table in its own scroll box, as a DataTable is.
          () =>
            h('div', { style: 'overflow-x: auto' }, [h('div', { style: 'inline-size: 1000px' })]),
        ),
      ]),
  })
  const root = screen.container.querySelector<HTMLElement>('.ui-pull-to-refresh-root')!
  expect(root.getBoundingClientRect().width).toBe(320)
})

test('a pull moves the content by transform: no layout writes, the zone stays one size', async () => {
  const onRefresh = vi.fn().mockResolvedValue(undefined)
  await render(PullToRefreshFixture, { props: { onRefresh } })
  await settle()
  const before = zone().style.blockSize
  const content = root().querySelector<HTMLElement>('.ui-pull-to-refresh-track')!
  const top = content.offsetTop
  const g = gesture('pointer', root())
  g.start(20)
  g.move(70)
  await vi.waitFor(() => expect(zoneHeight()).toBeCloseTo(50, 0))
  // Layout untouched: the content's place and the zone's size are where they were.
  expect(content.offsetTop).toBe(top)
  expect(zone().style.blockSize).toBe(before)
  // The zone's bottom edge meets the content.
  expect(zone().getBoundingClientRect().bottom).toBeCloseTo(content.getBoundingClientRect().top, 0)
  // The indicator is centred in the gap.
  const box = zone().querySelector('.ui-pull-to-refresh-indicator')!.getBoundingClientRect()
  const gapTop = root().getBoundingClientRect().top
  expect((box.top + box.bottom) / 2 - gapTop).toBeCloseTo(25, 0)
  g.end(70)
})

test('ui.track reaches the box around the content, beside its own slide', async () => {
  const screen = await render(PullToRefresh, {
    props: {
      onRefresh: () => {},
      ui: { track: { class: 'my-track', style: { display: 'flex' } } },
    },
    slots: { default: () => h('p', 'content') },
  })
  const track = screen.container.querySelector<HTMLElement>('.ui-pull-to-refresh-track')!
  expect(track.classList.contains('my-track')).toBe(true)
  expect(getComputedStyle(track).display).toBe('flex')
  expect(track.textContent).toBe('content')
})
