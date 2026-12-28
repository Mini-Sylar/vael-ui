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

test.each([
  ['its own motion', undefined],
  ['rows on the motion system', { items: { initial: { item: { opacity: 0 } } } }],
])('rows back after no results are full rows at once, highlighted: %s', async (_, motion) => {
  const query = ref('')
  render(
    defineComponent(
      () => () =>
        h(CommandPalette as never, {
          open: true,
          query: query.value,
          'onUpdate:query': (value: string) => (query.value = value),
          items,
          motion,
        }),
    ),
    { global: { stubs: { transition: false, 'transition-group': false } } },
  )
  const frame = () => new Promise(requestAnimationFrame)
  const option = () => document.querySelector<HTMLElement>('[role="option"][data-active]')
  await expect.poll(() => option()?.offsetWidth).toBeGreaterThan(200)
  await new Promise((resolve) => setTimeout(resolve, 400))
  const wide = option()!.offsetWidth
  query.value = 'sezz'
  await expect.poll(() => document.querySelector('.ui-command-palette-empty')).toBeTruthy()
  await new Promise((resolve) => setTimeout(resolve, 400))
  query.value = 'se'
  const seen: number[] = []
  for (let i = 0; i < 20; i++) {
    await frame()
    const row = option()
    if (row?.offsetWidth) seen.push(row.offsetWidth)
  }
  expect(Math.min(...seen)).toBe(wide)
  const highlight = document.querySelector<HTMLElement>('.ui-command-palette-indicator')!
  expect(highlight.getBoundingClientRect().width).toBeCloseTo(
    option()!.getBoundingClientRect().width,
    0,
  )
})

test('pressing a row that keeps the palette open leaves you typing', async () => {
  render(CommandPalette as never, { props: { open: true, closeOnSelect: false, items } } as never)
  const input = () => document.querySelector<HTMLElement>('.ui-command-palette-input')
  await expect.poll(() => document.activeElement === input() && !!input()).toBe(true)
  await userEvent.click(document.querySelectorAll('[role="option"]')[2]!)
  expect(document.activeElement).toBe(input())
})

test('a field in the empty message still takes focus', async () => {
  render(
    CommandPalette as never,
    {
      props: { open: true, items: [] },
      slots: { empty: () => h('input', { class: 'mine' }) },
    } as never,
  )
  await expect.poll(() => document.querySelector('.mine')).toBeTruthy()
  await userEvent.click(document.querySelector('.mine')!)
  expect(document.activeElement).toBe(document.querySelector('.mine'))
})
