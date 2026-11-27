// useVirtualizer: a list below other content, rows that animate in, focus, and a late container.
import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { createApp, nextTick } from 'vue'
import Select from '../src/components/Select/Select.vue'
import VirtualizerGapsFixture from './fixtures/VirtualizerGapsFixture.vue'

const frame = () => new Promise(requestAnimationFrame)
const indices = (screen: { getByTestId: (id: string) => { element: () => Element } }) =>
  screen.getByTestId('rendered-indices').element().textContent!.split(',').map(Number)
function scrollTo(container: HTMLElement, top: number) {
  container.scrollTop = top
  container.dispatchEvent(new Event('scroll'))
}

test('scrollMargin: the window and scrollToIndex count the content above the list', async () => {
  const screen = await render(VirtualizerGapsFixture, { props: { header: 400, scrollMargin: 400 } })
  const container = screen.getByTestId('container').element() as HTMLElement
  await vi.waitFor(() => expect(container.querySelector('[data-virtual-index]')).not.toBeNull())
  // 400px header + 4000px of rows: row 100 is at the top, so the window starts 8 rows above it.
  scrollTo(container, 4400)
  await vi.waitFor(() => expect(indices(screen)[0]).toBe(92))
  expect(indices(screen)).toContain(100)

  await screen.getByTestId('scroll-to-50').click()
  expect(container.scrollTop).toBe(400 + 50 * 40)
  await vi.waitFor(() => {
    const row = container.querySelector('[data-virtual-index="50"]')!
    expect(row.getBoundingClientRect().top).toBeCloseTo(container.getBoundingClientRect().top, 0)
  })
})

test('rows are placed without translate, so a v-animate entrance on a row stays in its place', async () => {
  const screen = await render(VirtualizerGapsFixture, {
    props: { entrance: { initial: { y: 6 }, duration: 2000 } },
  })
  const container = screen.getByTestId('container').element() as HTMLElement
  await vi.waitFor(() => expect(container.querySelector('[data-virtual-index="3"]')).not.toBeNull())
  const row = container.querySelector<HTMLElement>('[data-virtual-index="3"]')!
  expect(row.style.translate).toBe('')
  await frame()
  await frame()
  const list = screen.getByTestId('list').element()
  const offset = row.getBoundingClientRect().top - list.getBoundingClientRect().top
  // Mid-entrance: its own 120px, plus what's left of the 6px rise.
  expect(offset).toBeGreaterThanOrEqual(120)
  expect(offset).toBeLessThanOrEqual(126)
})

test('keepFocused: the focused row stays mounted while it scrolls out of the window', async () => {
  const screen = await render(VirtualizerGapsFixture, { props: { keepFocused: true } })
  const container = screen.getByTestId('container').element() as HTMLElement
  await vi.waitFor(() => expect(container.querySelector('[data-virtual-index="2"]')).not.toBeNull())
  const button = screen.getByTestId('button-2').element() as HTMLElement
  button.focus()
  scrollTo(container, 4000)
  await vi.waitFor(() => expect(indices(screen)).toContain(100))
  expect(indices(screen)).toContain(2)
  expect(button.isConnected).toBe(true)
  expect(document.activeElement).toBe(button)
  // Placed at its own offset, not with the window.
  const list = screen.getByTestId('list').element()
  expect(button.closest('[data-virtual-index]')!.getBoundingClientRect().top).toBeCloseTo(
    list.getBoundingClientRect().top + 80,
    0,
  )

  // Focus leaving the list lets it go.
  ;(screen.getByTestId('after').element() as HTMLElement).focus()
  await vi.waitFor(() => expect(indices(screen)).not.toContain(2))
})

test('without keepFocused, the window is the window', async () => {
  const screen = await render(VirtualizerGapsFixture)
  const container = screen.getByTestId('container').element() as HTMLElement
  await vi.waitFor(() => expect(container.querySelector('[data-virtual-index="2"]')).not.toBeNull())
  ;(screen.getByTestId('button-2').element() as HTMLElement).focus()
  scrollTo(container, 4000)
  await vi.waitFor(() => expect(indices(screen)).toContain(100))
  expect(indices(screen)).not.toContain(2)
})

test('keepFocused: Shift+Tab into the list from below reaches the real last row', async () => {
  const screen = await render(VirtualizerGapsFixture, { props: { keepFocused: true } })
  const container = screen.getByTestId('container').element() as HTMLElement
  await vi.waitFor(() => expect(container.querySelector('[data-virtual-index]')).not.toBeNull())
  ;(screen.getByTestId('after').element() as HTMLElement).focus()
  await userEvent.keyboard('{Shift>}{Tab}{/Shift}')
  await vi.waitFor(() =>
    expect(document.activeElement).toBe(screen.getByTestId('button-999').element()),
  )
  // Tab back out and in from above reaches the first row again.
  ;(screen.getByTestId('before').element() as HTMLElement).focus()
  await userEvent.keyboard('{Tab}')
  await vi.waitFor(() =>
    expect(document.activeElement).toBe(screen.getByTestId('button-0').element()),
  )
})

test('a container that arrives after the first render keeps the size read at mount', async () => {
  const host = document.body.appendChild(document.createElement('div'))
  const app = createApp(VirtualizerGapsFixture)
  app.mount(host)
  // The first frame, before any resize report: the window already fits the 200px box.
  await frame()
  expect(host.querySelectorAll('[data-virtual-index]').length).toBe(14)
  app.unmount()
  host.remove()
})

test('a container handed over well after mount sizes the window on arrival', async () => {
  const screen = await render(VirtualizerGapsFixture, { props: { ready: false } })
  for (let i = 0; i < 3; i++) await frame()
  await screen.rerender({ ready: true })
  // In the same tick, before a layout pass could report its size.
  await nextTick()
  expect(indices(screen)).toHaveLength(14)
})

test('a windowed Select highlight sits on its row, which a translate used to hide', async () => {
  const items = Array.from({ length: 300 }, (_, i) => ({ label: `Item ${i}`, value: i }))
  const screen = await render(Select, {
    props: { items, modelValue: 150, virtualize: { itemSize: 32 } },
  })
  await screen.getByRole('combobox').click()
  await userEvent.keyboard('{ArrowDown}')
  const indicator = document.querySelector<HTMLElement>('.ui-select-indicator')!
  await vi.waitFor(() => {
    const active = document.querySelector<HTMLElement>('[role="option"][data-active]')!
    const top = active.getBoundingClientRect().top
    expect(indicator.getBoundingClientRect().top).toBeCloseTo(top, 0)
  })
})
