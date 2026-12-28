// A drag leaves no text selected: the few px before it starts select some, and Safari goes on to
// select the page around it.
import { effectScope, shallowRef } from 'vue'
import { afterEach, expect, test } from 'vitest'
import { useDrag } from '../src/composables/useDrag'
import { usePanZoom } from '../src/composables/usePanZoom'
import { useWheel } from '../src/composables/useWheel'

let scope: ReturnType<typeof effectScope> | undefined
afterEach(() => {
  scope?.stop()
  document.body.replaceChildren()
})

const gestures = {
  useDrag: (el: HTMLElement) => useDrag({ el: shallowRef(el) }),
  usePanZoom: (el: HTMLElement) => {
    const pan = usePanZoom({ el: shallowRef(el), maxScale: 4 })
    pan.zoomTo(2, { animate: false })
  },
  useWheel: (el: HTMLElement) => useWheel(shallowRef(1), { el: shallowRef(el), count: 5 }),
}

const pointer = (target: EventTarget, type: string, x: number, y: number) =>
  target.dispatchEvent(
    new PointerEvent(type, {
      pointerId: 1,
      clientX: x,
      clientY: y,
      bubbles: true,
      cancelable: true,
    }),
  )
const canSelect = () =>
  document.body.dispatchEvent(new Event('selectstart', { bubbles: true, cancelable: true }))

test.each(Object.entries(gestures))('%s', async (_, begin) => {
  const el = document.createElement('div')
  el.style.cssText = 'width: 200px; height: 200px'
  const inner = document.createElement('p')
  inner.style.cssText = 'height: 200px; margin: 0'
  inner.textContent = 'From the shop'
  el.append(inner)
  document.body.append(el)
  scope = effectScope()
  scope.run(() => begin(el))
  await new Promise(requestAnimationFrame)

  pointer(el, 'pointerdown', 20, 100)
  expect(canSelect()).toBe(true)
  getSelection()!.setBaseAndExtent(inner.firstChild!, 1, inner.firstChild!, 4)
  pointer(window, 'pointermove', 50, 60)
  expect(getSelection()!.toString()).toBe('')
  expect(canSelect()).toBe(false)

  pointer(window, 'pointerup', 50, 60)
  expect(canSelect()).toBe(true)
  expect(el.style.userSelect).toBe('')
})
