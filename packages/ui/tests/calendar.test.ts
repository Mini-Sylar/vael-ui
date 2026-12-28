import '../src/style.css'
import { h, ref } from 'vue'
import { userEvent } from 'vitest/browser'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import CalendarFixture from './fixtures/CalendarFixture.vue'
import Calendar from '../src/components/Calendar/Calendar.vue'
import Sortable from '../src/components/Sortable/Sortable.vue'
import { clickAndFocus } from './utils/keys'

// June 2024 is a fixed, hand-verifiable month: June 1 falls on a Saturday, so
// the grid's leading week pulls in May 26-31 — a good known-boundary case.
const JUNE_15_2024 = new Date(2024, 5, 15)

function cellByIso(iso: string): HTMLElement | undefined {
  return document.querySelector<HTMLElement>(`[data-date="${iso}"]`) ?? undefined
}

test('renders the correct month grid for a known month, including real leading days from the prior month', async () => {
  // Pinned explicitly: this test is about leading/trailing-day rendering, not about
  // which day the week starts on, so it shouldn't depend on the ambient default.
  const screen = await render(CalendarFixture, {
    props: { initialValue: JUNE_15_2024, firstDayOfWeek: 0 },
  })
  await expect
    .element(screen.container.querySelector<HTMLElement>('.ui-calendar-label')!)
    .toHaveTextContent('June 2024')
  expect(cellByIso('2024-06-01')).toBeDefined()
  expect(cellByIso('2024-06-30')).toBeDefined()
  // June 1 2024 is a Saturday — the grid pads with May's real tail days.
  const leading = cellByIso('2024-05-26')
  expect(leading).toBeDefined()
  expect(leading!.classList.contains('ui-calendar-cell--outside')).toBe(true)
})

test('first-day-of-week falls back to Monday, not Sunday, when the engine has no week info', async () => {
  // An engine with neither getWeekInfo() nor the older weekInfo getter. en-US would be
  // Sunday-first with real support; the fallback must still be Monday.
  const OriginalLocale = Intl.Locale
  class LocaleWithoutWeekInfo extends OriginalLocale {}
  Object.defineProperty(LocaleWithoutWeekInfo.prototype, 'weekInfo', {
    get: () => undefined,
    configurable: true,
  })
  Object.defineProperty(LocaleWithoutWeekInfo.prototype, 'getWeekInfo', {
    value: undefined,
    configurable: true,
  })
  // @ts-expect-error -- test-only stub of a built-in for a single assertion
  Intl.Locale = LocaleWithoutWeekInfo

  try {
    const screen = await render(CalendarFixture, {
      props: { initialValue: JUNE_15_2024, locale: 'en-US' },
    })
    const firstWeekday = screen.container.querySelector<HTMLElement>('.ui-calendar-weekday')!
    await expect.element(firstWeekday).toHaveTextContent('Mon')
  } finally {
    // @ts-expect-error -- restoring the test-only stub above
    Intl.Locale = OriginalLocale
  }
})

test('next/previous month navigation updates the header and the rendered grid', async () => {
  const screen = await render(CalendarFixture, { props: { initialValue: JUNE_15_2024 } })
  const [prevButton, nextButton] = Array.from(
    screen.container.querySelectorAll<HTMLElement>('.ui-calendar-nav'),
  )

  await userEvent.click(nextButton!)
  await vi.waitFor(() => {
    expect(screen.container.querySelector('.ui-calendar-label')).toHaveTextContent('July 2024')
  })
  expect(cellByIso('2024-07-15')).toBeDefined()

  await userEvent.click(prevButton!)
  await vi.waitFor(() => {
    expect(screen.container.querySelector('.ui-calendar-label')).toHaveTextContent('June 2024')
  })
})

test('a shorter next month animates the body height instead of snapping', async () => {
  // Sunday-first: August 2015 spans 6 rows, September 2015 only 5.
  const screen = await render(CalendarFixture, {
    props: { initialValue: new Date(2015, 7, 15), firstDayOfWeek: 0 },
  })
  const body = screen.container.querySelector<HTMLElement>('.ui-calendar-body')!
  const before = body.getBoundingClientRect().height
  const nextButton = screen.container.querySelectorAll<HTMLElement>('.ui-calendar-nav')[1]!

  await userEvent.click(nextButton)
  await vi.waitFor(() => {
    expect(screen.container.querySelector('.ui-calendar-label')).toHaveTextContent('September 2015')
  })
  // Mid-flight: the body is locked to an explicit px height, not "auto" —
  // that's what makes the change a transition instead of an instant snap.
  await vi.waitFor(() => expect(body.style.blockSize).not.toBe(''))

  // It lets go once the height has animated; the room is for a busy run, not the animation's length.
  await vi.waitFor(
    () => {
      expect(body.style.blockSize).toBe('')
    },
    { timeout: 3000 },
  )
  const after = body.getBoundingClientRect().height
  expect(after).toBeLessThan(before)
})

test('clicking a date selects it', async () => {
  const screen = await render(CalendarFixture, { props: { initialValue: JUNE_15_2024 } })
  await userEvent.click(cellByIso('2024-06-20')!)
  await expect.element(screen.getByTestId('model')).toMatchTextContent('Jun 20 2024')
})

test('min/max bounds disable out-of-range days and block their selection', async () => {
  const screen = await render(CalendarFixture, {
    props: {
      initialValue: JUNE_15_2024,
      minDate: new Date(2024, 5, 10),
      maxDate: new Date(2024, 5, 20),
    },
  })
  // aria-disabled counts as "not enabled" for Playwright's own actionability
  // check (same as a native `disabled` attribute) — force dispatches the
  // click anyway so this asserts the component's OWN guard rejects it,
  // matching the established pattern in tree-select.test.ts's disabled-leaf
  // checkbox test. The fixture seeds `model` with `initialValue` (Jun 15,
  // not null), so a correctly-rejected click leaves it AT that seeded value,
  // not reset to null.
  const early = cellByIso('2024-06-05')!
  expect(early.getAttribute('aria-disabled')).toBe('true')
  await userEvent.click(early, { force: true })
  await expect.element(screen.getByTestId('model')).toMatchTextContent('Jun 15 2024')

  const late = cellByIso('2024-06-25')!
  expect(late.getAttribute('aria-disabled')).toBe('true')
  await userEvent.click(late, { force: true })
  await expect.element(screen.getByTestId('model')).toMatchTextContent('Jun 15 2024')

  expect(cellByIso('2024-06-15')!.getAttribute('aria-disabled')).toBeNull()
})

test('prev/next are aria-disabled (and inert) when the whole target month lies outside min/max, at every drill level', async () => {
  const screen = await render(CalendarFixture, {
    props: {
      initialValue: JUNE_15_2024,
      minDate: new Date(2024, 5, 10),
      maxDate: new Date(2024, 6, 3),
    },
  })
  const [prev, next] = Array.from(
    screen.container.querySelectorAll<HTMLElement>('.ui-calendar-nav'),
  )
  const label = () => screen.container.querySelector('.ui-calendar-label')!
  expect(prev!.getAttribute('aria-disabled')).toBe('true')
  // July still holds in-range days (Jul 1-3).
  expect(next!.getAttribute('aria-disabled')).toBeNull()

  await userEvent.click(prev!, { force: true })
  expect(label()).toHaveTextContent('June 2024')

  await clickAndFocus(next!)
  await vi.waitFor(() => expect(label()).toHaveTextContent('July 2024'))
  expect(next!.getAttribute('aria-disabled')).toBe('true')
  expect(prev!.getAttribute('aria-disabled')).toBeNull()
  // Focus isn't dropped when the button it's on becomes disabled.
  expect(document.activeElement).toBe(next)
  await userEvent.click(next!, { force: true })
  expect(label()).toHaveTextContent('July 2024')

  // Month grid: 2023 and 2025 are wholly out of range.
  await userEvent.click(label())
  await vi.waitFor(() => expect(label()).toHaveTextContent('2024'))
  expect(prev!.getAttribute('aria-disabled')).toBe('true')
  expect(next!.getAttribute('aria-disabled')).toBe('true')
})

test('the month and year grids keep the day view height, so drilling up does not jump', async () => {
  const screen = await render(CalendarFixture, { props: { initialValue: JUNE_15_2024 } })
  const body = screen.container.querySelector<HTMLElement>('.ui-calendar-body')!
  const dayHeight = body.getBoundingClientRect().height
  const dayWidth = body.getBoundingClientRect().width
  const label = screen.container.querySelector<HTMLElement>('.ui-calendar-label')!

  await userEvent.click(label)
  await vi.waitFor(() =>
    expect(screen.container.querySelector('.ui-calendar-month-grid')).not.toBeNull(),
  )
  await vi.waitFor(() => expect(body.style.blockSize).toBe(''), { timeout: 1000 })
  expect(Math.abs(body.getBoundingClientRect().height - dayHeight)).toBeLessThan(1)

  await userEvent.click(label)
  await vi.waitFor(() =>
    expect(screen.container.querySelector('.ui-calendar-year-grid')).not.toBeNull(),
  )
  await vi.waitFor(() => expect(body.style.blockSize).toBe(''), { timeout: 1000 })
  expect(Math.abs(body.getBoundingClientRect().height - dayHeight)).toBeLessThan(1)
  expect(Math.abs(body.getBoundingClientRect().width - dayWidth)).toBeLessThan(1)
})

test('disabledDates blocks a specific date, given as either a list or a predicate', async () => {
  const listScreen = await render(CalendarFixture, {
    props: { initialValue: JUNE_15_2024, disabledDates: [new Date(2024, 5, 12)] },
  })
  const listCell = cellByIso('2024-06-12')!
  expect(listCell.getAttribute('aria-disabled')).toBe('true')
  await userEvent.click(listCell, { force: true })
  await expect.element(listScreen.getByTestId('model')).toMatchTextContent('Jun 15 2024')
  await listScreen.unmount()

  const predicateScreen = await render(CalendarFixture, {
    props: { initialValue: JUNE_15_2024, disabledDates: (date: Date) => date.getDay() === 0 },
  })
  const sundayCell = cellByIso('2024-06-16')!
  expect(sundayCell.getAttribute('aria-disabled')).toBe('true')
  await userEvent.click(sundayCell, { force: true })
  await expect.element(predicateScreen.getByTestId('model')).toMatchTextContent('Jun 15 2024')
})

test("clicking a disabled day from the next or previous month doesn't move to that month", async () => {
  const screen = await render(CalendarFixture, {
    props: {
      initialValue: JUNE_15_2024,
      firstDayOfWeek: 0,
      disabledDates: [new Date(2024, 4, 31)],
    },
  })
  const label = screen.container.querySelector<HTMLElement>('.ui-calendar-label')!
  const may31 = cellByIso('2024-05-31')!
  expect(may31.classList.contains('ui-calendar-cell--outside')).toBe(true)
  expect(may31.getAttribute('aria-disabled')).toBe('true')
  await userEvent.click(may31, { force: true })
  await new Promise((resolve) => setTimeout(resolve, 100))
  expect(label.textContent).toContain('June 2024')
  await expect.element(screen.getByTestId('model')).toMatchTextContent('Jun 15 2024')

  // An enabled adjacent-month day still moves there.
  await userEvent.click(cellByIso('2024-05-30')!, { force: true })
  await expect.element(label).toHaveTextContent('May 2024')
})

test('keyboard navigation: Left/Right/Up/Down move focus by day, Enter selects the focused day', async () => {
  const screen = await render(CalendarFixture, { props: { initialValue: JUNE_15_2024 } })
  const start = cellByIso('2024-06-15')!
  expect(start.tabIndex).toBe(0)
  start.focus()
  expect(document.activeElement).toBe(start)

  await userEvent.keyboard('{ArrowRight}')
  await vi.waitFor(() =>
    expect(document.activeElement?.getAttribute('data-date')).toBe('2024-06-16'),
  )

  await userEvent.keyboard('{ArrowDown}')
  await vi.waitFor(() =>
    expect(document.activeElement?.getAttribute('data-date')).toBe('2024-06-23'),
  )

  await userEvent.keyboard('{ArrowLeft}')
  await vi.waitFor(() =>
    expect(document.activeElement?.getAttribute('data-date')).toBe('2024-06-22'),
  )

  await userEvent.keyboard('{ArrowUp}')
  await vi.waitFor(() =>
    expect(document.activeElement?.getAttribute('data-date')).toBe('2024-06-15'),
  )

  await userEvent.keyboard('{Enter}')
  await expect.element(screen.getByTestId('model')).toMatchTextContent('Jun 15 2024')
})

test('PageDown/PageUp move the focused day — and the displayed month — by one month', async () => {
  const screen = await render(CalendarFixture, { props: { initialValue: JUNE_15_2024 } })
  cellByIso('2024-06-15')!.focus()

  await userEvent.keyboard('{PageDown}')
  await vi.waitFor(() => {
    expect(screen.container.querySelector('.ui-calendar-label')).toHaveTextContent('July 2024')
  })
  await vi.waitFor(() =>
    expect(document.activeElement?.getAttribute('data-date')).toBe('2024-07-15'),
  )

  await userEvent.keyboard('{PageUp}')
  await vi.waitFor(() => {
    expect(screen.container.querySelector('.ui-calendar-label')).toHaveTextContent('June 2024')
  })
})

test("#day slot replaces a cell's content and receives the right per-day flags, without touching its click/aria wiring", async () => {
  await render(Calendar, {
    props: { modelValue: new Date(2024, 5, 15), firstDayOfWeek: 0 },
    slots: {
      day: (props: {
        date: Date
        isCurrentMonth: boolean
        isToday: boolean
        isSelected: boolean
        isDisabled: boolean
      }) =>
        h(
          'span',
          {
            'data-testid': 'day-slot',
            'data-current': String(props.isCurrentMonth),
            'data-selected': String(props.isSelected),
          },
          `${props.date.getDate()}!`,
        ),
    },
  })

  const selectedCell = cellByIso('2024-06-15')!
  // The slot's own content rendered inside the cell...
  expect(selectedCell.textContent).toContain('15!')
  // ...and the scoped props it received matched this cell's real state.
  const slotEl = selectedCell.querySelector<HTMLElement>('[data-testid="day-slot"]')!
  expect(slotEl.dataset.current).toBe('true')
  expect(slotEl.dataset.selected).toBe('true')
  // A leading day from the prior month is real content, but not the current month.
  const leadingSlotEl = cellByIso('2024-05-26')!.querySelector<HTMLElement>(
    '[data-testid="day-slot"]',
  )!
  expect(leadingSlotEl.dataset.current).toBe('false')

  // Cell wiring (click-to-select, aria) is untouched by the slot replacing its content.
  await userEvent.click(cellByIso('2024-06-20')!)
  await vi.waitFor(() =>
    expect(cellByIso('2024-06-20')!.getAttribute('aria-selected')).toBe('true'),
  )
})

test('#day slot content joins the cell name, after the full date', async () => {
  const screen = await render(Calendar, {
    props: { modelValue: new Date(2024, 5, 15), firstDayOfWeek: 0 },
    slots: {
      day: (props: { date: Date }) => [
        h('span', String(props.date.getDate())),
        h('small', `$${100 + props.date.getDate()}`),
      ],
    },
  })
  // A price in the cell must be read out too, so the slot can't hide behind an aria-label.
  const cell = screen.getByRole('gridcell', { name: 'Thursday, June 20, 2024 20 $120' })
  await expect.element(cell).toBeInTheDocument()
  expect(cell.element().hasAttribute('aria-label')).toBe(false)
})

test('Calendar: a click on a control inside a day is its own; planner cells are boxes that share the width', async () => {
  const picked = vi.fn()
  const chip = vi.fn()
  const screen = await render(() =>
    h(
      Calendar as never,
      { modelValue: new Date(2024, 5, 15), firstDayOfWeek: 0, planner: true, onChange: picked },
      {
        day: ({ date }: { date: Date }) => [
          h('span', String(date.getDate())),
          h('button', { type: 'button', class: 'chip', onClick: chip }, 'Task'),
        ],
      },
    ),
  )
  const root = screen.container.querySelector<HTMLElement>('.ui-calendar-root')!
  expect(root).toHaveClass('ui-calendar-root--planner')
  const cell = document.querySelector<HTMLElement>('[data-date="2024-06-10"]')!
  expect(getComputedStyle(cell).aspectRatio).toBe('auto')
  await userEvent.click(cell.querySelector('.chip')!)
  expect(chip).toHaveBeenCalledTimes(1)
  expect(picked).not.toHaveBeenCalled()
  expect(cell.getAttribute('aria-selected')).toBeNull()
  // Arrow keys typed into the chip stay with it.
  cell.querySelector<HTMLElement>('.chip')!.focus()
  await userEvent.keyboard('{ArrowRight}')
  expect(document.activeElement).toBe(cell.querySelector('.chip'))
})

test('Calendar planner: a task drags from one day to another through a Sortable in each day', async () => {
  const { useSortableGroup } = await import('../src/composables/useSortableGroup')
  const tasks = ref<Record<string, { value: string; label: string }[]>>({
    '2024-06-10': [{ value: 't1', label: 'Ship' }],
    '2024-06-12': [{ value: 't2', label: 'Review' }],
  })
  const iso = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const board = useSortableGroup({
    onTransfer: (value, from, to) => {
      const source = tasks.value[from.groupId as string]!
      const [task] = source.splice(
        source.findIndex((t) => t.value === value),
        1,
      )
      ;(tasks.value[to.groupId as string] ??= []).splice(to.index, 0, task!)
    },
  })
  const screen = await render(() =>
    h(
      'div',
      { style: 'inline-size: 900px' },
      h(
        Calendar as never,
        { modelValue: new Date(2024, 5, 15), firstDayOfWeek: 0, planner: true },
        {
          day: ({ date }: { date: Date }) => [
            h('span', String(date.getDate())),
            h(Sortable as never, {
              items: tasks.value[iso(date)] ?? [],
              group: board,
              groupId: iso(date),
              handle: 'item',
              variant: 'plain',
              motion: false,
              style: 'min-block-size: 24px',
            }),
          ],
        },
      ),
    ),
  )
  const card = await vi.waitFor(() =>
    screen.container.querySelector<HTMLElement>('[data-date="2024-06-10"] .ui-sortable-item')!,
  )
  const target = screen.container
    .querySelector<HTMLElement>('[data-date="2024-06-11"] .ui-sortable')!
    .getBoundingClientRect()
  const from = card.getBoundingClientRect()
  const x0 = from.left + from.width / 2
  const y0 = from.top + from.height / 2
  card.dispatchEvent(
    new PointerEvent('pointerdown', {
      bubbles: true,
      pointerId: 31,
      button: 0,
      clientX: x0,
      clientY: y0,
    }),
  )
  for (const [x, y] of [
    [x0 + 20, y0],
    [target.left + target.width / 2, target.top + 4],
  ])
    window.dispatchEvent(
      new PointerEvent('pointermove', { bubbles: true, pointerId: 31, clientX: x, clientY: y }),
    )
  window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 31 }))
  await vi.waitFor(() => expect(tasks.value['2024-06-11']?.map((t) => t.value)).toEqual(['t1']))
  expect(tasks.value['2024-06-10']).toEqual([])
})

test('Calendar: a control by its ARIA role inside a day (a Select’s combobox) keeps its click', async () => {
  const picked = vi.fn()
  const screen = await render(() =>
    h(
      Calendar as never,
      { modelValue: new Date(2024, 5, 15), firstDayOfWeek: 0, planner: true, onChange: picked },
      {
        day: ({ date }: { date: Date }) => [
          h('span', String(date.getDate())),
          h(
            'div',
            { role: 'combobox', tabindex: 0, class: 'who', 'aria-expanded': 'false' },
            'Assign',
          ),
        ],
      },
    ),
  )
  try {
    const cell = document.querySelector<HTMLElement>('[data-date="2024-06-10"]')!
    await userEvent.click(cell.querySelector('.who')!)
    expect(picked).not.toHaveBeenCalled()
    expect(cell.getAttribute('aria-selected')).toBeNull()
  } finally {
    await screen.unmount()
  }
})
