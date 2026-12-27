import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, nextTick } from 'vue'
import PullToRefresh from '../src/components/PullToRefresh/PullToRefresh.vue'
import PullToRefreshFixture from './fixtures/PullToRefreshFixture.vue'
import './utils/touch'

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

function makeTouch(target: EventTarget, y: number, id = 1, x = 0): Touch {
  return new Touch({
    identifier: id,
    target: target as Element,
    clientX: x,
    clientY: y,
    pageX: x,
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

    // The pull meets resistance from the first pixel: in this 200px box, 60px of pull is ~160 of finger.
    g.move(220) // delta 200
    await vi.waitFor(() => expect(state()).toBe('ready'))

    g.end(220)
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

test('a fast flick refreshes once it is most of a pull, and a short one does not', async () => {
  const onRefresh = vi.fn().mockResolvedValue(undefined)
  await render(PullToRefreshFixture, { props: { onRefresh } })
  await settle()

  // A quick 40px flick is a twitch, not a pull.
  await drag('pointer', root(), 20, 60, 20)
  await vi.waitFor(() => expect(state()).toBe('idle'))
  expect(onRefresh).not.toHaveBeenCalled()

  // A quick 130px one: past 80% of the threshold once the resistance is counted.
  await drag('pointer', root(), 20, 150, 20)
  await vi.waitFor(() => expect(onRefresh).toHaveBeenCalledOnce())
})

test('the pull meets resistance from the first pixel', async () => {
  await render(PullToRefreshFixture, { props: { onRefresh: () => {} } })
  await settle()
  const g = gesture('touch', root())
  g.start(20)
  g.move(70) // delta 50
  await vi.waitFor(() => expect(state()).toBe('pulling'))
  const opened = zoneHeight()
  expect(opened).toBeGreaterThan(10)
  expect(opened).toBeLessThan(35)
  g.end(70)
})

test('a sideways swipe at the top stays the page’s, even as it drifts down', async () => {
  const onRefresh = vi.fn()
  await render(PullToRefreshFixture, { props: { onRefresh } })
  await settle()

  const start = makeTouch(root(), 20, 1, 20)
  fireTouch(root(), 'touchstart', [start], [start])
  const move = makeTouch(root(), 32, 1, 90) // 12px down, 70px across
  const notPrevented = fireTouch(root(), 'touchmove', [move], [move])
  const later = makeTouch(root(), 120, 1, 100) // then mostly down: still the page's
  const laterNotPrevented = fireTouch(root(), 'touchmove', [later], [later])
  fireTouch(root(), 'touchend', [], [later])

  expect(notPrevented).toBe(true)
  expect(laterNotPrevented).toBe(true)
  expect(state()).toBe('idle')
  expect(onRefresh).not.toHaveBeenCalled()
})

test('a box inside that scrolls on its own: a pull starts only when it is at its top', async () => {
  const onRefresh = vi.fn()
  await render(PullToRefreshFixture, { props: { onRefresh } })
  await settle()
  const inner = document.createElement('div')
  inner.style.cssText = 'block-size: 120px; overflow-y: auto'
  inner.innerHTML = '<div style="block-size: 600px">page</div>'
  root().querySelector('.ui-pull-to-refresh-track')!.prepend(inner)
  const page = inner.firstElementChild!

  const press = (y0: number, y1: number) => {
    const start = makeTouch(page, y0)
    fireTouch(page, 'touchstart', [start], [start])
    const move = makeTouch(page, y1)
    const notPrevented = fireTouch(page, 'touchmove', [move], [move])
    fireTouch(page, 'touchend', [], [move])
    return notPrevented
  }

  inner.scrollTop = 80
  await new Promise((r) => setTimeout(r, 250)) // past the just-scrolled window
  expect(press(20, 90)).toBe(true) // scrolled down: the box scrolls back up
  expect(state()).toBe('idle')

  inner.scrollTop = 0
  await new Promise((r) => setTimeout(r, 250))
  expect(press(20, 90)).toBe(false) // at its top: a pull
  inner.remove()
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
  root().dispatchEvent(new PointerEvent('pointermove', { clientY: 240, pointerId, bubbles: true }))

  await vi.waitFor(() =>
    expect.element(screen.getByTestId('custom-indicator')).toHaveTextContent('ready:1.00'),
  )
})

test('an onRefresh that rejects still settles back to idle instead of getting stuck loading', async () => {
  const onRefresh = vi.fn().mockRejectedValue(new Error('boom'))
  const screen = await render(PullToRefreshFixture, { props: { onRefresh } })
  await settle()

  await screen.getByTestId('programmatic-refresh').click()
  await vi.waitFor(() => expect(onRefresh).toHaveBeenCalledTimes(1))
  await vi.waitFor(() => expect(state()).toBe('idle'), { timeout: 2000 })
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

test('a slow pull holds the scroll back from its first pixel; up or sideways never does', async () => {
  await render(PullToRefreshFixture, { props: { onRefresh: vi.fn() } })
  await settle()
  const firstMove = (dx: number, dy: number) => {
    const start = makeTouch(root(), 20, 1, 20)
    fireTouch(root(), 'touchstart', [start], [start])
    const move = makeTouch(root(), 20 + dy, 1, 20 + dx)
    const left = fireTouch(root(), 'touchmove', [move], [move])
    fireTouch(root(), 'touchend', [], [move])
    return left ? 'page' : 'pull'
  }
  expect(firstMove(0, 1)).toBe('pull')
  expect(state()).toBe('idle') // held, not pulled yet
  expect(firstMove(1, 3)).toBe('pull')
  expect(firstMove(0, -1)).toBe('page')
  expect(firstMove(2, 1)).toBe('page')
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
  await vi.waitFor(() => expect(zoneHeight()).toBeGreaterThan(10))
  // Layout untouched: the content's place and the zone's size are where they were.
  expect(content.offsetTop).toBe(top)
  expect(zone().style.blockSize).toBe(before)
  // The zone's bottom edge meets the content.
  expect(zone().getBoundingClientRect().bottom).toBeCloseTo(content.getBoundingClientRect().top, 0)
  // The indicator is centred in the gap.
  const box = zone().querySelector('.ui-pull-to-refresh-indicator')!.getBoundingClientRect()
  const gapTop = root().getBoundingClientRect().top
  expect((box.top + box.bottom) / 2 - gapTop).toBeCloseTo(zoneHeight() / 2, 0)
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

test('a refresh that fails closes without saying "Updated"', async () => {
  let fail = () => {}
  const onRefresh = () => new Promise<void>((_, reject) => (fail = () => reject(new Error('off'))))
  const screen = await render(PullToRefreshFixture, { props: { onRefresh } })
  const said: string[] = []
  const status = screen.container.querySelector('[role="status"]')!
  new MutationObserver(() => said.push(status.textContent!)).observe(status, {
    childList: true,
    characterData: true,
    subtree: true,
  })
  screen.container.querySelector<HTMLElement>('[data-testid="programmatic-refresh"]')!.click()
  await vi.waitFor(() => expect(state()).toBe('loading'))
  fail()
  await vi.waitFor(() => expect(state()).toBe('idle'))
  expect(said).not.toContain('Updated')
})

test('a long maxPull is room to pull, not where the content waits', async () => {
  const screen = await render(PullToRefreshFixture, {
    props: { onRefresh: () => new Promise<void>(() => {}), maxPull: 160 },
  })
  screen.container.querySelector<HTMLElement>('[data-testid="programmatic-refresh"]')!.click()
  await vi.waitFor(() => expect(state()).toBe('loading'))
  await vi.waitFor(() => expect(zoneHeight()).toBeCloseTo(80, 0))
  await new Promise((resolve) => setTimeout(resolve, 300))
  expect(zoneHeight()).toBeCloseTo(80, 0)
})

test.each([
  ['false', () => false],
  ['a promise of false', () => Promise.resolve(false)],
])('returning %s closes without the tick', async (_, onRefresh) => {
  const screen = await render(PullToRefreshFixture, { props: { onRefresh } })
  const seen = new Set<string>()
  new MutationObserver(() => seen.add(root().dataset.state!)).observe(root(), {
    attributeFilter: ['data-state'],
  })
  screen.container.querySelector<HTMLElement>('[data-testid="programmatic-refresh"]')!.click()
  await new Promise((resolve) => setTimeout(resolve, 100))
  expect(state()).toBe('idle')
  expect(seen.has('done')).toBe(false)
})

test('it slides shut with its tick, and only then goes back to the arrow', async () => {
  await render(PullToRefreshFixture, { props: { onRefresh: async () => {} } })
  await settle()
  const label = () => document.querySelector('.ui-pull-to-refresh-label')!.textContent
  const seen: string[] = []
  document.querySelector<HTMLElement>('[data-testid="programmatic-refresh"]')!.click()
  await vi.waitFor(() => expect(root().dataset.state).toBe('done'))
  await vi.waitFor(() => expect(root().dataset.state).toBe('idle'), { timeout: 1500 })
  while (zoneHeight() > 0.5) {
    seen.push(label()!)
    await new Promise(requestAnimationFrame)
  }
  expect(seen.length).toBeGreaterThan(2)
  expect(new Set(seen)).toEqual(new Set(['Updated']))
  await vi.waitFor(() => expect(label()).toBe('Pull to refresh'))
})
