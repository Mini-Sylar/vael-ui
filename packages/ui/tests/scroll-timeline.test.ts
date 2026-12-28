// Keyframes on a scroll's progress ride the browser's scroll timeline, so they never show a frame
// behind the scroll; a value made from it, or on a spring, is moved from script.
import { afterEach, expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, nextTick, shallowRef, withDirectives } from 'vue'
import { settled } from '../src/motion/settled'
import { vAnimate } from '../src/motion/vAnimate'
import { useScrollProgress } from '../src/motion/useScrollProgress'

const native = typeof ScrollTimeline !== 'undefined'
const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))
const rides = (el: Element) => el.getAnimations().map((run) => run.timeline !== document.timeline)
const x = (el: Element) => Number.parseFloat(getComputedStyle(el).translate)

afterEach(() => {
  document.body.innerHTML = ''
  scrollTo(0, 0)
})

function mount(read: (p: number) => number, extra: Record<string, unknown> = {}) {
  const tall = shallowRef(3000)
  const keys = shallowRef([0, 300, 1000])
  render(
    defineComponent({
      setup() {
        const box = shallowRef<HTMLElement | null>(null)
        const progress = useScrollProgress(box, { offset: ['start end', 'end start'] })
        return () =>
          h('div', { style: 'direction: ltr' }, [
            withDirectives(h('div', { class: 'rider', style: 'width: 10px; height: 10px' }), [
              [
                vAnimate,
                { animate: { x: keys.value }, progress: () => read(progress.value), ...extra },
              ],
            ]),
            h('div', { style: { height: `${tall.value}px` } }),
            h('div', { ref: box, style: 'height: 400px' }),
            h('div', { style: 'height: 200vh' }),
          ])
      },
    }),
  )
  const el = document.querySelector('.rider')!
  /** Where the box is on its way through the screen, from 0 to 1. */
  const at = (share: number) => 10 + tall.value - innerHeight + share * (innerHeight + 400)
  return { el, at, tall, keys }
}

test.runIf(native)('it is in place in the same frame as the scroll', async () => {
  const { el, at } = mount((p) => p)
  await vi.waitFor(() => expect(el.getAnimations()).toHaveLength(1))
  scrollTo(0, at(0.2))
  await vi.waitFor(() => expect(rides(el)).toEqual([true]))
  scrollTo(0, at(0.75))
  await frame()
  // Read before script has measured anything.
  expect(x(el)).toBeCloseTo(650, 0)
  scrollTo(0, 0)
  await frame()
  await frame()
  expect(x(el)).toBeCloseTo(0, 0)
})

test('new keyframes and a page that grows keep it in place', async () => {
  const { el, at, tall, keys } = mount((p) => p)
  await vi.waitFor(() => expect(el.getAnimations()).toHaveLength(1))
  scrollTo(0, at(0.5))
  await vi.waitFor(() => expect(x(el)).toBeCloseTo(300, 0))
  keys.value = [0, 500, 1000]
  await vi.waitFor(() => expect(x(el)).toBeCloseTo(500, 0))
  tall.value = 3600
  await nextTick()
  scrollTo(0, at(0.25))
  await vi.waitFor(() => expect(x(el)).toBeCloseTo(250, 0))
  expect(el.getAnimations()).toHaveLength(1)
})

test('a value made from the progress is followed as given', async () => {
  const { el, at } = mount((p) => 1 - p)
  await vi.waitFor(() => expect(el.getAnimations()).toHaveLength(1))
  scrollTo(0, at(0.75))
  await vi.waitFor(() => expect(x(el)).toBeCloseTo(150, 0))
  expect(rides(el)).toEqual([false])
})

test('on a spring it still trails the scroll', async () => {
  const { el, at } = mount((p) => p, { spring: { damping: 1, response: 0.4 } })
  await vi.waitFor(() => expect(el.getAnimations()).toHaveLength(1))
  await vi.waitFor(() => expect(x(el)).toBeCloseTo(0, 0))
  scrollTo(0, at(0.75))
  await frame()
  await frame()
  expect(x(el)).toBeLessThan(600)
  expect(rides(el)).toEqual([false])
  await vi.waitFor(() => expect(x(el)).toBeCloseTo(650, 0), { timeout: 3000 })
})

test.each([(p: number) => p, (p: number) => 1 - p])(
  'settled() does not wait for it',
  async (read) => {
    const { el, at } = mount(read)
    await vi.waitFor(() => expect(el.getAnimations()).toHaveLength(1))
    scrollTo(0, at(0.4))
    await frame()
    await frame()
    await settled(el)
    await settled()
  },
)
