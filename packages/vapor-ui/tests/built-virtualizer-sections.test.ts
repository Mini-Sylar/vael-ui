// Run `pnpm build` before this test — it consumes the built output, not source.
// useVirtualizer in Vapor: several lists in one scroll box, each scoped to its own `listEl`.
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createVaporApp, nextTick } from 'vue'
import VirtualizerSectionsVaporRoot from './fixtures/VirtualizerSectionsVaporRoot.vue'

interface List {
  items: { index: number }[]
  measuredSize: number | null
  scrollToIndex: (index: number, align?: 'start') => void
}
let host: HTMLElement
let unmount = () => {}
let root: { a: List; b: List; headerA: number; padding: number }
const indices = (list: List) => list.items.map((row) => row.index)
const container = () => host.querySelector<HTMLElement>('[data-testid="container"]')!
const byId = (testId: string) => host.querySelector<HTMLElement>(`[data-testid="${testId}"]`)!
function scrollTo(top: number) {
  container().scrollTop = top
  container().dispatchEvent(new Event('scroll'))
}
const atTop = (testId: string) =>
  vi.waitFor(() =>
    expect(byId(testId).getBoundingClientRect().top).toBeCloseTo(
      container().getBoundingClientRect().top,
      0,
    ),
  )
// List A: 50px header, 20 rows of 30px (600px). List B: starts at 750px, rows of 40px.
const B_TOP = 50 + 600 + 100

beforeEach(async () => {
  host = document.body.appendChild(document.createElement('div'))
  const app = createVaporApp(VirtualizerSectionsVaporRoot)
  root = app.mount(host) as unknown as typeof root
  unmount = () => app.unmount()
  await new Promise(requestAnimationFrame)
})
afterEach(() => {
  unmount()
  host.remove()
})

test('Vapor: each list measures its own first row', async () => {
  await vi.waitFor(() => expect([root.a.measuredSize, root.b.measuredSize]).toEqual([30, 40]))
})

test('Vapor: each list keeps only its own focused row', async () => {
  await vi.waitFor(() => expect(byId('a-2')).not.toBeNull())
  byId('a-2').focus()
  scrollTo(B_TOP + 2000)
  await vi.waitFor(() => expect(indices(root.b)).toContain(50))
  expect(indices(root.a)).toEqual([2])
  expect(indices(root.b)).not.toContain(2)
  byId('b-50').focus()
  scrollTo(0)
  await vi.waitFor(() => expect(indices(root.a)).toContain(0))
  expect(indices(root.b)).toEqual([50])
})

test("Vapor: the list's offset is measured, and follows the content above it", async () => {
  await vi.waitFor(() => expect(root.b.measuredSize).toBe(40))
  root.b.scrollToIndex(50, 'start')
  expect(container().scrollTop).toBe(B_TOP + 50 * 40)
  await atTop('b-50')
  root.headerA = 350
  await vi.waitFor(() => {
    root.b.scrollToIndex(50, 'start')
    expect(container().scrollTop).toBe(B_TOP + 300 + 50 * 40)
  })
  await atTop('b-50')
  expect(indices(root.b)[0]).toBe(42)
})

test('Vapor: a list wholly below the view renders no rows until it is within overscan', async () => {
  await vi.waitFor(() => expect(indices(root.a).length).toBeGreaterThan(0))
  expect(indices(root.b)).toEqual([])
  scrollTo(B_TOP - 200 - 40)
  await vi.waitFor(() => expect(indices(root.b)).toEqual([0, 1, 2, 3, 4, 5, 6]))
})

test('Vapor: scrollToIndex lands the row at the top of a box with top padding', async () => {
  root.padding = 24
  await nextTick()
  await vi.waitFor(() => {
    root.b.scrollToIndex(50, 'start')
    expect(container().scrollTop).toBe(24 + B_TOP + 50 * 40)
  })
  await atTop('b-50')
  expect(indices(root.b)[0]).toBe(42)
})
