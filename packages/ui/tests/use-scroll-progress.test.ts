// useScrollProgress: the page, an element through the viewport, and content that grows.
import '../src/style.css'
import { afterEach, expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, shallowRef, withDirectives } from 'vue'
import { vAnimate } from '../src/motion/vAnimate'
import { useScrollLength, useScrollProgress } from '../src/motion/useScrollProgress'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

afterEach(() => {
  document.body.innerHTML = ''
  scrollTo(0, 0)
})

test('useScrollProgress follows the page, and a progress getter scrubs without re-rendering', async () => {
  let renders = 0
  let progress: ReturnType<typeof useScrollProgress> | undefined
  render(
    defineComponent({
      setup() {
        progress = useScrollProgress()
        return () => {
          renders++
          return h('div', [
            withDirectives(h('div', { class: 'bar' }), [
              [vAnimate, { animate: { opacity: [0, 1] }, progress: () => progress!.value }],
            ]),
            h('div', { style: 'height: 300vh' }),
          ])
        }
      },
    }),
  )
  await wait(200)
  const rendersBefore = renders
  const max = document.documentElement.scrollHeight - innerHeight
  scrollTo(0, max / 2)
  await vi.waitFor(() => expect(progress!.value).toBeCloseTo(0.5, 1))
  await vi.waitFor(() =>
    expect(Number(getComputedStyle(document.querySelector('.bar')!).opacity)).toBeCloseTo(0.5, 1),
  )
  expect(renders).toBe(rendersBefore)
})

test("useScrollProgress tracks an element's way through the viewport", async () => {
  let progress: ReturnType<typeof useScrollProgress> | undefined
  render(
    defineComponent({
      setup() {
        const el = shallowRef<HTMLElement | null>(null)
        progress = useScrollProgress(el)
        return () =>
          h('div', [
            h('div', { style: 'height: 100vh' }),
            h('div', { ref: el, style: 'height: 100px' }),
            h('div', { style: 'height: 200vh' }),
          ])
      },
    }),
  )
  await wait(100)
  // Not entered yet: 0. Its top at the viewport's bottom is the start.
  expect(progress!.value).toBe(0)
  // Scrolled past it entirely: 1.
  scrollTo(0, innerHeight + 200)
  await vi.waitFor(() => expect(progress!.value).toBe(1))
})

test('useScrollProgress stays at the top when the page grows after it mounts', async () => {
  let progress: ReturnType<typeof useScrollProgress> | undefined
  const tall = shallowRef(false)
  render(
    defineComponent({
      setup() {
        progress = useScrollProgress()
        // Short at mount, as a page is before its rows load.
        return () => h('div', { style: `height: ${tall.value ? '300vh' : '10px'}` })
      },
    }),
  )
  await wait(100)
  tall.value = true
  await vi.waitFor(() => expect(progress!.value).toBe(0))
  scrollTo(0, (document.documentElement.scrollHeight - innerHeight) / 2)
  await vi.waitFor(() => expect(progress!.value).toBeCloseTo(0.5, 1))
})

test('useScrollProgress in a container follows its content growing', async () => {
  let progress: ReturnType<typeof useScrollProgress> | undefined
  const tall = shallowRef(false)
  render(
    defineComponent({
      setup() {
        const box = shallowRef<HTMLElement | null>(null)
        progress = useScrollProgress(undefined, { container: box })
        return () =>
          h('div', { ref: box, style: 'height: 200px; overflow: auto' }, [
            h('div', { style: `height: ${tall.value ? 1000 : 10}px` }),
          ])
      },
    }),
  )
  await wait(100)
  tall.value = true
  await vi.waitFor(() => expect(progress!.value).toBe(0))
})

// Read in setup it took the page for its element, not there yet: the first render said 1 where the
// server had said 0, and hydration threw the server's away.
test('the first render is at 0, as the server drew it', async () => {
  const drawn: number[] = []
  let length: ReturnType<typeof useScrollLength> | undefined
  const lengths: number[] = []
  render(
    defineComponent({
      setup() {
        const el = shallowRef<HTMLElement | null>(null)
        const progress = useScrollProgress(el, { offset: ['start 0px', 'end 0px'] })
        length = useScrollLength()
        return () => {
          drawn.push(progress.value)
          lengths.push(length!.value)
          return h('div', { ref: el, style: 'height: 200vh; margin-top: 50vh' })
        }
      },
    }),
  )
  await vi.waitFor(() => expect(length!.value).toBeGreaterThan(100))
  expect(drawn.every((at) => at === 0)).toBe(true)
  expect(lengths[0]).toBe(0)
})
