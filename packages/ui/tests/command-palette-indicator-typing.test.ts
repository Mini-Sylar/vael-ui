// Typing as the palette opens: the highlight never shows at the corner with no size.
import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, ref } from 'vue'
import CommandPalette from '../src/components/CommandPalette/CommandPalette.vue'

const items = ['Open file', 'Search files', 'Settings', 'Share', 'New window', 'Close tab'].map(
  (label, i) => ({ id: String(i), label }),
)

test('a row leaving during the entrance never pulls the highlight to the corner', async () => {
  const open = ref(false)
  render(
    defineComponent(
      () => () =>
        h(CommandPalette as never, {
          open: open.value,
          'onUpdate:open': (value: boolean) => (open.value = value),
          items,
        }),
    ),
    { global: { stubs: { transition: false, 'transition-group': false } } },
  )
  const bad: string[] = []
  let sampling = true
  const sample = () => {
    const el = document.querySelector<HTMLElement>('.ui-command-palette-indicator')
    if (el && getComputedStyle(el).opacity !== '0') {
      const box = el.getBoundingClientRect()
      if (box.width < 1 || box.height < 1)
        bad.push(`${box.left},${box.top} ${box.width}x${box.height}`)
    }
    if (sampling) requestAnimationFrame(sample)
  }
  requestAnimationFrame(sample)
  open.value = true
  await new Promise((resolve) => setTimeout(resolve, 20))
  await userEvent.keyboard('se')
  await new Promise((resolve) => setTimeout(resolve, 500))
  sampling = false
  expect(bad).toEqual([])
  const box = document.querySelector('.ui-command-palette-indicator')!.getBoundingClientRect()
  const row = document.querySelector('[role="option"][data-active]')!.getBoundingClientRect()
  expect(Math.round(box.top)).toBe(Math.round(row.top))
})
