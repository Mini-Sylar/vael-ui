// A virtualizer with no rows (a list that isn't windowed, a closed menu) observes, listens and
// measures nothing; it reads its box once rows arrive.
import '../src/style.css'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { nextTick } from 'vue'
import VirtualizerFixture from './fixtures/VirtualizerFixture.vue'
import { inBatches } from '../src/composables/listScroll'

let observers = 0
let styleReads = 0
let focusListeners = 0
const Native = window.ResizeObserver
const nativeStyle = window.getComputedStyle
const nativeAdd = EventTarget.prototype.addEventListener
beforeEach(() => {
  observers = 0
  styleReads = 0
  focusListeners = 0
  window.ResizeObserver = class extends Native {
    constructor(callback: ResizeObserverCallback) {
      super(callback)
      observers++
    }
  }
  window.getComputedStyle = (...args) => (styleReads++, nativeStyle(...args))
  EventTarget.prototype.addEventListener = function (this: EventTarget, ...args) {
    if (['focusin', 'focusout'].includes(args[0]) || (args[0] === 'keydown' && this === document))
      focusListeners++
    return nativeAdd.apply(this, args as Parameters<EventTarget['addEventListener']>)
  }
})
afterEach(() => {
  window.ResizeObserver = Native
  window.getComputedStyle = nativeStyle
  EventTarget.prototype.addEventListener = nativeAdd
})
const frame = () => new Promise(requestAnimationFrame)

test('with no rows it creates no observer, reads no style and adds no focus listener', async () => {
  await render(VirtualizerFixture, { props: { count: 0 } })
  await nextTick()
  await frame()
  expect(observers).toBe(0)
  expect(styleReads).toBe(0)
  expect(focusListeners).toBe(0)
})

test('rows arriving read the box: the first window already fills it', async () => {
  const screen = await render(VirtualizerFixture, { props: { count: 0, dynamic: false } })
  await nextTick()
  await screen.rerender({ count: 10000 })
  await nextTick()
  // 200px box, 40px rows: rows 0–4 in view, then 8 overscan, plus one for a partial row.
  const indices = screen.getByTestId('rendered-indices').element().textContent!.split(',')
  expect(indices.map(Number)).toEqual(
    Array.from({ length: inBatches(0, 14, 10000).end }, (_, i) => i),
  )
  // The box's observer; fixed rows need no row observer.
  expect(observers).toBe(1)
  expect(focusListeners).toBe(3)
  await screen.rerender({ count: 0 })
  await nextTick()
  await screen.rerender({ count: 10000, dynamic: true })
  await nextTick()
  await frame()
  // Measured rows bring their observer; the box's comes back.
  expect(observers).toBe(3)
})
