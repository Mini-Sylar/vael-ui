// Sheets opened from a sheet push it back, one step for each sheet over it, for as long as and as
// far as they're open.
import { h, nextTick, reactive } from 'vue'
import type { VNode } from 'vue'
import { afterEach, expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import BottomSheet from '../src/components/BottomSheet/BottomSheet.vue'
import { settled } from '../src/motion/settled'

afterEach(() => document.body.replaceChildren())

const FIT = [{ id: 'fit', height: 'fit' as const }]

function stack(depth: number, open = true) {
  const state = reactive({
    open: Array.from({ length: depth }, () => open),
    gone: false,
    extra: 0,
  })
  const sheet = (at: number): VNode | null =>
    at >= depth || (state.gone && at === depth - 1)
      ? null
      : h(
          BottomSheet,
          {
            open: state.open[at],
            title: `Sheet ${at}`,
            snapPoints: FIT,
            'onUpdate:open': (value: boolean) => (state.open[at] = value),
          },
          {
            default: () => [
              h('div', { style: `height: ${200 + (at === 0 ? state.extra : 0)}px` }, `Body ${at}`),
              sheet(at + 1),
            ],
          },
        )
  render({ render: () => sheet(0) })
  return state
}
const panel = (at: number) =>
  [...document.querySelectorAll<HTMLElement>('.ui-bottom-sheet-panel')].find((el) =>
    el.textContent?.includes(`Sheet ${at}`),
  )!
const scaleOf = (at: number) => new DOMMatrix(getComputedStyle(panel(at)).transform).a
const frames = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
async function rest() {
  await nextTick()
  await frames()
  await settled()
  await Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => {})))
}
const pointer = (target: Element, type: string, clientY: number) =>
  target.dispatchEvent(
    new PointerEvent(type, {
      pointerId: 1,
      clientX: 100,
      clientY,
      bubbles: true,
      cancelable: true,
    }),
  )

test('each sheet over it pushes it back one step more', async () => {
  const state = stack(3, false)
  for (const at of [0, 1, 2]) {
    state.open[at] = true
    await rest()
  }
  expect(scaleOf(2)).toBe(1)
  expect(scaleOf(1)).toBeLessThan(1)
  expect(scaleOf(0)).toBeLessThan(scaleOf(1))
  state.open[2] = false
  await rest()
  expect(scaleOf(1)).toBe(1)
  expect(scaleOf(0)).toBeLessThan(1)
})

test('sheets open from the start are stacked too', async () => {
  stack(2)
  await rest()
  expect(scaleOf(0)).toBeLessThan(1)
})

test('it stays back when its own content changes size', async () => {
  const state = stack(2, false)
  state.open[0] = true
  await rest()
  state.open[1] = true
  await rest()
  const back = scaleOf(0)
  expect(back).toBeLessThan(1)
  state.extra = 60
  await rest()
  expect(scaleOf(0)).toBe(back)
})

test('a sheet removed while open lets it forward again', async () => {
  const state = stack(2, false)
  state.open[0] = true
  await rest()
  state.open[1] = true
  await rest()
  expect(scaleOf(0)).toBeLessThan(1)
  state.gone = true
  await rest()
  expect(scaleOf(0)).toBe(1)
})

test('it comes forward with the finger that drags the sheet over it away', async () => {
  const state = stack(2, false)
  state.open[0] = true
  await rest()
  state.open[1] = true
  await rest()
  const back = scaleOf(0)
  const top = panel(1)
  const grip = top.querySelector('.ui-bottom-sheet-handle-zone')!
  const y = grip.getBoundingClientRect().top + 10
  pointer(grip, 'pointerdown', y)
  pointer(grip, 'pointermove', y + 60)
  const pulled = scaleOf(0)
  expect(pulled).toBeGreaterThan(back)
  expect(pulled).toBeLessThan(1)
  pointer(grip, 'pointermove', y)
  pointer(grip, 'pointerup', y)
  await rest()
  expect(scaleOf(0)).toBe(back)
})

test('a second drag tracks the finger too, not the first one’s settle', async () => {
  stack(1)
  await rest()
  const grip = panel(0).querySelector('.ui-bottom-sheet-handle-zone')!
  const top = () => panel(0).getBoundingClientRect().top
  const at = top()
  for (const by of [40, 40]) {
    pointer(grip, 'pointerdown', at + 10)
    pointer(grip, 'pointermove', at + 10 + by)
    expect(top() - at).toBeCloseTo(by, 0)
    // Held still a moment, so it settles without a flick.
    await new Promise((done) => setTimeout(done, 120))
    pointer(grip, 'pointermove', at + 10 + by)
    pointer(grip, 'pointerup', at + 10 + by)
    await rest()
    expect(top()).toBeCloseTo(at, 0)
  }
})

test('one mounted already open eases the sheet behind it back, not in one jump', async () => {
  const state = stack(2)
  state.gone = true
  await rest()
  expect(scaleOf(0)).toBe(1)
  state.gone = false
  await nextTick()
  await frames()
  const early = scaleOf(0)
  await rest()
  const back = scaleOf(0)
  expect(back).toBeLessThan(1)
  expect(early).toBeGreaterThan(back)
})
