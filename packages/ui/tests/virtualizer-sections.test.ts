// useVirtualizer: several lists in one scroll box, each scoped to its own `listEl`.
import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import VirtualizerSectionsFixture from './fixtures/VirtualizerSectionsFixture.vue'
import { inBatches } from '../src/composables/listScroll'

type Screen = Awaited<ReturnType<typeof render>>
const el = (screen: Screen, id: string) => screen.getByTestId(id).element() as HTMLElement
const indices = (screen: Screen, list: 'a' | 'b') => {
  const text = el(screen, `${list}-indices`).textContent!
  return text ? text.split(',').map(Number) : []
}
function scrollTo(container: HTMLElement, top: number) {
  container.scrollTop = top
  container.dispatchEvent(new Event('scroll'))
}
// List A: 50px header, 20 rows of 30px (600px). List B: starts at 750px, rows of 40px.
const B_TOP = 50 + 600 + 100

test('each list measures its own first row', async () => {
  const screen = await render(VirtualizerSectionsFixture)
  await vi.waitFor(() => expect(el(screen, 'sizes').textContent).toBe('30,40'))
})

test('each list keeps only its own focused row', async () => {
  const screen = await render(VirtualizerSectionsFixture)
  const container = el(screen, 'container')
  await vi.waitFor(() => expect(container.querySelector('[data-testid="a-2"]')).not.toBeNull())
  // Safari reveals what a script focuses a moment later, after the scroll below.
  el(screen, 'a-2').focus({ preventScroll: true })
  scrollTo(container, B_TOP + 2000)
  await vi.waitFor(() => expect(indices(screen, 'b')).toContain(50))
  // A holds its row; B, whose row 2 is far out of view, doesn't take A's focus for its own.
  expect(indices(screen, 'a')).toEqual([2])
  expect(indices(screen, 'b')).not.toContain(2)
  expect(document.activeElement).toBe(el(screen, 'a-2'))

  el(screen, 'b-50').focus({ preventScroll: true })
  scrollTo(container, 0)
  await vi.waitFor(() => expect(indices(screen, 'a')).toContain(0))
  expect(indices(screen, 'a')).not.toContain(50)
  expect(indices(screen, 'b')).toEqual([50])
})

test("the list's offset is measured, and follows the content above it", async () => {
  const screen = await render(VirtualizerSectionsFixture)
  const container = el(screen, 'container')
  await vi.waitFor(() => expect(el(screen, 'sizes').textContent).toBe('30,40'))
  const landsAtTop = () =>
    vi.waitFor(() => {
      const row = container.querySelector('[data-testid="b-50"]')!.closest('[data-virtual-index]')!
      expect(row.getBoundingClientRect().top).toBeCloseTo(container.getBoundingClientRect().top, 0)
    })
  await el(screen, 'b-to-50').click()
  expect(container.scrollTop).toBe(B_TOP + 50 * 40)
  await landsAtTop()
  // The window starts 8 rows above the first one in view.
  expect(indices(screen, 'b')[0]).toBe(inBatches(42, 43, 100).start)

  await screen.rerender({ headerA: 350 })
  await vi.waitFor(async () => {
    await el(screen, 'b-to-50').click()
    expect(container.scrollTop).toBe(B_TOP + 300 + 50 * 40)
  })
  await landsAtTop()
  expect(indices(screen, 'b')[0]).toBe(inBatches(42, 43, 100).start)
})

test('a list wholly below the view renders no rows until it is within overscan', async () => {
  const screen = await render(VirtualizerSectionsFixture)
  const container = el(screen, 'container')
  await vi.waitFor(() => expect(indices(screen, 'a').length).toBeGreaterThan(0))
  expect(indices(screen, 'b')).toEqual([])
  // 40px short of B's top: within its 8-row overscan, so its first rows render.
  scrollTo(container, B_TOP - 200 - 40)
  await vi.waitFor(() => expect(indices(screen, 'b')).toHaveLength(inBatches(0, 7, 100).end))
  // A, now wholly above the view by more than its overscan, renders none either.
  scrollTo(container, B_TOP + 400)
  await vi.waitFor(() => expect(indices(screen, 'a')).toEqual([]))
})

test('scrollToIndex lands the row at the top of a box with top padding', async () => {
  const screen = await render(VirtualizerSectionsFixture, { props: { padding: 24 } })
  const container = el(screen, 'container')
  await vi.waitFor(() => expect(el(screen, 'sizes').textContent).toBe('30,40'))
  await el(screen, 'b-to-50').click()
  expect(container.scrollTop).toBe(24 + B_TOP + 50 * 40)
  await vi.waitFor(() => {
    const row = container.querySelector('[data-testid="b-50"]')!.closest('[data-virtual-index]')!
    expect(row.getBoundingClientRect().top).toBeCloseTo(container.getBoundingClientRect().top, 0)
  })
  // The window counts the padding the same way: it starts 8 rows above row 50.
  expect(indices(screen, 'b')[0]).toBe(inBatches(42, 43, 100).start)
})

test('a padding change after mount moves the window with it', async () => {
  const screen = await render(VirtualizerSectionsFixture)
  const container = el(screen, 'container')
  await vi.waitFor(() => expect(el(screen, 'sizes').textContent).toBe('30,40'))
  await screen.rerender({ padding: 24 })
  await vi.waitFor(async () => {
    await el(screen, 'b-to-50').click()
    expect(container.scrollTop).toBe(24 + B_TOP + 50 * 40)
  })
  expect(indices(screen, 'b')[0]).toBe(inBatches(42, 43, 100).start)
})
