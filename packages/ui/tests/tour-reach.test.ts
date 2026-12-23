// Real layout matters here, so load the CSS
import '../src/style.css'
import { page, userEvent } from 'vitest/browser'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, shallowRef } from 'vue'
import Tour from '../src/components/Tour/Tour.vue'
import Popover from '../src/components/Popover/Popover.vue'

beforeEach(() => page.viewport(800, 600))
afterEach(() => page.viewport(414, 896))

const inWindow = (el: Element) => {
  const box = el.getBoundingClientRect()
  return (
    box.height > 0 &&
    box.top >= 0 &&
    box.left >= 0 &&
    box.bottom <= window.innerHeight &&
    box.right <= window.innerWidth
  )
}
// Placed and at rest: the same box for ten frames.
async function settled(find: () => Element | null) {
  let last = ''
  for (let same = 0, frames = 0; same < 10 && frames < 300; frames++) {
    await new Promise(requestAnimationFrame)
    const box = JSON.stringify(find()?.getBoundingClientRect() ?? null)
    same = box === last && box !== 'null' ? same + 1 : 0
    last = box
  }
  return find()!
}
const callout = () => document.querySelector('.ui-tour-panel')!

function tourAt(height: number, step: Record<string, unknown> = {}, before = 300) {
  return defineComponent({
    setup() {
      const open = shallowRef(false)
      return () => [
        h('button', { onClick: () => (open.value = true) }, 'Start'),
        h('div', { style: `height: ${before}px` }),
        h('div', { id: 'tall', style: `height: ${height}px; width: 700px; background: #eee` }),
        h('div', { style: 'height: 900px' }),
        h(Tour as never, {
          open: open.value,
          'onUpdate:open': (value: boolean) => (open.value = value),
          steps: [{ target: '#tall', title: 'The table', description: 'Every row.', ...step }],
        }),
      ]
    },
  })
}

test.each([
  ['taller than the window', 1400, {}],
  ['almost as tall as the window', 580, {}],
  ['taller, asked for on top', 1400, { side: 'top' }],
  ['taller, asked for on the right', 1400, { side: 'right' }],
])('the callout stays in the window beside a target %s', async (_, height, step) => {
  await render(tourAt(height, step))
  await page.getByRole('button', { name: 'Start' }).click()
  await settled(() => document.getElementById('tall'))
  expect(inWindow(await settled(callout))).toBe(true)
  await page.getByRole('button', { name: 'Done' }).click()
  await vi.waitFor(() => expect(document.querySelector('.ui-tour-panel')).toBeNull())
})

test('a target taller than the window scrolls to its top, not its middle', async () => {
  await render(tourAt(1400))
  await page.getByRole('button', { name: 'Start' }).click()
  await vi.waitFor(
    () =>
      expect(
        Math.abs(document.getElementById('tall')!.getBoundingClientRect().top),
      ).toBeLessThanOrEqual(1),
    { timeout: 3000 },
  )
})

test('a popover on a trigger taller than the window opens where it can be seen', async () => {
  await render(
    defineComponent({
      setup: () => () =>
        h(
          Popover as never,
          { openOnTriggerClick: true },
          {
            trigger: () => h('button', { style: 'height: 1400px; width: 300px' }, 'Tall'),
            default: () => h('div', { 'data-testid': 'body', style: 'height: 80px' }, 'Hello'),
          },
        ),
    }),
  )
  document.querySelector<HTMLElement>('button')!.click()
  expect(inWindow(await settled(() => document.querySelector('.ui-popover-panel')))).toBe(true)
})

test('a tour mounted open waits for its first target, then shows and reports the step', async () => {
  const onStepChange = vi.fn()
  const drawn = shallowRef(false)
  await render(
    defineComponent({
      setup: () => () => [
        h(Tour as never, {
          open: true,
          steps: [{ target: '#late', title: 'Late' }],
          onStepChange,
        }),
        drawn.value ? h('div', { id: 'late' }, 'Here now') : null,
      ],
    }),
  )
  // Nothing dims while there's nothing to show.
  expect(document.querySelector('.ui-tour-spotlight')).toBeNull()
  drawn.value = true
  await expect.element(page.getByText('Late')).toBeVisible()
  expect(onStepChange).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ index: 0, reason: 'open' }),
  )
  await userEvent.keyboard('{Escape}')
})

test('a tour mounted open with no steps yet shows them when they come', async () => {
  const steps = shallowRef<{ target: string; title: string }[]>([])
  await render(
    defineComponent({
      setup: () => () => [
        h('div', { id: 'there' }, 'There'),
        h(Tour as never, { open: true, steps: steps.value }),
      ],
    }),
  )
  await new Promise((resolve) => setTimeout(resolve, 50))
  steps.value = [{ target: '#there', title: 'First' }]
  await expect.element(page.getByText('First')).toBeVisible()
})
