// A 'fit' snap point: the sheet rests as tall as its content, follows it, and caps at 92%.
import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, shallowRef } from 'vue'
import BottomSheet from '../src/components/BottomSheet/BottomSheet.vue'

const panel = () => document.querySelector<HTMLElement>('.ui-bottom-sheet-panel')!
const visibleHeight = () => window.innerHeight - panel().getBoundingClientRect().top
const lastRowGap = () => {
  const rows = document.querySelectorAll<HTMLElement>('[data-row]')
  return window.innerHeight - rows[rows.length - 1].getBoundingClientRect().bottom
}

function mountSheet(rows: { value: number }) {
  return render(
    defineComponent({
      setup: () => () =>
        h(
          BottomSheet,
          { open: true, title: 'Filter', snapPoints: [{ id: 'fit', height: 'fit' }] },
          () =>
            Array.from({ length: rows.value }, (_, i) =>
              h('div', { 'data-row': i, style: 'height: 50px' }, `Row ${i}`),
            ),
        ),
    }),
    { global: { stubs: { transition: false } } },
  )
}

test('a fit sheet rests as tall as its content, its last row just above the bottom edge', async () => {
  const rows = shallowRef(3)
  await mountSheet(rows)
  await vi.waitFor(() => expect(visibleHeight()).toBeLessThan(window.innerHeight * 0.6))
  // Only the panel's own bottom padding (and the safe area) under the last row.
  await vi.waitFor(() => {
    expect(lastRowGap()).toBeGreaterThanOrEqual(0)
    expect(lastRowGap()).toBeLessThan(40)
  })
})

test('a fit sheet grows and shrinks with its content', async () => {
  const rows = shallowRef(3)
  await mountSheet(rows)
  // Settled: the opening slide is over, so two reads a frame apart agree.
  await vi.waitFor(async () => {
    const a = visibleHeight()
    await new Promise(requestAnimationFrame)
    expect(visibleHeight()).toBe(a)
    expect(lastRowGap()).toBeGreaterThanOrEqual(0)
  })
  await new Promise((resolve) => setTimeout(resolve, 600))
  const before = visibleHeight()
  rows.value = 6
  await vi.waitFor(() => expect(visibleHeight()).toBeCloseTo(before + 150, -1), { timeout: 1500 })
  rows.value = 2
  await vi.waitFor(() => expect(visibleHeight()).toBeCloseTo(before - 50, -1), { timeout: 1500 })
})

test('a fit sheet taller than the screen stops at 92%, and its content scrolls', async () => {
  const rows = shallowRef(60)
  await mountSheet(rows)
  await vi.waitFor(() => expect(visibleHeight()).toBeCloseTo(window.innerHeight * 0.92, -1))
  const content = document.querySelector<HTMLElement>('.ui-bottom-sheet-content')!
  expect(content.scrollHeight).toBeGreaterThan(content.clientHeight)
})
