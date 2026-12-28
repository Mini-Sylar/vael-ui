// Cut text in a palette row shows whole from the keyboard, whose focus stays in the search field.
import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, shallowRef, withDirectives } from 'vue'
import CommandPalette from '../src/components/CommandPalette/CommandPalette.vue'
import TooltipHost from '../src/components/TooltipHost/TooltipHost.vue'
import { vTruncate } from '../src/directives/vTruncate'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const long = (i: number) =>
  `Report ${i} ${'on every station and what changed since last week '.repeat(4)}`
const items = [
  { id: 'a', label: long(0) },
  { id: 'b', label: long(1) },
  { id: 'c', label: 'Short' },
  ...Array.from({ length: 12 }, (_, i) => ({ id: `r${i}`, label: long(i + 3) })),
]
async function open(modifier: 'marquee' | 'tooltip') {
  // An earlier test may have left the mouse where a row opens, and a hovered row shows its tooltip.
  await userEvent.hover(document.documentElement, { position: { x: 1, y: 1 } })
  const shown = shallowRef(true)
  await render(
    defineComponent({
      setup: () => () => [
        h(TooltipHost),
        h(
          CommandPalette as never,
          { items, open: shown.value, 'onUpdate:open': (value: boolean) => (shown.value = value) },
          {
            item: ({ item }: { item: { label: string } }) =>
              withDirectives(h('span', { style: 'display: block; min-width: 0' }, item.label), [
                [vTruncate, undefined, '', { [modifier]: true }],
              ]),
          },
        ),
      ],
    }),
  )
  await vi.waitFor(() => expect(document.activeElement?.role).toBe('combobox'))
  await wait(300)
}
const tip = () => {
  const el = document.querySelector<HTMLElement>('.ui-tooltip-panel')
  return el && getComputedStyle(el).visibility === 'visible' ? el.textContent!.trim() : ''
}

for (const modifier of ['marquee', 'tooltip'] as const)
  test(`.${modifier}: resting on a row with the arrow keys shows its whole text`, async () => {
    await open(modifier)
    await wait(600)
    // Opening the palette isn't reaching a row.
    expect(tip()).toBe('')
    await userEvent.keyboard('{ArrowDown}')
    await vi.waitFor(() => expect(tip()).toBe(items[1]!.label.trim()))
    // Text that fits has none.
    await userEvent.keyboard('{ArrowDown}')
    await vi.waitFor(() => expect(tip()).toBe(''))
  })

test('typing hides it and never opens it', async () => {
  await open('marquee')
  await userEvent.keyboard('{ArrowDown}')
  await vi.waitFor(() => expect(tip()).not.toBe(''))
  await userEvent.keyboard('rep')
  await vi.waitFor(() => expect(tip()).toBe(''))
  await wait(700)
  expect(tip()).toBe('')
})

test('it follows a row the list has to scroll to, and closes with the palette', async () => {
  await open('marquee')
  for (let i = 0; i < 11; i++) await userEvent.keyboard('{ArrowDown}')
  await vi.waitFor(() => expect(tip()).toBe(items[11]!.label.trim()))
  expect(document.querySelector('[role="listbox"]')!.scrollTop).toBeGreaterThan(0)
  // Escape takes the tooltip first, then the palette.
  await userEvent.keyboard('{Escape}')
  await vi.waitFor(() => expect(tip()).toBe(''))
  expect(document.querySelector('[role="combobox"]')).not.toBeNull()
  await userEvent.keyboard('{ArrowUp}')
  await vi.waitFor(() => expect(tip()).toBe(items[10]!.label.trim()))
  await userEvent.keyboard('{Enter}')
  await vi.waitFor(() => expect(document.querySelector('[role="combobox"]')).toBeNull())
  await vi.waitFor(() => expect(tip()).toBe(''))
})
