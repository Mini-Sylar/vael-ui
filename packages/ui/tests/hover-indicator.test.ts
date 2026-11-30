import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, nextTick, shallowRef, useTemplateRef } from 'vue'
import { useHoverIndicator } from '../src/composables/useHoverIndicator'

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

test('the indicator follows the pointer and leaves with it', async () => {
  const screen = await render(List)
  await userEvent.hover(screen.getByText('Three'))
  await vi.waitFor(() => expect(marked()).toBe('Three'))
  await userEvent.unhover(screen.getByText('Three'))
  await vi.waitFor(() => expect(marked()).toBeUndefined())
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
    await userEvent.hover(screen.getByText('In A'))
    await vi.waitFor(() =>
      expect(getComputedStyle(document.querySelector('.aEl')!).opacity).toBe('1'),
    )
    await userEvent.hover(screen.getByText('In B'))
    await vi.waitFor(() =>
      expect(document.querySelector('[data-indicated]')?.textContent).toBe('In B'),
    )
    for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame)
    const glide = document
      .querySelector<HTMLElement>('.bEl')!
      .getAnimations()
      .filter((a) => a.id === 'ui-indicator-handoff')
    expect(glide.length > 0).toBe(hands)
    // One highlight: A's is gone at once while B's travels.
    if (hands) expect(getComputedStyle(document.querySelector('.aEl')!).opacity).toBe('0')
    // It starts at B's own top edge, nearest where A's was (B's one row is right there).
    if (hands)
      expect(String((glide[0]!.effect as KeyframeEffect).getKeyframes()[0]!.transform)).toMatch(
        /translate\(0px, 0px\)/,
      )
    screen.unmount()
  }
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

// A sidebar: two lists with a heading between. The highlight gliding into the lower list starts
// over the upper one and would paint over the heading and the rows between (a positioned list draws
// after them): on a light theme, their text blinked out under the solid fill.
test('a highlight handed to a neighbour never paints over what lies between the lists', async () => {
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
          h('p', { class: 'heading', style: 'margin: 0; height: 24px' }, 'Heading'),
          list('b', 'bEl', ['B first', 'In B']),
        ])
    },
  })
  const screen = await render(Pair)
  await userEvent.hover(screen.getByText('In A'))
  await vi.waitFor(() =>
    expect(getComputedStyle(document.querySelector('.aEl')!).opacity).toBe('1'),
  )
  await userEvent.hover(screen.getByText('In B'))
  const b = screen.getByText('In B').element().parentElement!
  await vi.waitFor(() =>
    expect(
      document
        .querySelector('.bEl')!
        .getAnimations()
        .some((a) => a.id === 'ui-indicator-handoff'),
    ).toBe(true),
  )
  // It starts at the top edge of the lower list, a row above where it lands, never over the
  // heading or the list above.
  const glide = document
    .querySelector<HTMLElement>('.bEl')!
    .getAnimations()
    .find((a) => a.id === 'ui-indicator-handoff')!
  const start = String((glide.effect as KeyframeEffect).getKeyframes()[0]!.transform)
  const dy = Number(/translate\([^,]+, (-?[\d.]+)px\)/.exec(start)![1])
  const landed = document.querySelector<HTMLElement>('.bEl')!
  glide.finish()
  const top = landed.getBoundingClientRect().top + dy
  expect(top).toBeGreaterThanOrEqual(b.getBoundingClientRect().top - 0.5)
  expect(dy).toBeCloseTo(-30, 0)
  screen.unmount()
})
