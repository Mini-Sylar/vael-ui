import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, nextTick, shallowRef, useTemplateRef } from 'vue'
import { useHoverIndicator } from '../src/composables/useHoverIndicator'
import Collapsible from '../src/components/Collapsible/Collapsible.vue'

const List = defineComponent({
  setup() {
    const list = useTemplateRef<HTMLElement>('list')
    const { style } = useHoverIndicator(list, { itemSelector: '.row' })
    return () =>
      h('div', { ref: 'list', style: 'position: relative; isolation: isolate; width: 200px' }, [
        h('div', { class: 'ui-indicator', style: style.value, 'aria-hidden': 'true' }),
        ...['One', 'Two', 'Three'].map((label) =>
          h('button', { class: 'row', style: 'display: block; width: 100%' }, label),
        ),
      ])
  },
})

const marked = () => document.querySelector('[data-indicated]')?.textContent

const flight = () => document.querySelector<HTMLElement>('.ui-indicator-flight')
const frames = async (n: number) => {
  for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame)
}
// A highlight that can be seen: a list's own, or the copy.
const shows = (el: HTMLElement) => {
  const style = getComputedStyle(el)
  return Number(style.opacity) > 0.02 && style.visibility !== 'hidden'
}
const highlights = () =>
  [...document.querySelectorAll<HTMLElement>('.ui-indicator, .ui-indicator-flight')].filter(shows)
// Records each copy of the highlight as it's added: where it starts, and which lists' own show then.
function watchFlights(...indicators: HTMLElement[]) {
  const seen: { top: number; shown: boolean[] }[] = []
  const observer = new MutationObserver(() => {
    const el = flight()
    if (el && !seen.length)
      seen.push({ top: el.getBoundingClientRect().top, shown: indicators.map(shows) })
  })
  observer.observe(document.body, { childList: true, subtree: true })
  return { seen, stop: () => observer.disconnect() }
}
// The copy is drawn under `heading` as it crosses it.
async function underHeading(heading: HTMLElement) {
  const h = heading.getBoundingClientRect()
  const mid = h.top + h.height / 2
  for (let i = 0; i < 30; i++) {
    const el = flight()
    const box = el?.getBoundingClientRect()
    if (el && box && box.top <= mid && box.bottom >= mid) {
      el.style.pointerEvents = 'auto'
      const stack = document.elementsFromPoint(h.left + 4, mid)
      el.style.pointerEvents = 'none'
      expect(stack.indexOf(el)).toBeGreaterThan(stack.indexOf(heading))
      return
    }
    await new Promise(requestAnimationFrame)
  }
  throw new Error('the copy never crossed the heading')
}

test('the indicator follows the pointer and leaves with it', async () => {
  const screen = await render(List)
  await userEvent.hover(screen.getByText('Three'))
  await vi.waitFor(() => expect(marked()).toBe('Three'))
  await userEvent.unhover(screen.getByText('Three'))
  await vi.waitFor(() => expect(marked()).toBeUndefined())
})

test('a moving pointer is left to the browser: the list is hit-tested only once it rests', async () => {
  const screen = await render(List)
  const row = screen.getByText('Two').element() as HTMLElement
  await userEvent.hover(row)
  await vi.waitFor(() => expect(marked()).toBe('Two'))
  const box = row.getBoundingClientRect()
  const hitTests = vi.spyOn(document, 'elementFromPoint')
  try {
    for (let i = 0; i < 20; i++) {
      const at = { clientX: box.left + 10 + i, clientY: box.top + box.height / 2 }
      row.dispatchEvent(
        new PointerEvent('pointermove', { ...at, bubbles: true, pointerType: 'mouse' }),
      )
      await frames(1)
    }
    expect(hitTests.mock.calls.length).toBeLessThanOrEqual(1)
    // At rest it is checked again, after the frame renders.
    await frames(3)
    await new Promise((resolve) => setTimeout(resolve))
    expect(hitTests.mock.calls.length).toBeGreaterThan(1)
  } finally {
    hitTests.mockRestore()
  }
})

test('keyboard focus moves the indicator even while the pointer rests in the list', async () => {
  const screen = await render(List)
  await userEvent.hover(screen.getByText('Three'))
  await vi.waitFor(() => expect(marked()).toBe('Three'))
  await userEvent.keyboard('{Tab}')
  await vi.waitFor(() => expect(marked()).toBe('One'))
})

test('a list nested inside another keeps its own highlight', async () => {
  const Nested = defineComponent({
    setup() {
      const outer = useTemplateRef<HTMLElement>('outer')
      const inner = useTemplateRef<HTMLElement>('inner')
      const { style: outerStyle } = useHoverIndicator(outer, {
        itemSelector: '.row',
        scope: '.outer, .inner',
      })
      const { style: innerStyle } = useHoverIndicator(inner, {
        itemSelector: '.row',
        scope: '.outer, .inner',
      })
      return () =>
        h('div', { ref: 'outer', class: 'outer', style: 'position: relative; width: 200px' }, [
          h('div', { class: 'ui-indicator outer-indicator', style: outerStyle.value }),
          h('button', { class: 'row', style: 'display: block; height: 30px' }, 'Outer'),
          h('div', { ref: 'inner', class: 'inner', style: 'position: relative' }, [
            h('div', { class: 'ui-indicator inner-indicator', style: innerStyle.value }),
            h('button', { class: 'row', style: 'display: block; height: 30px' }, 'Inner'),
          ]),
        ])
    },
  })
  const screen = await render(Nested)
  await userEvent.hover(screen.getByText('Outer'))
  await vi.waitFor(() =>
    expect(getComputedStyle(document.querySelector('.outer-indicator')!).opacity).toBe('1'),
  )
  await userEvent.hover(screen.getByText('Inner'))
  await vi.waitFor(() =>
    expect(getComputedStyle(document.querySelector('.inner-indicator')!).opacity).toBe('1'),
  )
  // The outer list lost its row to the inner one, so its highlight goes, instead of jumping there.
  await vi.waitFor(() =>
    expect(getComputedStyle(document.querySelector('.outer-indicator')!).opacity).toBe('0'),
  )
})

test('a list shown again (a menu reopened) gets its indicator placed on the same row', async () => {
  const shown = shallowRef(true)
  const Toggled = defineComponent({
    setup() {
      const list = useTemplateRef<HTMLElement>('list')
      const indicator = useTemplateRef<HTMLElement>('indicator')
      useHoverIndicator(list, { itemSelector: '.row', indicatorEl: indicator })
      return () =>
        shown.value
          ? h(
              'div',
              { ref: 'list', style: 'position: relative; isolation: isolate; width: 200px' },
              [
                h('div', { ref: 'indicator', class: 'ui-indicator', 'aria-hidden': 'true' }),
                ...['One', 'Two'].map((label) =>
                  h('button', { class: 'row', style: 'display: block; width: 100%' }, label),
                ),
              ],
            )
          : null
    },
  })
  const screen = await render(Toggled)
  const placed = () => document.querySelector<HTMLElement>('.ui-indicator')!.style.translate
  await userEvent.hover(screen.getByText('Two'))
  await vi.waitFor(() => expect(placed()).not.toBe(''))
  // Gone with the pointer still on it (an item chosen), then back.
  shown.value = false
  await nextTick()
  shown.value = true
  await nextTick()
  await userEvent.unhover(document.body)
  await userEvent.hover(screen.getByText('Two'))
  await vi.waitFor(() => expect(placed()).not.toBe(''))
})

test('a group label between rows keeps the highlight on the last row, to glide on from there', async () => {
  const Grouped = defineComponent({
    setup() {
      const list = useTemplateRef<HTMLElement>('list')
      const { style } = useHoverIndicator(list, { itemSelector: '.row' })
      const row = (label: string) =>
        h('button', { class: 'row', style: 'display: block; height: 30px' }, label)
      return () =>
        h('div', { ref: 'list', style: 'position: relative; width: 200px' }, [
          h('div', { class: 'ui-indicator grouped-indicator', style: style.value }),
          row('First'),
          h('div', { style: 'height: 24px' }, 'Group'),
          row('Second'),
        ])
    },
  })
  const screen = await render(Grouped)
  const indicated = () => document.querySelector('[data-indicated]')?.textContent
  await userEvent.hover(screen.getByText('First'))
  await vi.waitFor(() => expect(indicated()).toBe('First'))
  await userEvent.hover(screen.getByText('Group'))
  for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame)
  expect(indicated()).toBe('First')
  // Still showing (a fade-in may be finishing), and it never fades out.
  await vi.waitFor(() =>
    expect(getComputedStyle(document.querySelector('.grouped-indicator')!).opacity).toBe('1'),
  )
  await userEvent.hover(screen.getByText('Second'))
  await vi.waitFor(() => expect(indicated()).toBe('Second'))
})

test('lists in a group hand the highlight over: it glides into a neighbour, not across a gap', async () => {
  for (const [group, gap, hands] of [
    ['nav', 8, true],
    [undefined, 8, false],
    ['nav', 400, false],
  ] as const) {
    const Pair = defineComponent({
      setup() {
        const a = useTemplateRef<HTMLElement>('a')
        const b = useTemplateRef<HTMLElement>('b')
        const aEl = useTemplateRef<HTMLElement>('aEl')
        const bEl = useTemplateRef<HTMLElement>('bEl')
        useHoverIndicator(a, { itemSelector: '.row', indicatorEl: aEl, group })
        useHoverIndicator(b, { itemSelector: '.row', indicatorEl: bEl, group })
        const list = (ref: string, indicator: string, label: string) =>
          h('div', { ref, style: 'position: relative; width: 200px' }, [
            h('div', { ref: indicator, class: `ui-indicator ${indicator}` }),
            h('button', { class: 'row', style: 'display: block; height: 30px' }, label),
          ])
        return () =>
          h('div', [
            list('a', 'aEl', 'In A'),
            h('div', { style: `height: ${gap}px` }),
            list('b', 'bEl', 'In B'),
          ])
      },
    })
    const screen = await render(Pair)
    const aEl = document.querySelector<HTMLElement>('.aEl')!
    await userEvent.hover(screen.getByText('In A'))
    await vi.waitFor(() => expect(getComputedStyle(aEl).opacity).toBe('1'))
    const top = aEl.getBoundingClientRect().top
    const flights = watchFlights(aEl)
    await userEvent.hover(screen.getByText('In B'))
    await vi.waitFor(() =>
      expect(document.querySelector('[data-indicated]')?.textContent).toBe('In B'),
    )
    await vi.waitFor(() => expect(flight()).toBe(null))
    flights.stop()
    expect(flights.seen.length > 0).toBe(hands)
    // It starts where A's was, and A's is gone at once: one highlight.
    if (hands) expect(Math.abs(flights.seen[0]!.top - top)).toBeLessThan(1)
    if (hands) expect(flights.seen[0]!.shown).toEqual([false])
    // Landed: B's own shows.
    await vi.waitFor(() =>
      expect(getComputedStyle(document.querySelector('.bEl')!).opacity).toBe('1'),
    )
    screen.unmount()
  }
})

test('a group turned on after mounting hands the highlight over', async () => {
  const group = shallowRef<string | false>(false)
  const Pair = defineComponent({
    setup() {
      const a = useTemplateRef<HTMLElement>('a')
      const b = useTemplateRef<HTMLElement>('b')
      const aEl = useTemplateRef<HTMLElement>('aEl')
      const bEl = useTemplateRef<HTMLElement>('bEl')
      const options = { itemSelector: '.row', group: () => group.value, rendered: true }
      useHoverIndicator(a, { ...options, indicatorEl: aEl })
      useHoverIndicator(b, { ...options, indicatorEl: bEl })
      const list = (ref: string, indicator: string, label: string) =>
        h('div', { ref, style: 'position: relative; width: 200px' }, [
          h('div', { ref: indicator, class: `ui-indicator ${indicator}` }),
          h('button', { class: 'row', style: 'display: block; height: 30px' }, label),
        ])
      // The template reads the group, as a component's prop would be.
      return () =>
        h('div', { 'data-group': group.value || undefined }, [
          list('a', 'aEl', 'In A'),
          h('div', { style: 'height: 8px' }),
          list('b', 'bEl', 'In B'),
        ])
    },
  })
  const screen = await render(Pair)
  group.value = 'nav'
  await nextTick()
  const aEl = document.querySelector<HTMLElement>('.aEl')!
  await userEvent.hover(screen.getByText('In A'))
  await vi.waitFor(() => expect(getComputedStyle(aEl).opacity).toBe('1'))
  const flights = watchFlights(aEl)
  await userEvent.hover(screen.getByText('In B'))
  await vi.waitFor(() =>
    expect(document.querySelector('[data-indicated]')?.textContent).toBe('In B'),
  )
  await vi.waitFor(() => expect(flight()).toBe(null))
  flights.stop()
  expect(flights.seen.length).toBeGreaterThan(0)
  screen.unmount()
})

test('a hovered row that slides into place (a delete above it) is highlighted where it stops', async () => {
  const rows = shallowRef(['One', 'Two', 'Three'])
  const Sliding = defineComponent({
    setup() {
      const list = useTemplateRef<HTMLElement>('list')
      const { style } = useHoverIndicator(list, { itemSelector: '.row', motion: false })
      return () =>
        h('div', { ref: 'list', style: 'position: relative; isolation: isolate; width: 200px' }, [
          h('div', { class: 'ui-indicator', style: style.value, 'aria-hidden': 'true' }),
          ...rows.value.map((label) =>
            h(
              'button',
              { key: label, class: 'row', style: 'display: block; width: 100%; height: 40px' },
              label,
            ),
          ),
        ])
    },
  })
  const screen = await render(Sliding)
  await userEvent.hover(screen.getByText('Three'))
  await vi.waitFor(() => expect(marked()).toBe('Three'))
  // Delete the row above; the hovered row slides up 40 px over 200 ms, as a FLIP does.
  rows.value = ['One', 'Three']
  await nextTick()
  const three = screen.getByText('Three').element() as HTMLElement
  await three.animate([{ translate: '0 40px' }, { translate: '0 0' }], 200).finished
  await new Promise((resolve) => setTimeout(resolve, 50))
  const indicator = document.querySelector<HTMLElement>('.ui-indicator')!
  expect(
    Math.abs(indicator.getBoundingClientRect().top - three.getBoundingClientRect().top),
  ).toBeLessThan(1)
})

// A sidebar: two lists with a heading between. The highlight crossing into the lower list starts
// over the upper one and would paint over the heading (a positioned list draws after it): on a
// light theme, its text blinked out under the solid fill.
test('a highlight crossing to a neighbour passes under what lies between the lists', async () => {
  const Pair = defineComponent({
    setup() {
      const a = useTemplateRef<HTMLElement>('a')
      const b = useTemplateRef<HTMLElement>('b')
      const aEl = useTemplateRef<HTMLElement>('aEl')
      const bEl = useTemplateRef<HTMLElement>('bEl')
      useHoverIndicator(a, { itemSelector: '.row', indicatorEl: aEl, group: 'side' })
      useHoverIndicator(b, { itemSelector: '.row', indicatorEl: bEl, group: 'side' })
      const list = (ref: string, indicator: string, labels: string[]) =>
        h('div', { ref, style: 'position: relative; isolation: isolate; width: 200px' }, [
          h('div', { ref: indicator, class: `ui-indicator ${indicator}` }),
          ...labels.map((label) =>
            h('button', { class: 'row', style: 'display: block; height: 30px' }, label),
          ),
        ])
      return () =>
        h('div', { class: 'pair' }, [
          list('a', 'aEl', ['In A']),
          h('p', { class: 'heading', style: 'margin: 0; height: 24px' }, 'Heading'),
          list('b', 'bEl', ['B first', 'In B']),
        ])
    },
  })
  const screen = await render(Pair)
  const aEl = document.querySelector<HTMLElement>('.aEl')!
  const bEl = document.querySelector<HTMLElement>('.bEl')!
  await userEvent.hover(screen.getByText('In A'))
  await vi.waitFor(() => expect(getComputedStyle(aEl).opacity).toBe('1'))
  // Past the middle: the copy glides to B, under the heading.
  await userEvent.hover(screen.getByText('Heading'), { position: { x: 20, y: 21 } })
  await underHeading(document.querySelector<HTMLElement>('.heading')!)
  // One highlight: the lists' own are hidden while the copy shows.
  expect([shows(aEl), shows(bEl)]).toEqual([false, false])
  await userEvent.hover(screen.getByText('In B'))
  await vi.waitFor(() => expect(flight()).toBe(null))
  expect(getComputedStyle(bEl).opacity).toBe('1')
  expect(document.querySelector('[data-indicated]')?.textContent).toBe('In B')
  // Landed, both lists isolate their highlights again.
  expect(document.querySelector<HTMLElement>('.pair')!.style.isolation).toBe('')
  expect(getComputedStyle(bEl.parentElement!).isolation).toBe('isolate')
  screen.unmount()
})

test('a list left as the copy lands lets its highlight fade, and a list inside a Collapsible still passes under the heading', async () => {
  const Pair = defineComponent({
    setup() {
      const a = useTemplateRef<HTMLElement>('a')
      const b = useTemplateRef<HTMLElement>('b')
      const aEl = useTemplateRef<HTMLElement>('aEl')
      const bEl = useTemplateRef<HTMLElement>('bEl')
      useHoverIndicator(a, { itemSelector: '.row', indicatorEl: aEl, group: 'side' })
      useHoverIndicator(b, { itemSelector: '.row', indicatorEl: bEl, group: 'side' })
      const list = (ref: string, indicator: string, labels: string[]) =>
        h('div', { ref, style: 'position: relative; isolation: isolate; width: 200px' }, [
          h('div', { ref: indicator, class: `ui-indicator ${indicator}` }),
          ...labels.map((label) =>
            h('button', { class: 'row', style: 'display: block; height: 30px' }, label),
          ),
        ])
      return () =>
        h('div', { class: 'pair' }, [
          list('a', 'aEl', ['In A']),
          h('p', { class: 'heading', style: 'margin: 0; height: 24px' }, 'Heading'),
          h(Collapsible, { open: true }, { default: () => list('b', 'bEl', ['In B']) }),
          h('p', { class: 'away', style: 'margin: 0; height: 30px' }, 'Away'),
        ])
    },
  })
  const screen = await render(Pair)
  const bEl = document.querySelector<HTMLElement>('.bEl')!
  await userEvent.hover(screen.getByText('In A'))
  await vi.waitFor(() =>
    expect(getComputedStyle(document.querySelector('.aEl')!).opacity).toBe('1'),
  )
  await userEvent.hover(screen.getByText('Heading'), { position: { x: 20, y: 21 } })
  await underHeading(document.querySelector<HTMLElement>('.heading')!)
  // Into B and out again before the copy lands: nothing holds it visible, so it fades.
  await userEvent.hover(screen.getByText('In B'))
  await userEvent.hover(screen.getByText('Away'))
  await vi.waitFor(() => expect(flight()).toBe(null))
  await vi.waitFor(() => expect(getComputedStyle(bEl).opacity).toBe('0'))
  screen.unmount()
})

test('lists in a group move the highlight as one list: it changes list past the gap middle, and drift there cannot flip it', async () => {
  const Pair = defineComponent({
    setup() {
      const a = useTemplateRef<HTMLElement>('a')
      const b = useTemplateRef<HTMLElement>('b')
      const aEl = useTemplateRef<HTMLElement>('aEl')
      const bEl = useTemplateRef<HTMLElement>('bEl')
      useHoverIndicator(a, { itemSelector: '.row', indicatorEl: aEl, group: 'side' })
      useHoverIndicator(b, { itemSelector: '.row', indicatorEl: bEl, group: 'side' })
      const list = (ref: string, indicator: string, labels: string[]) =>
        h('div', { ref, style: 'position: relative; isolation: isolate; width: 200px' }, [
          h('div', { ref: indicator, class: `ui-indicator ${indicator}` }),
          ...labels.map((label) =>
            h('button', { class: 'row', style: 'display: block; height: 30px' }, label),
          ),
        ])
      return () =>
        h('div', [
          list('a', 'aEl', ['In A']),
          h('p', { style: 'margin: 0; height: 24px' }, 'Heading'),
          h('div', { style: 'display: flex' }, [
            list('b', 'bEl', ['B first', 'B last']),
            h('p', { style: 'margin: 0; padding: 8px' }, 'Beside'),
          ]),
        ])
    },
  })
  const screen = await render(Pair)
  const aEl = document.querySelector<HTMLElement>('.aEl')!
  const bEl = document.querySelector<HTMLElement>('.bEl')!
  const opacity = (el: HTMLElement) => Number(getComputedStyle(el).opacity)
  const aTop = screen.getByText('In A').element().getBoundingClientRect().top
  const bTop = screen.getByText('B first').element().getBoundingClientRect().top
  await userEvent.hover(screen.getByText('In A'))
  await vi.waitFor(() => expect(opacity(aEl)).toBe(1))
  // The one highlight that shows, wherever it is drawn.
  const top = () => {
    const all = highlights()
    expect(all.length).toBe(1)
    return all[0]!.getBoundingClientRect().top
  }
  // Into the gap, short of the middle: it stays on A's row.
  await userEvent.hover(screen.getByText('Heading'), { position: { x: 20, y: 6 } })
  await frames(10)
  expect(Math.abs(top() - aTop)).toBeLessThan(1)
  expect(document.querySelector('[data-indicated]')?.textContent).toBe('In A')
  // Resting at the middle with a hand's drift: it stays put, never bouncing.
  for (const y of [11.5, 12.5, 11.5, 12.5, 12, 13, 11]) {
    await userEvent.hover(screen.getByText('Heading'), { position: { x: 20, y } })
    await frames(3)
    expect(Math.abs(top() - aTop)).toBeLessThan(1)
  }
  // Past the middle: on B's facing row, never faster than a row-to-row glide.
  // Fastest step per frame, measured on every frame while it glides.
  let fastest = 0
  let recording = true
  let was = top()
  const record = () => {
    const now = top()
    fastest = Math.max(fastest, Math.abs(now - was))
    was = now
    if (recording) requestAnimationFrame(record)
  }
  requestAnimationFrame(record)
  await userEvent.hover(screen.getByText('Heading'), { position: { x: 20, y: 18 } })
  await frames(30)
  recording = false
  await vi.waitFor(() => expect(Math.abs(top() - bTop)).toBeLessThan(1))
  expect(fastest).toBeLessThan(20)
  expect(document.querySelector('[data-indicated]')?.textContent).toBe('B first')
  // The pointer arrives and moves on: B's own takes over, never two.
  await userEvent.hover(screen.getByText('B last'))
  await vi.waitFor(() => expect(flight()).toBe(null))
  expect(document.querySelector('[data-indicated]')?.textContent).toBe('B last')
  expect([shows(aEl), shows(bEl)]).toEqual([false, true])
  // Out sideways, towards no neighbour: it stays a moment, then fades.
  await userEvent.hover(screen.getByText('Beside'))
  await new Promise((r) => setTimeout(r, 60))
  expect(opacity(bEl)).toBeGreaterThan(0.9)
  await vi.waitFor(() => expect(opacity(bEl)).toBe(0))
  screen.unmount()
})

test('turning back mid-crossing, the list left takes the highlight back from where it is', async () => {
  const Pair = defineComponent({
    setup() {
      const a = useTemplateRef<HTMLElement>('a')
      const b = useTemplateRef<HTMLElement>('b')
      const aEl = useTemplateRef<HTMLElement>('aEl')
      const bEl = useTemplateRef<HTMLElement>('bEl')
      useHoverIndicator(a, { itemSelector: '.row', indicatorEl: aEl, group: 'side' })
      useHoverIndicator(b, { itemSelector: '.row', indicatorEl: bEl, group: 'side' })
      const list = (ref: string, indicator: string, label: string) =>
        h('div', { ref, style: 'position: relative; isolation: isolate; width: 200px' }, [
          h('div', { ref: indicator, class: `ui-indicator ${indicator}` }),
          h('button', { class: 'row', style: 'display: block; height: 30px' }, label),
        ])
      return () =>
        h('div', [
          list('a', 'aEl', 'In A'),
          h('p', { style: 'margin: 0; height: 24px' }, 'Heading'),
          list('b', 'bEl', 'In B'),
        ])
    },
  })
  const screen = await render(Pair)
  const aEl = document.querySelector<HTMLElement>('.aEl')!
  const bEl = document.querySelector<HTMLElement>('.bEl')!
  const opacity = (el: HTMLElement) => Number(getComputedStyle(el).opacity)
  await userEvent.hover(screen.getByText('In A'))
  await vi.waitFor(() => expect(opacity(aEl)).toBe(1))
  await userEvent.hover(screen.getByText('Heading'), { position: { x: 20, y: 21 } })
  await vi.waitFor(() =>
    expect(document.querySelector('[data-indicated]')?.textContent).toBe('In B'),
  )
  // Back into A before reaching B: the copy comes back and A's own takes over.
  await userEvent.hover(screen.getByText('In A'))
  await vi.waitFor(() => expect(flight()).toBe(null))
  expect(document.querySelector('[data-indicated]')?.textContent).toBe('In A')
  expect(document.querySelectorAll('[data-indicated]').length).toBe(1)
  expect([opacity(aEl), opacity(bEl)]).toEqual([1, 0])
  screen.unmount()
})

test('a list in a scroll area hands over by what it shows: up from a pinned list, the last row in view takes it', async () => {
  const Pair = defineComponent({
    setup() {
      const a = useTemplateRef<HTMLElement>('a')
      const b = useTemplateRef<HTMLElement>('b')
      const aEl = useTemplateRef<HTMLElement>('aEl')
      const bEl = useTemplateRef<HTMLElement>('bEl')
      useHoverIndicator(a, { itemSelector: '.row', indicatorEl: aEl, group: 'side' })
      useHoverIndicator(b, { itemSelector: '.row', indicatorEl: bEl, group: 'side' })
      const list = (ref: string, indicator: string, labels: string[]) =>
        h('div', { ref, style: 'position: relative; isolation: isolate; width: 200px' }, [
          h('div', { ref: indicator, class: `ui-indicator ${indicator}` }),
          ...labels.map((label) =>
            h('button', { class: 'row', style: 'display: block; height: 30px' }, label),
          ),
        ])
      const rows = Array.from({ length: 12 }, (_, i) => `A${i + 1}`)
      return () =>
        h('div', [
          h('div', { style: 'height: 120px; overflow: auto' }, [list('a', 'aEl', rows)]),
          h('p', { style: 'margin: 0; height: 16px' }, 'Gap'),
          list('b', 'bEl', ['Pinned']),
        ])
    },
  })
  const screen = await render(Pair)
  const bEl = document.querySelector<HTMLElement>('.bEl')!
  await userEvent.hover(screen.getByText('Pinned'))
  await vi.waitFor(() => expect(getComputedStyle(bEl).opacity).toBe('1'))
  // Past the gap's midpoint upwards: A4 is the last row the scroll area shows, not A12.
  await userEvent.hover(screen.getByText('Gap'), { position: { x: 20, y: 3 } })
  await vi.waitFor(() => expect(document.querySelector('[data-indicated]')?.textContent).toBe('A4'))
  expect(document.querySelectorAll('[data-indicated]').length).toBe(1)
  screen.unmount()
})

// A sidebar of three sections. The old handoff worked a pair of lists at a time: a quick pointer
// left the second list before the highlight had reached it, and the highlight jumped.
test('a pointer sweeping through several lists moves one highlight, never cut short', async () => {
  const names = ['a', 'b', 'c']
  const Side = defineComponent({
    setup() {
      for (const n of names)
        useHoverIndicator(useTemplateRef<HTMLElement>(n), {
          itemSelector: '.row',
          indicatorEl: useTemplateRef<HTMLElement>(`${n}El`),
          group: 'side',
        })
      const list = (n: string, count: number) =>
        h('div', { ref: n, style: 'position: relative; isolation: isolate; width: 200px' }, [
          h('div', { ref: `${n}El`, class: `ui-indicator ${n}El` }),
          ...Array.from({ length: count }, (_, i) =>
            h('button', { class: 'row', style: 'display: block; height: 32px' }, `${n}${i + 1}`),
          ),
        ])
      return () =>
        h('div', [
          list('a', 4),
          h('p', { style: 'margin: 0; height: 44px' }, 'Teams'),
          list('b', 2),
          h('p', { style: 'margin: 0; height: 44px' }, 'Projects'),
          list('c', 6),
        ])
    },
  })
  const screen = await render(Side)
  const at = (y: number) =>
    userEvent.hover(screen.getByText('a1'), { position: { x: 20, y }, force: true } as never)
  // Every frame: how many highlights show, and how far the one that shows moved.
  let recording = false
  let two = 0
  let none = 0
  let jump = 0
  let was: number | undefined
  const record = () => {
    if (recording) {
      const all = highlights()
      if (all.length > 1) two++
      if (!all.length) none++
      const top = all[0]?.getBoundingClientRect().top
      if (top !== undefined && was !== undefined) jump = Math.max(jump, Math.abs(top - was))
      was = top
    }
    requestAnimationFrame(record)
  }
  requestAnimationFrame(record)
  // Lists at 0-128, 172-236 and 280-472: down through all three and back, 30 px a move.
  for (const [from, to] of [
    [48, 400],
    [400, 48],
  ] as const) {
    await at(from)
    await vi.waitFor(() => expect(highlights().length).toBe(1))
    await frames(20)
    was = undefined
    recording = true
    const steps = Math.abs(to - from) / 32
    for (let i = 1; i <= steps; i++) await at(from + ((to - from) * i) / steps)
    await vi.waitFor(() => expect(flight()).toBe(null))
    recording = false
    expect([two, none]).toEqual([0, 0])
    // It travels the whole way: a cut-short glide showed as a jump of a section or more.
    expect(jump).toBeLessThan(80)
    // Landed on the row under the pointer, the list's own showing.
    const row = Math.floor((to - 280 >= 0 ? to - 280 : to) / 32) + 1
    expect(document.querySelector('[data-indicated]')?.textContent).toBe(
      `${to >= 280 ? 'c' : 'a'}${row}`,
    )
    const on = document.querySelector('[data-indicated]')!.getBoundingClientRect().top
    expect(Math.abs(highlights()[0]!.getBoundingClientRect().top - on)).toBeLessThan(1)
  }
  screen.unmount()
})

test('the first hover fades the highlight in on its row, not popping in', async () => {
  const { default: Tabs } = await import('../src/components/Tabs/Tabs.vue')
  await render(() => h(Tabs as never, { items: ['One', 'Two', 'Three'], active: 'One' }), {
    global: { stubs: { transition: false } },
  })
  await vi.waitFor(() => expect(document.querySelector('[data-indicator-placed]')).not.toBeNull())
  const hover = document.querySelector<HTMLElement>('.ui-tabs-hover')!
  await userEvent.hover(document.querySelectorAll<HTMLElement>('[role="tab"]')[2]!)
  await vi.waitFor(() => expect(Number(getComputedStyle(hover).opacity)).toBeGreaterThan(0))
  // Mid-fade, already on its row.
  expect(Number(getComputedStyle(hover).opacity)).toBeLessThan(1)
  const tab = document.querySelectorAll<HTMLElement>('[role="tab"]')[2]!.getBoundingClientRect()
  expect(Math.abs(hover.getBoundingClientRect().left - tab.left)).toBeLessThan(2)
})

test('the first keyboard focus on a list already showing fades the highlight in too', async () => {
  const { default: Tabs } = await import('../src/components/Tabs/Tabs.vue')
  await render(() => [
    h('button', { class: 'before' }, 'Before'),
    h(Tabs as never, { items: ['One', 'Two', 'Three'], active: 'One' }),
  ])
  await vi.waitFor(() => expect(document.querySelector('[data-indicator-placed]')).not.toBeNull())
  for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame)
  const hover = document.querySelector<HTMLElement>('.ui-tabs-hover')!
  // The pointer rests off the tabs, so only the keyboard shows the highlight.
  await userEvent.hover(document.querySelector<HTMLElement>('.before')!)
  for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame)
  document.querySelector<HTMLElement>('.before')!.focus()
  await userEvent.keyboard('{Tab}')
  await vi.waitFor(() => expect(Number(getComputedStyle(hover).opacity)).toBeGreaterThan(0))
  expect(Number(getComputedStyle(hover).opacity)).toBeLessThan(1)
})

test('a highlight handed over while it still glides flies to the pointer row, not beside it', async () => {
  const Pair = defineComponent({
    setup() {
      const a = useTemplateRef<HTMLElement>('a')
      const b = useTemplateRef<HTMLElement>('b')
      const aEl = useTemplateRef<HTMLElement>('aEl')
      const bEl = useTemplateRef<HTMLElement>('bEl')
      useHoverIndicator(a, { itemSelector: '.row', indicatorEl: aEl, group: 'lag' })
      useHoverIndicator(b, { itemSelector: '.row', indicatorEl: bEl, group: 'lag' })
      const list = (ref: string, indicator: string, labels: string[]) =>
        h('div', { ref, class: ref, style: 'position: relative; width: 200px' }, [
          h('div', { ref: indicator, class: 'ui-indicator' }),
          ...labels.map((label) =>
            h('button', { class: 'row', style: 'display: block; height: 30px' }, label),
          ),
        ])
      return () =>
        h('div', [
          list('b', 'bEl', ['B1', 'B2', 'B3', 'B4']),
          h('div', { style: 'height: 8px' }),
          list('a', 'aEl', ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'A9', 'A10']),
        ])
    },
  })
  const screen = await render(Pair)
  const row = (label: string) =>
    [...document.querySelectorAll('.row')].find((el) => el.textContent === label)!
  const over = (el: Element) =>
    el.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }))
  await userEvent.hover(screen.getByText('A10'))
  await vi.waitFor(() => expect(highlights().length).toBe(1))
  await frames(20)
  // A fast sweep: up list A and out of it within one frame, its indicator still at the bottom.
  const aList = document.querySelector('.a')!
  over(row('A1'))
  aList.dispatchEvent(
    new PointerEvent('pointerleave', {
      pointerType: 'mouse',
      clientX: 50,
      clientY: aList.getBoundingClientRect().top - 2,
    }),
  )
  over(row('B4'))
  // The pointer keeps moving in list B, so its own indicator never rests for the copy to land on.
  const below: number[] = []
  for (const label of ['B2', 'B3', 'B1', 'B4', 'B2', 'B3', 'B1', 'B4']) {
    await userEvent.hover(screen.getByText(label))
    await frames(1)
    const copy = flight()?.getBoundingClientRect()
    if (copy) below.push(copy.top - document.querySelector('.b')!.getBoundingClientRect().bottom)
  }
  // Past its first moves it is in list B with the pointer, not 270px down where it lagged.
  expect(below.length).toBeGreaterThan(3)
  expect(Math.max(...below.slice(3))).toBeLessThan(0)
  screen.unmount()
})

// What changes under a pointer that doesn't move: a browser sends no enter or leave for these.
test('a resting pointer keeps the highlight on the row it is on as rows go, slide or get covered', async () => {
  const rows = shallowRef(['One', 'Two', 'Three', 'Four', 'Five'])
  const slid = shallowRef(false)
  const covered = shallowRef(false)
  const Rows = defineComponent({
    setup() {
      const list = useTemplateRef<HTMLElement>('list')
      const { style } = useHoverIndicator(list, { itemSelector: '.row' })
      return () =>
        h('div', [
          h(
            'div',
            {
              ref: 'list',
              style: `position: relative; isolation: isolate; width: 200px; transition: transform 100ms; transform: translateY(${slid.value ? -30 : 0}px)`,
            },
            [
              h('div', { class: 'ui-indicator', style: style.value, 'aria-hidden': 'true' }),
              ...rows.value.map((label) =>
                h(
                  'button',
                  { key: label, class: 'row', style: 'display: block; width: 100%; height: 30px' },
                  label,
                ),
              ),
            ],
          ),
          covered.value ? h('div', { style: 'position: fixed; inset: 0' }) : null,
        ])
    },
  })
  const screen = await render(Rows)
  await userEvent.hover(screen.getByText('Three'))
  await vi.waitFor(() => expect(marked()).toBe('Three'))
  // The row under it is removed: the next one slides up under the pointer.
  rows.value = rows.value.filter((label) => label !== 'Three')
  await vi.waitFor(() => expect(marked()).toBe('Four'))
  // The list slides by a transform, which no browser reports.
  slid.value = true
  await vi.waitFor(() => expect(marked()).toBe('Five'))
  // Something covers the pointer: it is on no row.
  covered.value = true
  await vi.waitFor(() => expect(marked()).toBe(undefined))
  covered.value = false
  await vi.waitFor(() => expect(marked()).toBe('Five'))
  // The keyboard still moves it with the pointer resting there, and it stays where the keys put it.
  await userEvent.keyboard('{Tab}')
  await vi.waitFor(() => expect(marked()).toBe('One'))
  await frames(45)
  expect(marked()).toBe('One')
  screen.unmount()
})
