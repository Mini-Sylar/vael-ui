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

test.each([
  ['timed apart', 1900, 2],
  ['on the same timing', 2000, 1],
])('x and y %s keep a translate of the element’s own underneath', async (_, duration, runs) => {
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
                      y: { value: 60, duration },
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
  // Not Safari's run that keeps a held move painted.
  const playing = () => el.getAnimations().filter((run) => run.id !== 'ui-kept')
  await vi.waitFor(() => expect(playing().length).toBe(runs))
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

const STILL = { initial: { panel: { opacity: 1 } }, exit: { panel: { opacity: 1 } } }
const REAL = { global: { stubs: { transition: false } } }
// Thrown: straight across, up and then down. Timed on their own, and on the dialog's own timing.
const ACROSS = { value: -80, duration: 1000, easing: 'linear' } as const
const OVER = { value: [0, -36, 98], times: [0, 0.36, 1], duration: 1000 }
test.each([
  ['timed apart', { x: ACROSS, y: OVER }],
  ['keyframes first', { y: OVER, x: ACROSS }],
  ['on the shared timing', { x: -80, y: [0, -36, 98] }],
])('an exit with x straight and y through keyframes goes both ways: %s', async (_, exit) => {
  const { default: Dialog } = await import('../src/components/Dialog/Dialog.vue')
  const open = shallowRef(true)
  render(
    {
      setup: () => () =>
        h(
          Dialog as never,
          { open: open.value, motion: { ...STILL, targets: { leap: { exit } } } },
          {
            default: ({ target }: { target: (name: string) => never }) =>
              h('span', {
                ref: target('leap'),
                class: 'leap',
                style: 'position: fixed; left: 200px; top: 200px; width: 20px; height: 20px',
              }),
          },
        ),
    },
    REAL,
  )
  const el = await vi.waitUntil(() => document.querySelector('.leap'))
  await vi.waitFor(() => expect(el.getAnimations()).toEqual([]))
  const home = center(el)
  open.value = false
  await vi.waitFor(() => expect(el.getAnimations().length).toBeGreaterThan(1))
  atStart(el)
  expect(center(el).x - home.x).toBeCloseTo(0, 0)
  expect(center(el).y - home.y).toBeCloseTo(0, 0)
  atEnd(el)
  expect(center(el).x - home.x).toBeCloseTo(-80, 0)
  expect(center(el).y - home.y).toBeCloseTo(98, 0)
  el.getAnimations().forEach((run) => run.finish())
})

test('an entrance with x straight and y through keyframes starts from the side and lands home', async () => {
  const { default: Dialog } = await import('../src/components/Dialog/Dialog.vue')
  const open = shallowRef(false)
  render(
    {
      setup: () => () =>
        h(
          Dialog as never,
          {
            open: open.value,
            motion: {
              ...STILL,
              targets: { leap: { initial: { x: ACROSS, y: { ...OVER, value: [98, -36, 0] } } } },
            },
          },
          {
            default: ({ target }: { target: (name: string) => never }) =>
              h('span', {
                ref: target('leap'),
                class: 'leap-in',
                style: 'position: fixed; left: 200px; top: 200px; width: 20px; height: 20px',
              }),
          },
        ),
    },
    REAL,
  )
  open.value = true
  const el = await vi.waitUntil(() => document.querySelector('.leap-in'))
  await vi.waitFor(() => expect(el.getAnimations().length).toBeGreaterThan(1))
  atStart(el)
  const start = center(el)
  atEnd(el)
  const end = center(el)
  expect(start.x - end.x).toBeCloseTo(-80, 0)
  expect(start.y - end.y).toBeCloseTo(98, 0)
})

test('an entrance keeps each axis to its own timing: a delayed y waits while x plays', async () => {
  const { default: Dialog } = await import('../src/components/Dialog/Dialog.vue')
  const open = shallowRef(false)
  const initial = {
    x: { value: -80, duration: 1000, easing: 'linear' },
    y: { value: 40, duration: 1000, easing: 'linear', delay: 1 },
  }
  render(
    {
      setup: () => () =>
        h(
          Dialog as never,
          { open: open.value, motion: { ...STILL, targets: { late: { initial } } } },
          {
            default: ({ target }: { target: (name: string) => never }) =>
              h('span', {
                ref: target('late'),
                class: 'late',
                style: 'position: fixed; left: 200px; top: 200px; width: 20px; height: 20px',
              }),
          },
        ),
    },
    REAL,
  )
  open.value = true
  const el = await vi.waitUntil(() => document.querySelector('.late'))
  await vi.waitFor(() => expect(el.getAnimations().length).toBeGreaterThan(1))
  const at = (ms: number) => {
    el.getAnimations().forEach((run) => {
      run.pause()
      run.currentTime = ms
    })
    return center(el)
  }
  const [half, later, home] = [at(500), at(1500), at(1999.9)]
  // Halfway through x, y still stands where it started; halfway through y, x is home.
  expect(half.x - home.x).toBeCloseTo(-40, 0)
  expect(half.y - home.y).toBeCloseTo(40, 0)
  expect(later.x - home.x).toBeCloseTo(0, 0)
  expect(later.y - home.y).toBeCloseTo(20, 0)
})

test('x and y that finish first stay where they landed while a longer scale runs', async () => {
  const quick = (value: number) => ({ value, duration: 60, easing: 'linear' })
  const exit = { x: quick(-80), y: quick(98), scale: { value: '0.5', duration: 1500 } }
  // Its own element, and one that leaves with a dialog: the two ways out.
  const shown = shallowRef(true)
  render({
    setup: () => () =>
      h('div', [
        shown.value
          ? withDirectives(h('div', { class: 'lands', ...box }), [[vAnimate, { exit }]])
          : null,
      ]),
  })
  const { default: Dialog } = await import('../src/components/Dialog/Dialog.vue')
  const open = shallowRef(true)
  render(
    {
      setup: () => () =>
        h(
          Dialog as never,
          { open: open.value, motion: { ...STILL, targets: { land: { exit } } } },
          {
            default: ({ target }: { target: (name: string) => never }) =>
              h('span', {
                ref: target('land'),
                class: 'lands-with',
                style: 'position: fixed; left: 200px; top: 200px; width: 20px; height: 20px',
              }),
          },
        ),
    },
    REAL,
  )
  const els = [
    document.querySelector('.lands')!,
    await vi.waitUntil(() => document.querySelector('.lands-with')),
  ]
  const homes = els.map(center)
  shown.value = open.value = false
  await vi.waitFor(() => els.forEach((el) => expect(el.getAnimations().length).toBeGreaterThan(1)))
  await new Promise((done) => setTimeout(done, 400))
  els.forEach((el, i) => {
    expect(el.isConnected).toBe(true)
    expect(center(el).x - homes[i]!.x).toBeCloseTo(-80, 0)
    expect(center(el).y - homes[i]!.y).toBeCloseTo(98, 0)
  })
})

test('a state holding x keeps it while its y loops', async () => {
  render({
    setup: () => () =>
      withDirectives(h('div', { class: 'loop-y', ...box }), [
        [
          vAnimate,
          {
            states: {
              hover: { x: 30, y: { value: [0, -20, 0], duration: 4000, repeat: Infinity } },
            },
          },
        ],
      ]),
  })
  const el = document.querySelector('.loop-y')!
  const home = center(el)
  await vi.waitFor(() => {
    el.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
    expect(el.getAnimations().length).toBeGreaterThan(1)
  })
  el.getAnimations().forEach((run) => {
    run.pause()
    run.currentTime = 2000
  })
  const now = center(el)
  expect(now.x - home.x).toBeCloseTo(30, 0)
  expect(now.y - home.y).toBeCloseTo(-20, 0)
})
