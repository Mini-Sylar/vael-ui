import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { expect, onTestFinished, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { nextTick } from 'vue'
import Pagination from '../src/components/Pagination/Pagination.vue'
import PaginationFixture from './fixtures/PaginationFixture.vue'

function pageButtons(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>('.ui-pagination-page-button'))
}
function navButtons(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>('.ui-pagination-nav-button'))
}

test('clicking a page-number button navigates to that page', async () => {
  const screen = await render(PaginationFixture, { props: { total: 50, pageSize: 10 } })
  const buttons = pageButtons(screen.container)
  const page3 = buttons.find((b) => b.textContent?.trim() === '3')!
  await userEvent.click(page3)
  await expect.element(screen.getByTestId('page')).toHaveTextContent('3')
})

test('the sliding indicator tracks the active page button, including after navigation', async () => {
  const screen = await render(PaginationFixture, { props: { total: 50, pageSize: 10 } })
  const indicator = screen.container.querySelector<HTMLElement>('.ui-pagination-indicator')!
  const activeButton = () => screen.container.querySelector<HTMLElement>('[aria-current="page"]')!

  await vi.waitFor(() => {
    const ib = indicator.getBoundingClientRect()
    const ab = activeButton().getBoundingClientRect()
    expect(Math.abs(ib.left - ab.left)).toBeLessThan(1)
    expect(Math.abs(ib.width - ab.width)).toBeLessThan(1)
  })

  const page3 = pageButtons(screen.container).find((b) => b.textContent?.trim() === '3')!
  await userEvent.click(page3)
  await vi.waitFor(() => {
    const ib = indicator.getBoundingClientRect()
    const ab = activeButton().getBoundingClientRect()
    expect(Math.abs(ib.left - ab.left)).toBeLessThan(1)
    expect(Math.abs(ib.width - ab.width)).toBeLessThan(1)
  })
})

test('the contrast labels are clipped to the indicator, and are not real controls', async () => {
  const screen = await render(PaginationFixture, { props: { total: 50, pageSize: 10 } })
  const indicator = screen.container.querySelector<HTMLElement>('.ui-pagination-indicator')!
  const labels = screen.container.querySelector<HTMLElement>('.ui-pagination-indicator-labels')!
  expect(labels.hasAttribute('inert')).toBe(true)
  expect(labels.getAttribute('aria-hidden')).toBe('true')
  expect(labels.querySelector('.ui-pagination-page-button')).toBeNull()

  const page3 = pageButtons(screen.container).find((b) => b.textContent?.trim() === '3')!
  await userEvent.click(page3)
  await vi.waitFor(() => {
    const left = parseFloat(indicator.style.insetInlineStart)
    expect(labels.style.clipPath).toContain(`${left}px round`)
  })
})

test('prev/first are disabled on page 1, next/last are disabled on the last page', async () => {
  const screen = await render(PaginationFixture, { props: { total: 50, pageSize: 10 } })
  const [first, prev, next, last] = navButtons(screen.container)
  expect(first!.getAttribute('aria-disabled')).toBe('true')
  expect(prev!.getAttribute('aria-disabled')).toBe('true')
  expect(next!.hasAttribute('aria-disabled')).toBe(false)
  expect(last!.hasAttribute('aria-disabled')).toBe(false)

  await userEvent.click(last!)
  await expect.element(screen.getByTestId('page')).toHaveTextContent('5')
  await vi.waitFor(() => {
    const [first2, prev2, next2, last2] = navButtons(screen.container)
    expect(first2!.hasAttribute('aria-disabled')).toBe(false)
    expect(prev2!.hasAttribute('aria-disabled')).toBe(false)
    expect(next2!.getAttribute('aria-disabled')).toBe('true')
    expect(last2!.getAttribute('aria-disabled')).toBe('true')
  })
})

test('next/prev/first step relative to the current page', async () => {
  const screen = await render(PaginationFixture, { props: { total: 50, pageSize: 10 } })
  const [, , next] = navButtons(screen.container)
  await userEvent.click(next!)
  await expect.element(screen.getByTestId('page')).toHaveTextContent('2')
  await userEvent.click(next!)
  await expect.element(screen.getByTestId('page')).toHaveTextContent('3')

  const [first, prev] = navButtons(screen.container)
  await userEvent.click(prev!)
  await expect.element(screen.getByTestId('page')).toHaveTextContent('2')
  await userEvent.click(first!)
  await expect.element(screen.getByTestId('page')).toHaveTextContent('1')
})

test('ellipsis collapsing shows 1 … n-1 n [current] n+1 n+2 … last with a realistic 20-page total', async () => {
  // total 200 / pageSize 10 = 20 pages; siblingCount 2 reproduces the exact
  // "1 … 4 5 [6] 7 8 … 20" example this feature was speced against.
  const screen = await render(PaginationFixture, {
    props: { total: 200, pageSize: 10, initialPage: 6, siblingCount: 2 },
  })
  const items = Array.from(
    screen.container.querySelectorAll<HTMLElement>(
      '.ui-pagination-page-button, .ui-pagination-ellipsis',
    ),
  ).map((el) => el.textContent?.trim())
  expect(items).toEqual(['1', '…', '4', '5', '6', '7', '8', '…', '20'])
})

test('a small total that fits within the visible slot count renders a plain 1..N range with no ellipsis', async () => {
  const screen = await render(PaginationFixture, { props: { total: 30, pageSize: 10 } })
  const items = pageButtons(screen.container).map((el) => el.textContent?.trim())
  expect(items).toEqual(['1', '2', '3'])
  expect(screen.container.querySelector('.ui-pagination-ellipsis')).toBeNull()
})

test('the active page button carries aria-current="page" and no other button does', async () => {
  const screen = await render(PaginationFixture, {
    props: { total: 50, pageSize: 10, initialPage: 2 },
  })
  const buttons = pageButtons(screen.container)
  const current = buttons.find((b) => b.getAttribute('aria-current') === 'page')
  expect(current?.textContent?.trim()).toBe('2')
  expect(buttons.filter((b) => b.getAttribute('aria-current') === 'page').length).toBe(1)
})

test('changing the page size via the Select resets to page 1 and emits both update events', async () => {
  const screen = await render(PaginationFixture, {
    props: { total: 100, pageSize: 10, initialPage: 4, pageSizeOptions: [10, 25, 50] },
  })
  await expect.element(screen.getByTestId('page')).toHaveTextContent('4')

  const trigger = screen.container.querySelector<HTMLElement>('[role="combobox"]')!
  await userEvent.click(trigger)
  await vi.waitFor(() => expect(document.querySelector('[role="listbox"]')).not.toBeNull())

  const options = Array.from(document.querySelectorAll<HTMLElement>('[role="option"]'))
  const option25 = options.find((o) => o.textContent?.trim() === '25')!
  await userEvent.click(option25)

  await expect.element(screen.getByTestId('page-size')).toHaveTextContent('25')
  await expect.element(screen.getByTestId('page')).toHaveTextContent('1')
  await expect.element(screen.getByTestId('page-size-change-count')).toHaveTextContent('1')
  await expect.element(screen.getByTestId('page-change-count')).toHaveTextContent('1')
})

test('nav landmark carries the Pagination aria-label', async () => {
  const screen = await render(PaginationFixture, { props: { total: 50, pageSize: 10 } })
  const nav = screen.container.querySelector('nav.ui-pagination')!
  expect(nav.getAttribute('aria-label')).toBe('Pagination')
})

test('the list only holds <li> children, and the indicator is presentational', async () => {
  const screen = await render(PaginationFixture, { props: { total: 100 } })
  const list = screen.container.querySelector('.ui-pagination-list')!
  expect(Array.from(list.children).every((child) => child.tagName === 'LI')).toBe(true)
  const indicator = list.querySelector('.ui-pagination-indicator')!
  expect(indicator.getAttribute('role')).toBe('presentation')
  expect(indicator.getAttribute('aria-hidden')).toBe('true')
})

test('the page-size select has an accessible name', async () => {
  const screen = await render(PaginationFixture, {
    props: { total: 100, pageSize: 10, pageSizeOptions: [10, 25, 50] },
  })
  await expect.element(screen.getByRole('combobox', { name: 'Rows per page' })).toBeVisible()
})

test('hovering the current page keeps it clear, so the indicator and its label stay visible', async () => {
  const screen = await render(PaginationFixture)
  const active = screen.container.querySelector<HTMLElement>('[aria-current="page"]')!
  const other = screen.container.querySelector<HTMLElement>(
    '.ui-pagination-page-button:not([aria-current])',
  )!
  const box = (el: HTMLElement) => getComputedStyle(el, '::before').backgroundColor
  // The hover box fades in, so read it once the fade has finished.
  const settled = () => new Promise((resolve) => setTimeout(resolve, 400))
  const hover = screen.container.querySelector<HTMLElement>('.ui-pagination-hover')!
  await userEvent.hover(other)
  await settled()
  // An ordinary page gets the sliding hover highlight, not a box of its own.
  expect(getComputedStyle(hover).opacity).toBe('1')
  expect(hover.getBoundingClientRect().left).toBeCloseTo(other.getBoundingClientRect().left, 0)
  expect(box(other)).toBe('rgba(0, 0, 0, 0)')
  await userEvent.hover(active)
  await settled()
  expect(box(active)).toBe('rgba(0, 0, 0, 0)')
})

test('a ui.button that sets a size keeps every contrast label over its own button', async () => {
  const screen = await render(Pagination, {
    props: { total: 50, pageSize: 10, ui: { button: { style: { minWidth: '3rem' } } } },
  })
  await nextTick()
  const list = screen.container.querySelector('.ui-pagination-list')!
  const labels = [...list.querySelectorAll(':scope > .ui-pagination-indicator-labels > span')]
  const items = [...list.querySelectorAll(':scope > li')].filter(
    (li) => !li.matches('.ui-indicator, .ui-pagination-indicator, .ui-pagination-indicator-labels'),
  )
  expect(labels.length).toBe(items.length)
  labels.forEach((label, i) => {
    const at = label.getBoundingClientRect()
    const own = items[i]!.getBoundingClientRect()
    expect(Math.abs(at.left - own.left), `label ${i}`).toBeLessThan(1)
    expect(Math.abs(at.width - own.width), `label ${i}`).toBeLessThan(1)
  })
})

test('the arrow buttons sit on the same line as the page numbers', async () => {
  // A roomy page line-height used to drop the number buttons below the arrows.
  document.body.style.lineHeight = '1.75'
  onTestFinished(() => void document.body.style.removeProperty('line-height'))
  const screen = await render(Pagination, { props: { total: 50, pageSize: 10 } })
  await nextTick()
  const first = navButtons(screen.container)[0]!.getBoundingClientRect()
  const page = pageButtons(screen.container)[0]!.getBoundingClientRect()
  expect(Math.abs(first.top - page.top)).toBeLessThan(0.5)
  expect(Math.abs(first.bottom - page.bottom)).toBeLessThan(0.5)
})

test('a row too wide for its container shows fewer pages beside the current one, and more once it fits', async () => {
  const host = document.createElement('div')
  host.style.inlineSize = '358px'
  document.body.append(host)
  onTestFinished(() => host.remove())
  const screen = await render(Pagination, {
    props: { total: 200, pageSize: 10, page: 10, siblingCount: 2 },
    container: host,
  })
  const list = screen.container.querySelector<HTMLElement>('.ui-pagination-list')!
  await vi.waitFor(() => expect(list.scrollWidth).toBeLessThanOrEqual(358))
  expect(pageButtons(screen.container).map((b) => b.textContent?.trim())).toEqual([
    '1',
    '9',
    '10',
    '11',
    '20',
  ])

  host.style.inlineSize = '600px'
  await vi.waitFor(() => expect(pageButtons(screen.container)).toHaveLength(7))
})
