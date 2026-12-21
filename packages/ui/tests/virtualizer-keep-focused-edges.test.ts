// useVirtualizer's keepFocused and listEl at their edges: a focused row out of the window, rows
// added above it, focus leaving, and a list below a header in a padded box.
import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { computed, defineComponent, h, nextTick, shallowRef } from 'vue'
import { useVirtualizer } from '../src/composables/useVirtualizer'

const ROW = 40
const HEADER = 50
const PAD = 12

const Fixture = defineComponent({
  props: { count: { type: Number, default: 200 }, added: { type: Number, default: 0 } },
  setup(props) {
    const containerEl = shallowRef<HTMLElement | null>(null)
    const listEl = shallowRef<HTMLElement | null>(null)
    // Row ids: rows can be added above, so the key is the id, not the index.
    const ids = computed(() =>
      Array.from({ length: props.added + props.count }, (_, i) => i - props.added),
    )
    const v = useVirtualizer({
      containerEl,
      listEl,
      count: () => ids.value.length,
      itemSize: ROW,
      overscan: 2,
      keepFocused: true,
      getKey: (index) => ids.value[index]!,
    })
    return () =>
      h('div', [
        h('button', { 'data-testid': 'before' }, 'before'),
        h(
          'div',
          {
            ref: (el) => (containerEl.value = el as HTMLElement),
            'data-testid': 'container',
            style: { blockSize: '200px', overflow: 'auto', paddingBlockStart: `${PAD}px` },
          },
          [
            h('div', { style: { blockSize: `${HEADER}px` } }, 'Header'),
            h(
              'div',
              {
                ref: (el) => (listEl.value = el as HTMLElement),
                style: { position: 'relative', blockSize: `${v.totalSize.value}px` },
              },
              v.items.value.map((row) =>
                h(
                  'div',
                  {
                    key: ids.value[row.index],
                    'data-virtual-index': row.index,
                    style: row.style,
                  },
                  [
                    h(
                      'button',
                      { 'data-testid': `row-${ids.value[row.index]}` },
                      `Row ${ids.value[row.index]}`,
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
        h('button', { 'data-testid': 'after' }, 'after'),
      ])
  },
})

type Screen = Awaited<ReturnType<typeof render>>
const el = (screen: Screen, id: string) => screen.getByTestId(id).element() as HTMLElement
const indices = () =>
  [...document.querySelectorAll<HTMLElement>('[data-virtual-index]')].map((r) =>
    Number(r.dataset.virtualIndex),
  )
function scrollTo(container: HTMLElement, top: number) {
  container.scrollTop = top
  container.dispatchEvent(new Event('scroll'))
}
const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))
async function mount() {
  const screen = await render(Fixture)
  await vi.waitFor(() => expect(document.querySelector('[data-testid="row-3"]')).not.toBeNull())
  return screen
}

test('a focused row scrolled out above the window stays rendered once, in place, and focused', async () => {
  const screen = await mount()
  const container = el(screen, 'container')
  const button = el(screen, 'row-3')
  // Safari reveals what a script focuses a moment later, after the scroll below.
  button.focus({ preventScroll: true })
  scrollTo(container, 100 * ROW)
  await vi.waitFor(() => expect(indices()).toContain(100))
  expect(indices().filter((i) => i === 3)).toHaveLength(1)
  expect(document.activeElement).toBe(button)
  const list = container.children[1] as HTMLElement
  expect(button.parentElement!.getBoundingClientRect().top).toBeCloseTo(
    list.getBoundingClientRect().top + 3 * ROW,
    0,
  )
  // Back into the window: one row 3, not the window's and the kept one.
  scrollTo(container, 0)
  await vi.waitFor(() => expect(indices()).toContain(0))
  expect(indices().filter((i) => i === 3)).toHaveLength(1)
  expect(document.activeElement).toBe(button)
})

test('focus leaving the list releases the kept row', async () => {
  const screen = await mount()
  const container = el(screen, 'container')
  el(screen, 'row-3').focus({ preventScroll: true })
  scrollTo(container, 100 * ROW)
  await vi.waitFor(() => expect(indices()).toContain(100))
  el(screen, 'after').focus()
  await vi.waitFor(() => expect(indices()).not.toContain(3))
})

test('rows added above a kept row: the same row stays rendered and focused', async () => {
  const screen = await mount()
  const container = el(screen, 'container')
  const button = el(screen, 'row-3')
  // Safari reveals what a script focuses a moment later, after the scroll below.
  button.focus({ preventScroll: true })
  scrollTo(container, 100 * ROW)
  await vi.waitFor(() => expect(indices()).toContain(100))
  // Five rows arrive at the top (a feed loading older items): row id 3 is now index 8.
  await screen.rerender({ added: 5 })
  await nextTick()
  await frame()
  expect(document.querySelector('[data-testid="row-3"]')).not.toBeNull()
  expect(document.activeElement).toBe(document.querySelector('[data-testid="row-3"]'))
})

test('a list below a header in a padded box: every row in view is rendered at its place', async () => {
  const screen = await mount()
  const container = el(screen, 'container')
  const list = container.children[1] as HTMLElement
  for (const top of [0, 30, PAD + HEADER, 517, 3333, 199 * ROW]) {
    scrollTo(container, top)
    await frame()
    await nextTick()
    const view = container.getBoundingClientRect()
    const origin = list.getBoundingClientRect().top
    // Rows a box this tall shows, read off the layout.
    const first = Math.max(0, Math.floor((view.top - origin) / ROW))
    const last = Math.min(199, Math.floor((view.bottom - origin - 0.5) / ROW))
    const shown = indices()
    for (let i = first; i <= last; i++) expect(shown, `scrollTop ${top}`).toContain(i)
    for (const row of document.querySelectorAll<HTMLElement>('[data-virtual-index]'))
      expect(row.getBoundingClientRect().top - origin).toBeCloseTo(
        Number(row.dataset.virtualIndex) * ROW,
        0,
      )
  }
})
