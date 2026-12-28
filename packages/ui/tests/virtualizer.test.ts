import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import VirtualizerFixture from './fixtures/VirtualizerFixture.vue'
import { nextTick, shallowRef, createApp } from 'vue'
import { userEvent, server } from 'vitest/browser'
import Select from '../src/components/Select/Select.vue'
import VirtualizerOptionsFixture from './fixtures/VirtualizerOptionsFixture.vue'
import { tab } from './utils/keys'
import { inBatches } from '../src/composables/listScroll'

const frame = () => new Promise(requestAnimationFrame)

function fireScroll(container: HTMLElement, top: number) {
  container.scrollTop = top
  container.dispatchEvent(new Event('scroll'))
}

test('renders only the visible window + overscan for a 10k count, not every row', async () => {
  const screen = await render(VirtualizerFixture, { props: { count: 10000 } })
  await expect.element(screen.getByTestId('rendered-count')).toBeInTheDocument()

  const rendered = Number(screen.getByTestId('rendered-count').element().textContent)
  // container is 200px tall / 40px rows = 5 visible + 8 overscan each side ≈ 21
  expect(rendered).toBeGreaterThan(0)
  expect(rendered).toBeLessThan(40)
})

test('scrolling updates the rendered window to the new position', async () => {
  const screen = await render(VirtualizerFixture, { props: { count: 10000 } })
  await expect.element(screen.getByTestId('rendered-indices')).toBeInTheDocument()

  const before = screen.getByTestId('rendered-indices').element().textContent
  const container = screen.getByTestId('container').element() as HTMLElement
  fireScroll(container, 4000)

  await vi.waitFor(() => {
    const after = screen.getByTestId('rendered-indices').element().textContent
    expect(after).not.toBe(before)
  })
  const indices = screen
    .getByTestId('rendered-indices')
    .element()
    .textContent!.split(',')
    .map(Number)
  // Scrolled to 4000px / 40px-per-row = row 100 should now be in the window.
  expect(indices).toContain(100)
})

test('scrolling within the same window keeps the same items, so lists do not re-render per pixel', async () => {
  const screen = await render(VirtualizerFixture, { props: { count: 10000 } })
  await expect.element(screen.getByTestId('rendered-indices')).toBeInTheDocument()
  const container = screen.getByTestId('container').element() as HTMLElement
  const updates = () => screen.getByTestId('items-updates').element().textContent
  await vi.waitFor(() => expect(container.querySelector('[data-virtual-index]')).not.toBeNull())
  const before = updates()

  // 40px rows: the first visible row stays 0 for every one of these.
  for (let top = 1; top <= 10; top++) fireScroll(container, top)
  await new Promise((resolve) => requestAnimationFrame(resolve))
  expect(updates()).toBe(before)

  fireScroll(container, 4000)
  await vi.waitFor(() => expect(updates()).not.toBe(before))
})

test('reach-end fires once near the bottom, then re-arms only once count grows', async () => {
  // An 8-row list at 40px/row = 320px total: the 200px viewport's visible
  // rows (5) + 2 overscan already cover every row up to the last index, so
  // reach-end should fire immediately on mount without any scrolling.
  const screen = await render(VirtualizerFixture, {
    props: { count: 8, rowHeight: 40, overscan: 2 },
  })
  const container = screen.getByTestId('container').element() as HTMLElement

  await vi.waitFor(() => {
    expect(screen.getByTestId('reach-end-count').element().textContent).toBe('1')
  })

  // Scrolling further while count is unchanged must not refire it.
  fireScroll(container, 100)
  fireScroll(container, 0)
  fireScroll(container, 100)
  expect(screen.getByTestId('reach-end-count').element().textContent).toBe('1')

  // Growing the count re-arms it exactly once.
  await screen.rerender({ count: 10, rowHeight: 40, overscan: 2 })
  await vi.waitFor(() => {
    expect(screen.getByTestId('reach-end-count').element().textContent).toBe('2')
  })
})

test('omitting itemSize estimates 36px then corrects to the measured first row size', async () => {
  const screen = await render(VirtualizerFixture, { props: { count: 100, rowHeight: 40 } })
  await vi.waitFor(() => {
    expect(screen.getByTestId('measured-size').element().textContent).toBe('40')
  })
})

test('dynamic mode: row offsets accumulate real per-row heights, not a uniform assumption', async () => {
  // variableHeight(i) = 40 + (i % 3) * 20 -> 40, 60, 80, 40, 60, 80, ...
  const screen = await render(VirtualizerFixture, { props: { count: 10, dynamic: true } })
  await expect.element(screen.getByTestId('row-4')).toBeInTheDocument()

  // Rows are placed with `top` (translate stays free for a row's own motion).
  const rowTop = (testId: string) =>
    Number.parseFloat((screen.getByTestId(testId).element() as HTMLElement).style.top)

  // Each row's own :ref measurement lands over a few render passes — wait
  // for every row to settle at its real cumulative offset, not just mount.
  await vi.waitFor(() => {
    expect(rowTop('row-4')).toBe(220)
  })
  expect(rowTop('row-0')).toBe(0)
  expect(rowTop('row-1')).toBe(40) // after row 0 (40px)
  expect(rowTop('row-2')).toBe(100) // after rows 0+1 (40+60)
  expect(rowTop('row-3')).toBe(180) // after rows 0+1+2 (40+60+80)
})

test('dynamic mode still windows a large count instead of rendering every row', async () => {
  const screen = await render(VirtualizerFixture, { props: { count: 10000, dynamic: true } })
  await expect.element(screen.getByTestId('rendered-count')).toBeInTheDocument()
  const rendered = Number(screen.getByTestId('rendered-count').element().textContent)
  expect(rendered).toBeGreaterThan(0)
  expect(rendered).toBeLessThan(40)
})

test('dynamic mode: reach-start fires once near the top, re-arms only once count grows', async () => {
  const screen = await render(VirtualizerFixture, {
    props: { count: 8, dynamic: true, overscan: 2 },
  })
  const container = screen.getByTestId('container').element() as HTMLElement

  // Mounts scrolled to the top by default, so reach-start fires immediately —
  // same "fires whenever the condition already holds" contract as reach-end.
  await vi.waitFor(() => {
    expect(screen.getByTestId('reach-start-count').element().textContent).toBe('1')
  })

  fireScroll(container, 50)
  fireScroll(container, 0)
  expect(screen.getByTestId('reach-start-count').element().textContent).toBe('1')

  await screen.rerender({ count: 10, dynamic: true, overscan: 2 })
  await vi.waitFor(() => {
    expect(screen.getByTestId('reach-start-count').element().textContent).toBe('2')
  })
})

test('scrollToIndex minimally scrolls a nearest-aligned row into view', async () => {
  const screen = await render(VirtualizerFixture, { props: { count: 10000 } })
  await expect.element(screen.getByTestId('container')).toBeInTheDocument()
  const container = screen.getByTestId('container').element() as HTMLElement
  expect(container.scrollTop).toBe(0)

  // Row 2 is already visible in a 200px/40px viewport — 'nearest' must not move it.
  await screen.getByTestId('scroll-to-2').click()
  expect(container.scrollTop).toBe(0)

  // Row 50 is far below the fold — 'nearest' scrolls just enough to reveal it.
  await screen.getByTestId('scroll-to-50').click()
  await vi.waitFor(() => expect(container.scrollTop).toBeGreaterThan(0))
  const rowEnd = 51 * 40
  expect(container.scrollTop).toBe(rowEnd - 200)
})

test('useVirtualizer: with getKey, measured heights stay with their rows when rows are prepended', async () => {
  const { useVirtualizer } = await import('../src/composables/useVirtualizer')
  const { effectScope } = await import('vue')
  const container = shallowRef<HTMLElement | null>(document.createElement('div'))
  const keys = shallowRef(['a', 'b'])
  const scope = effectScope()
  const v = scope.run(() =>
    useVirtualizer({
      containerEl: container,
      count: () => keys.value.length,
      dynamic: true,
      estimateSize: 40,
      getKey: (i) => keys.value[i]!,
    }),
  )!
  const tall = document.createElement('div')
  tall.style.blockSize = '100px'
  document.body.append(tall)
  v.measureRow(0, tall)
  await vi.waitFor(() => expect(v.totalSize.value).toBe(140))
  // An older row arrives above: 'a' keeps its 100px, the newcomer takes the estimate.
  keys.value = ['z', 'a', 'b']
  await nextTick()
  expect(v.totalSize.value).toBe(180)
  scope.stop()
  tall.remove()
})

const indices = (screen: { getByTestId: (id: string) => { element: () => Element } }) =>
  screen.getByTestId('rendered-indices').element().textContent!.split(',').map(Number)

function scrollTo(container: HTMLElement, top: number) {
  container.scrollTop = top
  container.dispatchEvent(new Event('scroll'))
}

test('scrollMargin: the window and scrollToIndex count the content above the list', async () => {
  const screen = await render(VirtualizerOptionsFixture, {
    props: { header: 400, scrollMargin: 400 },
  })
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
  const screen = await render(VirtualizerOptionsFixture, {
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
  const screen = await render(VirtualizerOptionsFixture, { props: { keepFocused: true } })
  const container = screen.getByTestId('container').element() as HTMLElement
  await vi.waitFor(() => expect(container.querySelector('[data-virtual-index="2"]')).not.toBeNull())
  const button = screen.getByTestId('button-2').element() as HTMLElement
  button.focus({ preventScroll: true })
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

test('keepFocused: false, the window is the window', async () => {
  const screen = await render(VirtualizerOptionsFixture, { props: { keepFocused: false } })
  const container = screen.getByTestId('container').element() as HTMLElement
  await vi.waitFor(() => expect(container.querySelector('[data-virtual-index="2"]')).not.toBeNull())
  ;(screen.getByTestId('button-2').element() as HTMLElement).focus()
  scrollTo(container, 4000)
  await vi.waitFor(() => expect(indices(screen)).toContain(100))
  expect(indices(screen)).not.toContain(2)
})

// In Firefox the scrolling box is itself a Tab stop.

test.skipIf(server.browser === 'firefox')(
  'keepFocused: Shift+Tab into the list from below reaches the real last row',
  async () => {
    const screen = await render(VirtualizerOptionsFixture, { props: { keepFocused: true } })
    const container = screen.getByTestId('container').element() as HTMLElement
    await vi.waitFor(() => expect(container.querySelector('[data-virtual-index]')).not.toBeNull())
    ;(screen.getByTestId('after').element() as HTMLElement).focus()
    await tab({ shift: true })
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(screen.getByTestId('button-999').element()),
    )
    // Tab back out and in from above reaches the first row again.
    ;(screen.getByTestId('before').element() as HTMLElement).focus()
    await tab()
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(screen.getByTestId('button-0').element()),
    )
  },
)

test('a container that arrives after the first render keeps the size read at mount', async () => {
  const host = document.body.appendChild(document.createElement('div'))
  const app = createApp(VirtualizerOptionsFixture)
  app.mount(host)
  // The first frame, before any resize report: the window already fits the 200px box.
  await frame()
  expect(host.querySelectorAll('[data-virtual-index]').length).toBe(inBatches(0, 14, 10000).end)
  app.unmount()
  host.remove()
})

test('a container handed over well after mount sizes the window on arrival', async () => {
  const screen = await render(VirtualizerOptionsFixture, { props: { ready: false } })
  for (let i = 0; i < 3; i++) await frame()
  await screen.rerender({ ready: true })
  // In the same tick, before a layout pass could report its size.
  await nextTick()
  expect(indices(screen)).toHaveLength(inBatches(0, 14, 10000).end)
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

test('useVirtualizer: without containerEl, the box around listEl that scrolls is used', async () => {
  const { useVirtualizer } = await import('../src/composables/useVirtualizer')
  const { effectScope } = await import('vue')
  const box = document.createElement('div')
  box.style.cssText = 'overflow-y: auto; block-size: 200px'
  const plain = document.createElement('section')
  const list = document.createElement('div')
  list.style.blockSize = '40000px'
  plain.append(list)
  box.append(plain)
  document.body.append(box)
  const scope = effectScope()
  const v = scope.run(() =>
    useVirtualizer({ listEl: shallowRef(list), count: 1000, estimateSize: 40 }),
  )!
  await vi.waitFor(() => expect(v.items.value.length).toBeLessThan(40))
  scrollTo(box, 4000)
  await vi.waitFor(() => expect(v.items.value[0]!.index).toBeGreaterThan(50))
  scope.stop()
  box.remove()
})
