import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import type { RenderResult } from 'vitest-browser-vue'
import SwipeToRevealFixture from './fixtures/SwipeToRevealFixture.vue'
import { resolveSwipeCommit } from '../src/composables/useSwipeReveal'
import { h, nextTick, shallowRef } from 'vue'
import Dialog from '../src/components/Dialog/Dialog.vue'
import SwipeToReveal from '../src/components/SwipeToReveal/SwipeToReveal.vue'
import { tab } from './utils/keys'

function testId(screen: RenderResult<unknown>, id: string): HTMLElement {
  const el = screen.container.querySelector<HTMLElement>(`[data-testid="${id}"]`)
  if (!el) throw new Error(`${id} not found`)
  return el
}

const pointerId = 1
function pointerdown(el: Element, clientX: number, clientY = 0) {
  el.dispatchEvent(new PointerEvent('pointerdown', { clientX, clientY, pointerId, bubbles: true }))
}
function pointermove(clientX: number, clientY = 0) {
  window.dispatchEvent(
    new PointerEvent('pointermove', { clientX, clientY, pointerId, bubbles: true }),
  )
}
function pointerup(clientX: number, clientY = 0) {
  window.dispatchEvent(
    new PointerEvent('pointerup', { clientX, clientY, pointerId, bubbles: true }),
  )
}

async function revealed(motion: boolean) {
  const { default: SwipeToReveal } =
    await import('../src/components/SwipeToReveal/SwipeToReveal.vue')
  const { h, ref } = await import('vue')
  const row = ref<{ reveal: (side?: 'leading' | 'trailing') => void } | null>(null)
  const screen = await render({
    setup: () => () =>
      h(
        SwipeToReveal,
        { ref: row, motion },
        {
          default: () => 'Content',
          'trailing-actions': () => h('button', { style: 'width: 100px' }, 'Delete'),
        },
      ),
  })
  const content = screen.container.querySelector<HTMLElement>('.ui-swipe-reveal-content')!
  const actions = screen.container.querySelector<HTMLElement>('.ui-swipe-reveal-actions')!
  const x = () => new DOMMatrix(getComputedStyle(content).transform).m41
  const progress = () => Number(actions.style.getPropertyValue('--ui-swipe-reveal-progress'))
  row.value!.reveal('trailing')
  await new Promise(requestAnimationFrame)
  await new Promise(requestAnimationFrame)
  return { screen, x, progress, width: actions.offsetWidth }
}

test('motion=false sets data-motion="off" and the row lands at once', async () => {
  const { screen, x, width } = await revealed(false)
  expect(screen.container.querySelector('.ui-swipe-reveal')!.getAttribute('data-motion')).toBe(
    'off',
  )
  expect(x()).toBeCloseTo(-width, 0)
})

test('it glides to where it settles, and its progress is where it is on screen', async () => {
  const { x, progress, width } = await revealed(true)
  // Partway: neither closed nor open yet, and the progress says the same.
  expect(x()).toBeLessThan(-1)
  expect(x()).toBeGreaterThan(-width + 1)
  expect(progress()).toBeCloseTo(-x() / width, 2)
})

// ---------------------------------------------------------------------------
// useSwipeReveal.ts — pure commit decision, driven with known velocity/
// distance inputs rather than through real pointer timing (unreliable to
// simulate — see resizable.test.ts's own composable-vs-DOM split convention).
// ---------------------------------------------------------------------------

test('resolveSwipeCommit: a fast flick commits toward its direction regardless of distance', () => {
  expect(resolveSwipeCommit({ velocity: 0.5, towardOpen: true, openFraction: 0.1 })).toBe(true)
  expect(resolveSwipeCommit({ velocity: 0.5, towardOpen: false, openFraction: 0.9 })).toBe(false)
})

test('resolveSwipeCommit: a slow drag falls back to distance — crossing the midpoint commits open', () => {
  expect(resolveSwipeCommit({ velocity: 0.01, towardOpen: true, openFraction: 0.6 })).toBe(true)
  expect(resolveSwipeCommit({ velocity: 0.01, towardOpen: true, openFraction: 0.4 })).toBe(false)
})

// ---------------------------------------------------------------------------
// SwipeToReveal.vue — rendering, drag, accessibility, programmatic control.
// ---------------------------------------------------------------------------

test('closed by default, actions clipped but present in the DOM', async () => {
  const screen = await render(SwipeToRevealFixture, {})
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('closed')
  expect(testId(screen, 'archive')).not.toBeNull()
  expect(testId(screen, 'delete')).not.toBeNull()
})

test('focusing a hidden action reveals its edge, and tabbing out closes it', async () => {
  const screen = await render(SwipeToRevealFixture, {})
  testId(screen, 'archive').focus()
  await expect.element(screen.getByTestId('open-side')).toHaveTextContent('trailing')
  testId(screen, 'archive').blur()
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('closed')
})

test('a real drag past the midpoint commits open, updates v-model, and fires change', async () => {
  const screen = await render(SwipeToRevealFixture, {})
  const content = testId(screen, 'content')
  const rect = content.getBoundingClientRect()

  pointerdown(content, rect.right - 5, rect.top + 10)
  pointermove(rect.right - 15, rect.top + 10) // cross DRAG_THRESHOLD
  pointermove(rect.right - 80, rect.top + 10) // well past the actions width's midpoint
  pointerup(rect.right - 80, rect.top + 10)

  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('open')
  await expect.element(screen.getByTestId('change-count')).toHaveTextContent('1')
})

test('a short, slow drag springs back closed', async () => {
  const screen = await render(SwipeToRevealFixture, {})
  const content = testId(screen, 'content')
  const rect = content.getBoundingClientRect()

  pointerdown(content, rect.right - 5, rect.top + 10)
  pointermove(rect.right - 15, rect.top + 10)
  // Real time must actually elapse before releasing — dispatched events fire
  // synchronously, so back-to-back calls with no delay collapse `elapsed` to
  // ~1ms, making even a few px of movement compute as an enormous velocity
  // (px / ~1ms) that crosses VELOCITY_THRESHOLD regardless of real intent.
  // Total travel here is 15px (pointerdown at right-5 to release at
  // right-20) — needs elapsed > 15/0.11 ≈ 136ms to genuinely read as
  // "slow"; 200ms clears that with real margin.
  await new Promise((resolve) => setTimeout(resolve, 200))
  pointermove(rect.right - 20, rect.top + 10) // barely past threshold, well under the actions width
  pointerup(rect.right - 20, rect.top + 10)

  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('closed')
})

test('programmatic reveal() opens without any drag', async () => {
  const screen = await render(SwipeToRevealFixture, {})
  await userEvent.click(testId(screen, 'reveal-btn'))
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('open')
})

test("tapping the content while open closes it, without firing the content's own click handler", async () => {
  const screen = await render(SwipeToRevealFixture, {})
  await userEvent.click(testId(screen, 'reveal-btn'))
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('open')

  await userEvent.click(testId(screen, 'content'))
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('closed')
  await expect.element(screen.getByTestId('content-click-count')).toHaveTextContent('0')
})

test('a swipe released off the row does not eat the next tap', async () => {
  const screen = await render(SwipeToRevealFixture, {})
  const content = testId(screen, 'content')
  const rect = content.getBoundingClientRect()
  pointerdown(content, rect.right - 5, rect.top + 10)
  pointermove(rect.right - 15, rect.top + 10)
  pointermove(rect.right - 80, rect.top + 10)
  pointerup(rect.right - 80, rect.top + 10)
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('open')

  // The release got no trailing click, so this tap must close the row.
  await userEvent.click(content)
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('closed')
})

test("a plain tap while closed passes through to the content's own click handler untouched", async () => {
  const screen = await render(SwipeToRevealFixture, {})
  await userEvent.click(testId(screen, 'content'))
  await expect.element(screen.getByTestId('content-click-count')).toHaveTextContent('1')
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('closed')
})

test("clicking an action button closes the row via the slot's own close() helper", async () => {
  const screen = await render(SwipeToRevealFixture, {})
  await userEvent.click(testId(screen, 'reveal-btn'))
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('open')
  await userEvent.click(testId(screen, 'archive'))
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('closed')
})

test('action buttons stay reachable via Tab regardless of visual open state', async () => {
  const screen = await render(SwipeToRevealFixture, {})
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('closed')
  testId(screen, 'before').focus()
  await tab()
  // Whatever the exact tab order (actions sit before content in the DOM),
  // an action button must be reachable without ever performing a drag.
  await tab()
  const reachedAnAction =
    document.activeElement === testId(screen, 'archive') ||
    document.activeElement === testId(screen, 'delete')
  expect(reachedAnAction).toBe(true)
})

test('disabled blocks the drag gesture but leaves plain clicks working', async () => {
  const screen = await render(SwipeToRevealFixture, { props: { disabled: true } })
  const content = testId(screen, 'content')
  const rect = content.getBoundingClientRect()

  pointerdown(content, rect.right - 5, rect.top + 10)
  pointermove(rect.right - 80, rect.top + 10)
  pointerup(rect.right - 80, rect.top + 10)
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('closed')

  await userEvent.click(content)
  await expect.element(screen.getByTestId('content-click-count')).toHaveTextContent('1')
})

test('side="leading" reveals from the left — a rightward drag opens it', async () => {
  const screen = await render(SwipeToRevealFixture, { props: { side: 'leading' } })
  const content = testId(screen, 'content')
  const rect = content.getBoundingClientRect()

  pointerdown(content, rect.left + 5, rect.top + 10)
  pointermove(rect.left + 15, rect.top + 10)
  pointermove(rect.left + 80, rect.top + 10)
  pointerup(rect.left + 80, rect.top + 10)

  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('open')
})

// ---------------------------------------------------------------------------
// Both edges on one instance: #leading-actions + #trailing-actions, the drag
// direction picks which panel opens.
// ---------------------------------------------------------------------------

test('dual edges: a leftward drag opens the trailing panel', async () => {
  const screen = await render(SwipeToRevealFixture, { props: { dual: true } })
  const content = testId(screen, 'content')
  const rect = content.getBoundingClientRect()

  pointerdown(content, rect.right - 5, rect.top + 10)
  pointermove(rect.right - 15, rect.top + 10)
  pointermove(rect.right - 80, rect.top + 10)
  pointerup(rect.right - 80, rect.top + 10)

  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('open')
  await expect.element(screen.getByTestId('open-side')).toHaveTextContent('trailing')
  await expect.element(screen.getByTestId('last-change-side')).toHaveTextContent('trailing')
})

test('dual edges: a rightward drag opens the leading panel', async () => {
  const screen = await render(SwipeToRevealFixture, { props: { dual: true } })
  const content = testId(screen, 'content')
  const rect = content.getBoundingClientRect()

  pointerdown(content, rect.left + 5, rect.top + 10)
  pointermove(rect.left + 15, rect.top + 10)
  pointermove(rect.left + 80, rect.top + 10)
  pointerup(rect.left + 80, rect.top + 10)

  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('open')
  await expect.element(screen.getByTestId('open-side')).toHaveTextContent('leading')
  await expect.element(screen.getByTestId('last-change-side')).toHaveTextContent('leading')
})

test('dual edges: reveal(side) opens the named panel without a drag', async () => {
  const screen = await render(SwipeToRevealFixture, { props: { dual: true } })
  await userEvent.click(testId(screen, 'reveal-leading-btn'))
  await expect.element(screen.getByTestId('open-state')).toHaveTextContent('open')
  await expect.element(screen.getByTestId('open-side')).toHaveTextContent('leading')
})

test('dual edges: both action panels are in the DOM from the start (accessibility)', async () => {
  const screen = await render(SwipeToRevealFixture, { props: { dual: true } })
  expect(testId(screen, 'pin')).not.toBeNull()
  expect(testId(screen, 'archive')).not.toBeNull()
  expect(testId(screen, 'delete')).not.toBeNull()
  expect(screen.container.querySelectorAll('.ui-swipe-reveal-actions').length).toBe(2)
})

const down = (el: Element, clientX: number) =>
  el.dispatchEvent(new PointerEvent('pointerdown', { clientX, pointerId, bubbles: true }))

const move = (clientX: number) =>
  window.dispatchEvent(new PointerEvent('pointermove', { clientX, pointerId, bubbles: true }))

const up = (clientX: number) =>
  window.dispatchEvent(new PointerEvent('pointerup', { clientX, pointerId, bubbles: true }))

const frames = async (n = 3) => {
  for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame)
}

test('right to left: dragging left reveals the leading actions, on the right', async () => {
  const side = shallowRef<string | null>(null)
  const screen = await render(() =>
    h('div', { dir: 'rtl', style: 'width: 300px' }, [
      h(
        SwipeToReveal,
        { motion: false, onChange: (_: boolean, s: string | null) => (side.value = s) },
        {
          default: () => 'Row',
          'leading-actions': () => h('button', { style: 'width: 80px' }, 'Pin'),
        },
      ),
    ]),
  )
  const content = screen.container.querySelector<HTMLElement>('.ui-swipe-reveal-content')!
  const actions = screen.container.querySelector<HTMLElement>('.ui-swipe-reveal-actions')!
  down(content, 200)
  move(190)
  move(100)
  up(100)
  await frames()
  expect(side.value).toBe('leading')
  // The content moved left, uncovering the panel on the right.
  expect(content.getBoundingClientRect().right).toBeCloseTo(actions.getBoundingClientRect().left, 0)
  expect(getComputedStyle(actions).transformOrigin.startsWith('80px')).toBe(true)
})

test('Escape in an open row inside a Dialog closes the row, not the dialog', async () => {
  const open = shallowRef(true)
  const row = shallowRef(true)
  await render(() =>
    h(
      Dialog as never,
      { open: open.value, 'onUpdate:open': (v: boolean) => (open.value = v), title: 'Rows' },
      () =>
        h(
          SwipeToReveal,
          { open: row.value, 'onUpdate:open': (v: boolean) => (row.value = v), motion: false },
          {
            default: () => 'Row',
            'trailing-actions': () => h('button', { class: 'act' }, 'Delete'),
          },
        ),
    ),
  )
  await vi.waitFor(() => expect(document.querySelector('.act')).toBeTruthy())
  document.querySelector<HTMLElement>('.act')!.focus()
  await userEvent.keyboard('{Escape}')
  await nextTick()
  expect(row.value).toBe(false)
  expect(open.value).toBe(true)
  await userEvent.keyboard('{Escape}')
  await vi.waitFor(() => expect(open.value).toBe(false))
})

test('an open row follows its actions panel when it resizes', async () => {
  const width = shallowRef(80)
  const screen = await render(() =>
    h(
      SwipeToReveal,
      { open: true, motion: false },
      {
        default: () => 'Row',
        'trailing-actions': () => h('button', { style: `width: ${width.value}px` }, 'Delete'),
      },
    ),
  )
  const content = screen.container.querySelector<HTMLElement>('.ui-swipe-reveal-content')!
  const x = () => new DOMMatrix(getComputedStyle(content).transform).m41
  await vi.waitFor(() => expect(x()).toBe(-80))
  width.value = 120
  await vi.waitFor(() => expect(x()).toBe(-120))
})

// A closed row hides its actions outright: a sub-pixel or rounded edge of the row let a hairline of
// them show through. Revealed, they're back.
test('a closed row shows nothing of its actions', async () => {
  const row = shallowRef<{ reveal: (side?: 'leading' | 'trailing') => void } | null>(null)
  const screen = await render({
    setup: () => () =>
      h(
        SwipeToReveal,
        { ref: row, motion: false },
        {
          default: () => h('div', { style: 'block-size: 40px' }, 'Row'),
          'trailing-actions': () => h('button', { style: 'inline-size: 80px' }, 'Archive'),
        },
      ),
  })
  const actions = screen.container.querySelector<HTMLElement>('[data-side="trailing"]')!
  expect(getComputedStyle(actions).opacity).toBe('0')
  row.value!.reveal('trailing')
  await vi.waitFor(() => expect(getComputedStyle(actions).opacity).toBe('1'))
})

// The row never paints a fill, so a glass or tinted host shows the same while it's swiped.
test.each(['ltr', 'rtl'])('the actions end where the row starts, %s', async (dir) => {
  const screen = await render({
    setup: () => () =>
      h('div', { dir, style: 'inline-size: 300px' }, [
        h(
          SwipeToReveal,
          {},
          {
            default: () => h('div', { style: 'block-size: 40px' }, 'Row'),
            'trailing-actions': () => h('button', { style: 'inline-size: 100px' }, 'Archive'),
          },
        ),
      ]),
  })
  const content = screen.container.querySelector<HTMLElement>('.ui-swipe-reveal-content')!
  const actions = screen.container.querySelector<HTMLElement>('[data-side="trailing"]')!
  // The panel's size is reported after a frame.
  for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame)
  const way = dir === 'rtl' ? 1 : -1
  pointerdown(content, 150)
  pointermove(150 + way * 20)
  pointermove(150 + way * 40)
  await nextTick()
  expect(getComputedStyle(content).backgroundColor).toBe('rgba(0, 0, 0, 0)')
  // What's cut off can't be hit.
  const { left, right, top } = content.getBoundingClientRect()
  const edge = dir === 'rtl' ? left : right
  const hit = (x: number) => document.elementsFromPoint(x, top + 10).includes(actions)
  expect([hit(edge + way * 3), hit(edge - way * 3)]).toEqual([false, true])
  pointerup(150 + way * 40)
})

test('Escape on an action puts focus back in the row', async () => {
  const screen = await render({
    setup: () => () =>
      h(
        SwipeToReveal,
        {},
        {
          default: () => [h('button', 'Open'), h('button', 'More')],
          'trailing-actions': () => h('button', 'Archive'),
        },
      ),
  })
  const [, more, archive] = screen.container.querySelectorAll('button')
  more!.focus()
  await tab()
  expect(document.activeElement).toBe(archive)
  await userEvent.keyboard('{Escape}')
  expect(document.activeElement).toBe(more)
})

test('a press outside an open row closes it, so one row is open at a time', async () => {
  const rows = [shallowRef<{ reveal: () => void } | null>(null), shallowRef(null)]
  const screen = await render({
    setup: () => () =>
      ['Alex Morgan', 'Sam Taylor'].map((name, i) =>
        h(
          SwipeToReveal,
          { key: name, ref: rows[i] },
          {
            default: () => h('div', { style: 'block-size: 40px' }, name),
            'trailing-actions': () => h('button', { style: 'inline-size: 80px' }, 'Delete'),
          },
        ),
      ),
  })
  const [first, second] = screen.container.querySelectorAll<HTMLElement>('.ui-swipe-reveal')
  rows[0]!.value!.reveal()
  await vi.waitFor(() => expect(first!.dataset.openSide).toBe('trailing'))
  // Pressing the next row closes the first one.
  pointerdown(second!.querySelector('.ui-swipe-reveal-content')!, 10, 60)
  pointerup(10, 60)
  await vi.waitFor(() => expect(first!.dataset.openSide).toBeUndefined())
})
