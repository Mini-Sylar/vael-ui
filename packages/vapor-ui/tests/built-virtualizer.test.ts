// Run `pnpm build` before this test — it consumes the built output, not source.
// useVirtualizer in Vapor: scrollMargin, rows placed by `top` under v-animate, keepFocused, a late container.
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { createVaporApp, nextTick } from 'vue'
import VirtualizerOptionsVaporRoot from './fixtures/VirtualizerOptionsVaporRoot.vue'

const frame = () => new Promise(requestAnimationFrame)
let host: HTMLElement
let unmount = () => {}
let root: {
  items: { index: number }[]
  ready: boolean
  scrollToIndex: (i: number, a: 'start') => void
}
const indices = () => root.items.map((row) => row.index)
const container = () => host.querySelector<HTMLElement>('[data-testid="container"]')!
const button = (testId: string) => host.querySelector<HTMLElement>(`[data-testid="${testId}"]`)!
function scrollTo(top: number) {
  container().scrollTop = top
  container().dispatchEvent(new Event('scroll'))
}

beforeEach(async () => {
  host = document.body.appendChild(document.createElement('div'))
  const app = createVaporApp(VirtualizerOptionsVaporRoot)
  root = app.mount(host) as unknown as typeof root
  unmount = () => app.unmount()
  await frame()
})
afterEach(() => {
  unmount()
  host.remove()
})

test('Vapor: scrollMargin puts the window and scrollToIndex where the list starts', async () => {
  scrollTo(4400)
  await vi.waitFor(() => expect(indices()[0]).toBe(92))
  root.scrollToIndex(50, 'start')
  expect(container().scrollTop).toBe(400 + 50 * 40)
})

test('Vapor: a row rising in with v-animate stays at its own offset', async () => {
  scrollTo(400)
  await vi.waitFor(() => expect(host.querySelector('[data-virtual-index="3"]')).not.toBeNull())
  const row = host.querySelector<HTMLElement>('[data-virtual-index="3"]')!
  expect(row.style.translate).toBe('')
  await frame()
  const list = host.querySelector('[data-testid="list"]')!
  const offset = row.getBoundingClientRect().top - list.getBoundingClientRect().top
  expect(offset).toBeGreaterThanOrEqual(120)
  expect(offset).toBeLessThanOrEqual(126)
})

test('Vapor: keepFocused holds the focused row; Shift+Tab from below reaches the last row', async () => {
  scrollTo(400)
  await vi.waitFor(() => expect(button('button-2')).not.toBeNull())
  const focused = button('button-2')
  focused.focus()
  scrollTo(4400)
  await vi.waitFor(() => expect(indices()).toContain(100))
  expect(indices()).toContain(2)
  expect(document.activeElement).toBe(focused)

  button('after').focus()
  await userEvent.keyboard('{Shift>}{Tab}{/Shift}')
  await vi.waitFor(() => expect(document.activeElement).toBe(button('button-999')))
  expect(indices()).not.toContain(2)
})

test('Vapor: a container handed over late sizes the window on arrival', async () => {
  root.ready = false
  await nextTick()
  scrollTo(400)
  root.ready = true
  await nextTick()
  // 200px box at the list's top: 5 rows in view + 8 overscan below.
  await nextTick()
  expect(indices()).toHaveLength(14)
})
