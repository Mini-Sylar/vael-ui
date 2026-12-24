// A highlight in a panel that opens and closes: in place when it shows, and never cut short.
import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, useTemplateRef } from 'vue'
import Select from '../src/components/Select/Select.vue'
import { useHoverIndicator } from '../src/composables/useHoverIndicator'

const frame = () => new Promise(requestAnimationFrame)
const highlight = () => document.querySelector<HTMLElement>('.ui-indicator')!
const still = () => vi.waitFor(() => expect(highlight().getAnimations()).toHaveLength(0))

test('a Select opens with its highlight in place, not sliding from the row last hovered', async () => {
  const items = ['One', 'Two', 'Three', 'Four'].map((label) => ({ label, value: label }))
  render(defineComponent(() => () => h(Select as never, { items, modelValue: 'One' })))
  const trigger = document.querySelector<HTMLElement>('.ui-select-trigger')!
  const options = () => [...document.querySelectorAll<HTMLElement>('[role="option"]')]
  const off = (i: number) =>
    highlight().getBoundingClientRect().top - options()[i]!.getBoundingClientRect().top
  await userEvent.click(trigger)
  await vi.waitFor(() => expect(options()).toHaveLength(4))
  await userEvent.hover(options()[3]!)
  await vi.waitFor(() => expect(off(3)).toBeCloseTo(0, 0))
  await userEvent.keyboard('{Escape}')
  await vi.waitFor(() => expect(options()[0]?.getClientRects().length ?? 0).toBe(0))
  await userEvent.hover(trigger)
  trigger.click()
  await vi.waitFor(() => expect(options()[0]?.getClientRects().length).toBe(1))
  for (let i = 0; i < 4; i++) {
    await frame()
    expect(Math.abs(off(0))).toBeLessThan(1)
  }
})

test('its panel finishing opening mid-glide lets the glide go on', async () => {
  const Panel = defineComponent({
    setup() {
      const list = useTemplateRef<HTMLElement>('list')
      const indicatorEl = useTemplateRef<HTMLElement>('indicator')
      const { style } = useHoverIndicator(list, { itemSelector: '.row', indicatorEl })
      return () =>
        h('div', { class: 'panel', style: 'width: 300px; --ui-duration-indicator: 700ms' }, [
          h('div', { ref: 'list', style: 'position: relative; isolation: isolate' }, [
            h('div', { ref: 'indicator', class: 'ui-indicator', style: style.value }),
            ...['One', 'Two', 'Three', 'Four'].map((label) =>
              h('button', { class: 'row', style: 'display: block; height: 40px' }, label),
            ),
          ]),
        ])
    },
  })
  render(Panel)
  await frame()
  const panel = document.querySelector<HTMLElement>('.panel')!
  const rows = document.querySelectorAll<HTMLElement>('.row')
  const top = () => highlight().getBoundingClientRect().top - rows[0]!.getBoundingClientRect().top
  panel.style.scale = '0.9'
  panel.getBoundingClientRect()
  panel.style.transition = 'scale 20s linear'
  panel.style.scale = '1'
  await userEvent.hover(rows[0]!, { force: true })
  await vi.waitFor(() => expect(highlight().getBoundingClientRect().height).toBeGreaterThan(30))
  await still()
  await userEvent.hover(rows[3]!, { force: true })
  await vi.waitFor(() => expect(top()).toBeGreaterThan(1))
  const [opening] = panel.getAnimations()
  opening!.finish()
  await opening!.finished
  await frame()
  expect(top()).toBeLessThan(119)
  await vi.waitFor(() => expect(top()).toBeCloseTo(120, 0))
})
