// The motion chunks load on demand. When one can't be fetched, nothing stays hidden or in its old look.
import { cleanup, render } from 'vitest-browser-vue'
import { afterEach, expect, test, vi } from 'vitest'
import { defineComponent, h, nextTick, shallowRef, withDirectives } from 'vue'
import { vAnimate } from '../src/motion/vAnimate'

const gone = vi.hoisted(() => () => {
  throw new Error('Failed to fetch dynamically imported module')
})
vi.mock('../src/motion/engine', gone)
vi.mock('../src/motion/schedule', gone)
vi.mock('../src/motion/animateTarget', gone)

afterEach(cleanup)
// Long enough to be hidden, and for the load to have failed.
const failed = () => new Promise((done) => setTimeout(done, 200))
const opacityOf = (id: string) => getComputedStyle(document.getElementById(id)!).opacity
const box = (id: string, value: unknown, name?: string) =>
  withDirectives(h('div', { id, style: 'width:20px;height:20px' }), [
    [vAnimate, value as never, name],
  ])

test('an entrance only the engine can play', async () => {
  render(defineComponent(() => () => box('keyframes', { initial: { opacity: [0, 0.4, 1] } })))
  await failed()
  expect(opacityOf('keyframes')).toBe('1')
})

test('entrances in order', async () => {
  render(
    defineComponent(
      () => () =>
        h('div', [
          box('first', { initial: { opacity: 0 } }, 'first'),
          box('second', { initial: { opacity: 0 }, after: 'first' }, 'second'),
        ]),
    ),
  )
  await failed()
  expect([opacityOf('first'), opacityOf('second')]).toEqual(['1', '1'])
})

test('a look that changes, and changes back', async () => {
  const dim = shallowRef(false)
  render(
    defineComponent(() => () => box('look', { animate: dim.value ? { opacity: 0.5 } : { y: 4 } })),
  )
  dim.value = true
  await vi.waitFor(() => expect(opacityOf('look')).toBe('0.5'))
  dim.value = false
  await nextTick()
  await vi.waitFor(() => expect(opacityOf('look')).toBe('1'))
})
