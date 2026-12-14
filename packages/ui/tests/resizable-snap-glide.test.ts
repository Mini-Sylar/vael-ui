// useResizable: a snap on release (and Escape, and a key) eases the panel while the model lands at once.
import '../src/style.css'
import { afterEach, expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, shallowRef } from 'vue'
import ConfigProvider from '../src/components/ConfigProvider/ConfigProvider.vue'
import Resizable from '../src/components/Resizable/Resizable.vue'
import { useResizable } from '../src/composables/useResizable'

const reduced = vi.hoisted(() => ({ on: false }))
vi.mock('../src/composables/dom', async (original) => ({
  ...(await original<typeof import('../src/composables/dom')>()),
  prefersReducedMotion: () => reduced.on,
}))
afterEach(() => (reduced.on = false))

const pointerId = 1
const down = (el: Element, x: number) =>
  el.dispatchEvent(new PointerEvent('pointerdown', { clientX: x, pointerId, bubbles: true }))
const move = (x: number) =>
  window.dispatchEvent(new PointerEvent('pointermove', { clientX: x, pointerId, bubbles: true }))
const up = (x: number) =>
  window.dispatchEvent(new PointerEvent('pointerup', { clientX: x, pointerId, bubbles: true }))
const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))

const size = shallowRef(100)
const offset = shallowRef(40)
let commits: Array<[number, number]> = []
// A timeline bar as an app writes it: no transition of its own.
const Bar = defineComponent(() => {
  const bar = useResizable(size, {
    offset,
    bounds: [0, 1000],
    step: 20,
    min: 20,
    onCommit: () => commits.push([offset.value, size.value]),
  })
  return () =>
    h('div', { style: 'position: relative; width: 1000px; height: 40px' }, [
      h(
        'div',
        {
          'data-testid': 'bar',
          style: {
            position: 'absolute',
            insetInlineStart: `${offset.value}px`,
            inlineSize: `${size.value}px`,
            blockSize: '20px',
          },
          tabindex: 0,
          onPointerdown: bar.onMovePointerdown,
          onKeydown: bar.onMoveKeydown,
        },
        [
          h('span', {
            'data-testid': 'end',
            style: 'position: absolute; inset-inline-end: 0; width: 6px; height: 100%',
            tabindex: 0,
            onPointerdown: (event: PointerEvent) => {
              event.stopPropagation()
              bar.onHandlePointerdown(event, 'end')
            },
            onKeydown: (event: KeyboardEvent) => {
              event.stopPropagation()
              bar.onHandleKeydown(event, 'end')
            },
          }),
        ],
      ),
    ])
})

async function mount(motion?: false) {
  size.value = 100
  offset.value = 40
  commits = []
  const screen = await render(() =>
    motion === false ? h(ConfigProvider, { motion: false }, () => h(Bar)) : h(Bar),
  )
  const q = (id: string) => screen.container.querySelector<HTMLElement>(`[data-testid="${id}"]`)!
  return { bar: q('bar'), end: q('end') }
}

test('a release snaps the model at once and eases the panel onto it; the drag itself never eases', async () => {
  const { bar, end } = await mount()
  down(end, 0)
  move(27)
  await frame()
  expect(size.value).toBe(127)
  expect(bar.getAnimations()).toHaveLength(0)
  up(27)
  // The model and the commit hold the snapped value straight away.
  expect(size.value).toBe(120)
  expect(commits).toEqual([[40, 120]])
  await vi.waitFor(() => expect(bar.getAnimations()).toHaveLength(1))
  // It starts where it was let go and lands on the step.
  expect(bar.getBoundingClientRect().width).toBeGreaterThan(121)
  await Promise.all(bar.getAnimations().map((animation) => animation.finished))
  expect(bar.getBoundingClientRect().width).toBe(120)
})

test('a move eases its start by translate; a new press catches it mid-glide', async () => {
  const { bar } = await mount()
  const left = bar.parentElement!.getBoundingClientRect().left
  down(bar, 100)
  move(109)
  await frame()
  up(109)
  expect(offset.value).toBe(40)
  await vi.waitFor(() => expect(bar.getAnimations()).toHaveLength(1))
  expect(bar.getBoundingClientRect().left - left).toBeGreaterThan(41)
  down(bar, 100)
  expect(bar.getAnimations()).toHaveLength(0)
  up(100)
})

test('Escape eases back to where the drag started', async () => {
  const { bar, end } = await mount()
  down(end, 0)
  move(60)
  await frame()
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  expect(size.value).toBe(100)
  await vi.waitFor(() => expect(bar.getAnimations()).toHaveLength(1))
  expect(bar.getBoundingClientRect().width).toBeGreaterThan(101)
  up(60)
})

test('an arrow key eases a step', async () => {
  const { bar, end } = await mount()
  end.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
  expect(size.value).toBe(120)
  await vi.waitFor(() => expect(bar.getAnimations()).toHaveLength(1))
})

test('motion: false on a ConfigProvider, or reduced motion: it lands at once', async () => {
  const off = await mount(false)
  down(off.end, 0)
  move(27)
  await frame()
  up(27)
  await frame()
  await frame()
  expect(off.bar.getAnimations()).toHaveLength(0)
  expect(off.bar.getBoundingClientRect().width).toBe(120)

  reduced.on = true
  const still = await mount()
  down(still.end, 0)
  move(27)
  await frame()
  up(27)
  await frame()
  await frame()
  expect(still.bar.getAnimations()).toHaveLength(0)
  expect(still.bar.getBoundingClientRect().width).toBe(120)
})

test('Resizable eases by its own transition, and its motion: false stays still', async () => {
  const model = shallowRef(150)
  const screen = await render(() =>
    h('div', { style: 'display: flex; width: 600px' }, [
      h(Resizable as never, {
        'data-testid': 'css',
        size: model.value,
        'onUpdate:size': (v: number) => (model.value = v),
        step: 20,
      }),
      h(Resizable as never, { 'data-testid': 'off', size: 150, step: 20, motion: false }),
    ]),
  )
  for (const id of ['css', 'off']) {
    const root = screen.container.querySelector<HTMLElement>(`[data-testid="${id}"]`)!
    down(root.querySelector('.ui-resizable-handle')!, 0)
    move(27)
    await frame()
    up(27)
    await frame()
    await frame()
    // No glide of its own on top of the CSS transition, and none with motion off.
    expect(root.getAnimations().filter((a) => !(a instanceof CSSTransition))).toHaveLength(0)
  }
  expect(model.value).toBe(180)
})

test('a bar made by pressing an empty row (the row is the pressed element) still eases its release', async () => {
  const width = shallowRef(0)
  const start = shallowRef(0)
  const Row = defineComponent(() => {
    const bar = useResizable(width, { offset: start, bounds: [0, 1000], step: 20, min: 20 })
    return () =>
      h(
        'div',
        {
          'data-testid': 'row',
          style: 'position: relative; width: 1000px; height: 40px',
          onPointerdown: (event: PointerEvent) => {
            start.value = 200
            width.value = 20
            bar.onHandlePointerdown(event, 'end')
          },
        },
        width.value
          ? [
              h('div', {
                'data-testid': 'new',
                style: {
                  position: 'absolute',
                  insetInlineStart: `${start.value}px`,
                  inlineSize: `${width.value}px`,
                  blockSize: '20px',
                },
              }),
            ]
          : [],
      )
  })
  const screen = await render(Row)
  const row = screen.container.querySelector<HTMLElement>('[data-testid="row"]')!
  down(row, 0)
  move(67)
  await frame()
  const made = screen.container.querySelector<HTMLElement>('[data-testid="new"]')!
  expect(made.getBoundingClientRect().width).toBe(87)
  up(67)
  expect(width.value).toBe(80)
  await vi.waitFor(() => expect(made.getAnimations()).toHaveLength(1))
  expect(made.getBoundingClientRect().width).toBeGreaterThan(81)
})
