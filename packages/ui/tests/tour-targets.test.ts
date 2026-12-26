import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, shallowRef } from 'vue'
import Button from '../src/components/Button/Button.vue'
import Tour from '../src/components/Tour/Tour.vue'
import type { TourStep } from '../src/components/Tour/Tour.vue'

const open = (step: Partial<TourStep>) => {
  const button = shallowRef<{ el: HTMLElement | null } | null>(null)
  return render(
    defineComponent(() => () => [
      h(Button, { ref: button, style: 'margin: 200px' }, () => 'Target'),
      button.value &&
        h(Tour as any, {
          open: true,
          motion: false,
          steps: [{ target: button.value, title: 'Here', side: 'bottom', ...step }],
        }),
    ]),
  )
}
const gap = () => {
  const target = document.querySelector('.ui-button')!.getBoundingClientRect()
  const callout = document.querySelector('.ui-tour-panel')!.getBoundingClientRect()
  return callout.top - target.bottom
}

test('a step points at a component by its ref', async () => {
  await open({})
  await vi.waitFor(() => expect(gap()).toBeCloseTo(8, 0))
})

test('the callout stays clear of a wide spotlight, unless a step sets its own space', async () => {
  const first = await open({ spotlightPadding: 24 })
  await vi.waitFor(() => expect(gap()).toBeCloseTo(28, 0))
  await first.unmount()
  await open({ spotlightPadding: 24, sideOffset: 12 })
  await vi.waitFor(() => expect(gap()).toBeCloseTo(12, 0))
})
