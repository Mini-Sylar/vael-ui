// The hover highlight takes the shape of the day it's on.
import '../src/style.css'
import { h } from 'vue'
import { expect, test, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-vue'
import Calendar from '../src/components/Calendar/Calendar.vue'

const round = { cell: { style: { borderRadius: '999px' } } }
const range = { start: new Date(2026, 11, 8), end: new Date(2026, 11, 10) }

async function mount() {
  const { container } = await render(() =>
    h(Calendar, { modelValue: range, selectionMode: 'range', ui: round } as never),
  )
  const day = (n: number) =>
    container.querySelector<HTMLElement>(`[data-date="2026-12-${String(n).padStart(2, '0')}"]`)!
  return { day, highlight: container.querySelector<HTMLElement>('.ui-calendar-hover')! }
}

test('over a round day the highlight is round', async () => {
  const { day, highlight } = await mount()
  await userEvent.hover(day(16))
  await vi.waitFor(() => expect(getComputedStyle(highlight).opacity).toBe('1'))
  expect(getComputedStyle(highlight).borderRadius).toBe('999px')
})

test('no highlight shows from behind the solid end of a range', async () => {
  const { day, highlight } = await mount()
  await userEvent.hover(day(16))
  await vi.waitFor(() => expect(getComputedStyle(highlight).opacity).toBe('1'))
  await userEvent.hover(day(10))
  await vi.waitFor(() => expect(getComputedStyle(highlight).visibility).toBe('hidden'))
  await userEvent.hover(day(16))
  await vi.waitFor(() => expect(getComputedStyle(highlight).visibility).toBe('visible'))
})
