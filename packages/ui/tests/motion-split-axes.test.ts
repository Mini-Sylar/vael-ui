import '../src/style.css'
import { h, shallowRef, withDirectives } from 'vue'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { vAnimate } from '../src/motion'

// x and y each on their own timing, beside a scale: neither axis is scaled by it.
const center = (el: Element) => {
  const r = el.getBoundingClientRect()
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
}
const atEnd = (el: Element) =>
  el.getAnimations().forEach((run) => {
    run.pause()
    const { delay = 0, duration } = run.effect!.getComputedTiming()
    run.currentTime = Number(delay) + Number(duration) - 0.01
  })
const atStart = (el: Element) =>
  el.getAnimations().forEach((run) => {
    run.pause()
    run.currentTime = 0
  })

const box = { style: 'position: absolute; left: 100px; top: 100px; width: 40px; height: 40px' }

test('an exit with x and y timed on their own lands both where they say, scale or not', async () => {
  const shown = shallowRef(true)
  render({
    setup: () => () =>
      h('div', [
        shown.value
          ? withDirectives(h('div', { class: 'split', ...box }), [
              [
                vAnimate,
                {
                  exit: {
                    x: { value: 40, duration: 2000 },
                    y: { value: -30, duration: 2000 },
                    scale: '0.5',
                  },
                },
              ],
            ])
          : null,
      ]),
  })
  const el = document.querySelector('.split')!
  const home = center(el)
  shown.value = false
  await vi.waitFor(() => expect(el.getAnimations().length).toBeGreaterThan(1))
  atEnd(el)
  const end = center(el)
  expect(end.x - home.x).toBeCloseTo(40, 0)
  expect(end.y - home.y).toBeCloseTo(-30, 0)
})

test('an entrance with x and y timed apart starts from both, scale or not', async () => {
  render({
    setup: () => () =>
      h('div', [
        withDirectives(h('div', { class: 'split-in', ...box }), [
          [
            vAnimate,
            {
              initial: {
                x: { value: -24, duration: 2000 },
                y: { value: 36, duration: 2000, delay: 0 },
                scale: '0.6',
              },
            },
          ],
        ]),
      ]),
  })
  const el = document.querySelector('.split-in')!
  await vi.waitFor(() => expect(el.getAnimations().length).toBeGreaterThan(1))
  atStart(el)
  const start = center(el)
  el.getAnimations().forEach((run) => run.cancel())
  const home = center(el)
  expect(start.x - home.x).toBeCloseTo(-24, 0)
  expect(start.y - home.y).toBeCloseTo(36, 0)
})

test('x and y timed apart keep a translate of the element’s own underneath', async () => {
  const shown = shallowRef(true)
  render({
    setup: () => () =>
      h('div', [
        shown.value
          ? withDirectives(
              h('div', { class: 'split-own', ...box, style: `${box.style}; translate: 10px 20px` }),
              [
                [
                  vAnimate,
                  {
                    exit: {
                      x: { value: 50, duration: 2000 },
                      y: { value: 60, duration: 2000 },
                    },
                  },
                ],
              ],
            )
          : null,
      ]),
  })
  const el = document.querySelector('.split-own')!
  const home = center(el)
  shown.value = false
  await vi.waitFor(() => expect(el.getAnimations().length).toBeGreaterThan(1))
  atEnd(el)
  const end = center(el)
  // From its own place (10, 20) to where the exit says (50, 60).
  expect(end.x - home.x).toBeCloseTo(40, 0)
  expect(end.y - home.y).toBeCloseTo(40, 0)
})

test('each axis moves on its own timing only: a delayed y holds still while x plays', async () => {
  const shown = shallowRef(true)
  render({
    setup: () => () =>
      h('div', [
        shown.value
          ? withDirectives(
              h('div', { class: 'split-hold', style: `${box.style}; translate: 10px 20px` }),
              [
                [
                  vAnimate,
                  {
                    exit: {
                      x: { value: 50, duration: 1000, easing: 'linear' },
                      y: { value: 60, duration: 1000, easing: 'linear', delay: 1 },
                    },
                  },
                ],
              ],
            )
          : null,
      ]),
  })
  const el = document.querySelector('.split-hold')!
  const home = center(el)
  shown.value = false
  await vi.waitFor(() => expect(el.getAnimations().length).toBeGreaterThan(1))
  const at = (ms: number) => {
    el.getAnimations().forEach((run) => {
      run.pause()
      run.currentTime = ms
    })
    const now = center(el)
    return { x: now.x - home.x, y: now.y - home.y }
  }
  // Halfway through x, y hasn't started: it's still where the element was.
  expect(at(500).x).toBeCloseTo(20, 0)
  expect(at(500).y).toBeCloseTo(0, 0)
  // Halfway through y, x has arrived.
  expect(at(1500).x).toBeCloseTo(40, 0)
  expect(at(1500).y).toBeCloseTo(20, 0)
})

test("a component's items do the same: a delayed y holds while x plays, beside a scale", async () => {
  const { default: SpeedDial } = await import('../src/components/SpeedDial/SpeedDial.vue')
  const screen = await render(SpeedDial, {
    props: {
      items: [{ label: 'Home' }],
      open: true,
      style: 'margin: 200px',
      ui: { action: { style: { translate: '10px 20px' } } },
      motion: {
        exit: {
          action: {
            x: { value: 50, duration: 1000, easing: 'linear' },
            y: { value: 60, duration: 1000, easing: 'linear', delay: 1 },
            scale: { value: '0.5', duration: 1000, easing: 'linear', delay: 1 },
            opacity: 1,
          },
        },
      },
    },
    global: { stubs: { 'transition-group': false } },
  })
  const el = await vi.waitUntil(() => screen.container.querySelector('[role="menuitem"]'))
  await new Promise((r) => setTimeout(r, 400))
  el.getAnimations().forEach((run) => run.finish())
  const home = center(el)
  await screen.rerender({ open: false })
  await vi.waitFor(() => expect(el.getAnimations().length).toBeGreaterThan(2))
  const at = (ms: number) => {
    el.getAnimations().forEach((run) => {
      run.pause()
      run.currentTime = ms
    })
    const now = center(el)
    return { x: now.x - home.x, y: now.y - home.y }
  }
  expect(at(500).x).toBeCloseTo(20, 0)
  expect(at(500).y).toBeCloseTo(0, 0)
  expect(at(1999).x).toBeCloseTo(40, 0)
  expect(at(1999).y).toBeCloseTo(40, 0)
})
