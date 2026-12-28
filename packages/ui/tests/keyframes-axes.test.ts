// x and y share one CSS property: with timings of their own, neither hides the other.
import '../src/style.css'
import { afterEach, expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, shallowRef, withDirectives } from 'vue'
import { vAnimate } from '../src/motion/vAnimate'

afterEach(() => void (document.body.innerHTML = ''))

const both = (values: Record<string, unknown>, progress?: () => number) => {
  render(
    defineComponent(
      () => () =>
        withDirectives(h('div', { class: 'both' }), [[vAnimate, { animate: values, progress }]]),
    ),
  )
  return document.querySelector('.both')!
}
const place = (el: Element) => getComputedStyle(el).translate.split(' ').map(Number.parseFloat)

test('x and y with times of their own both move', async () => {
  const times = [0, 0.5, 1]
  const same = both(
    { x: { value: [0, 80, 100], times }, y: { value: [0, 20, 50], times } },
    () => 0.5,
  )
  await vi.waitFor(() => expect(place(same)).toEqual([80, 20]))
  document.body.innerHTML = ''
  const apart = both(
    { x: { value: [0, 80, 100], times }, y: { value: [0, 20, 50], times: [0, 0.25, 1] } },
    () => 0.5,
  )
  await vi.waitFor(() => expect(place(apart)).toEqual([80, 30]))
})

test.each([
  ['the same timing', 60],
  ['timings apart', 120],
])('played once with %s, both end in place', async (_, duration) => {
  const values = shallowRef<Record<string, unknown>>({ opacity: 1 })
  render(
    defineComponent(
      () => () =>
        withDirectives(h('div', { class: 'both' }), [[vAnimate, { animate: values.value }]]),
    ),
  )
  const el = document.querySelector('.both')!
  await vi.waitFor(() => expect(el.getAnimations().length).toBeGreaterThan(0))
  values.value = {
    x: { value: [0, 80, 100], duration: 60 },
    y: { value: [0, 20, 50], duration },
  }
  await vi.waitFor(() => expect(place(el)).toEqual([100, 50]))
  await new Promise((resolve) => setTimeout(resolve, 250))
  expect(place(el)).toEqual([100, 50])
})
