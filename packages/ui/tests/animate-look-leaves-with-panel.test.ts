// What `v-animate` holds on an element stays on it while the panel around it plays its exit.
import '../src/style.css'
import { h, nextTick, shallowRef, withDirectives } from 'vue'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import Dialog from '../src/components/Dialog/Dialog.vue'
import { vAnimate } from '../src/motion'

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))

test('a live value and a held look keep their place as a dialog closes', async () => {
  const open = shallowRef(true)
  const spin = shallowRef(90)
  const exit = { panel: { opacity: { value: 0, duration: 1000 } } }
  render(
    {
      setup: () => () =>
        h(
          Dialog as never,
          { open: open.value, motion: { exit } },
          {
            default: () => [
              withDirectives(h('i', { id: 'live', style: 'display: block' }), [
                [vAnimate, { animate: { rotate: () => spin.value, x: () => 30 } }],
              ]),
              withDirectives(h('i', { id: 'held', style: 'display: block' }), [
                [vAnimate, { animate: { rotate: spin.value, x: 30 } }],
              ]),
            ],
          },
        ),
    },
    { global: { stubs: { transition: false } } },
  )
  const els = await vi.waitUntil(() => {
    const found = ['#live', '#held'].map((id) => document.querySelector(id))
    return found.every(Boolean) && (found as Element[])
  })
  const looks = () =>
    els.map((el) => [getComputedStyle(el).rotate, getComputedStyle(el).translate].join(' '))
  await vi.waitFor(() => expect(looks()).toEqual(['90deg 30px', '90deg 30px']))
  // Moved while it was open: it leaves from there, not from the look it came in with.
  spin.value = 120
  await vi.waitFor(() => expect(looks()).toEqual(['120deg 30px', '120deg 30px']), 3000)
  await wait(600)
  open.value = false
  await nextTick()
  await wait(400)
  expect(els.every((el) => el.isConnected)).toBe(true)
  expect(looks()).toEqual(['120deg 30px', '120deg 30px'])
  // Nothing follows it any more.
  spin.value = 180
  await nextTick()
  expect(looks()[0]).toBe('120deg 30px')
})

// A dot going round a path for ever: where it is along it is no part of its resting look.
const ROUND = {
  animate: {
    offsetDistance: {
      value: ['0%', '100%'],
      duration: 4000,
      easing: 'linear' as const,
      repeat: Infinity,
    },
  },
}
const DOT = 'position: absolute; width: 10px; height: 10px; offset-path: inset(0 round 9px)'
const along = (el: Element) => parseFloat(getComputedStyle(el).offsetDistance)

test('a loop leaves from where it had got to, and stays there as it fades', async () => {
  const there = shallowRef(true)
  const screen = render(
    () =>
      h('div', { style: 'position: relative; width: 200px; height: 100px' }, [
        there.value
          ? withDirectives(h('i', { 'data-dot': '', style: DOT }), [
              [vAnimate, { ...ROUND, exit: { opacity: { value: 0, duration: 400 } } }],
            ])
          : null,
      ]),
    { global: { stubs: { transition: false } } },
  )
  const dot = (await screen).container.querySelector('[data-dot]')!
  await vi.waitFor(() => expect(along(dot)).toBeGreaterThan(5))
  const was = along(dot)
  there.value = false
  await vi.waitFor(() => expect(dot.hasAttribute('data-leaving')).toBe(true))
  await wait(120)
  expect(dot.isConnected).toBe(true)
  expect(Number(getComputedStyle(dot).opacity)).toBeLessThan(1)
  expect(along(dot)).toBeGreaterThanOrEqual(was)
  expect(along(dot)).toBeLessThan(was + 20)
  await vi.waitFor(() => expect(dot.isConnected).toBe(false))
})

test('a loop inside a dialog doesn’t jump back as the dialog closes', async () => {
  const open = shallowRef(true)
  const exit = { panel: { opacity: { value: 0, duration: 600 } } }
  render(
    () =>
      h(
        Dialog as never,
        { open: open.value, motion: { exit } },
        {
          default: () =>
            withDirectives(h('i', { id: 'round', style: DOT }), [[vAnimate, { ...ROUND }]]),
        },
      ),
    { global: { stubs: { transition: false } } },
  )
  const dot = await vi.waitUntil(() => document.querySelector('#round'))
  await vi.waitFor(() => expect(along(dot)).toBeGreaterThan(5))
  const was = along(dot)
  open.value = false
  await nextTick()
  await wait(200)
  expect(dot.isConnected).toBe(true)
  expect(along(dot)).toBeGreaterThanOrEqual(was)
})
