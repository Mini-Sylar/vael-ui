import '../src/style.css'
import { afterEach, expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { Transition, defineComponent, h, nextTick, shallowRef, withDirectives } from 'vue'
import { vScrollMask } from '../src/directives/vScrollMask'

const frame = () => new Promise(requestAnimationFrame)

afterEach(() => {
  vi.restoreAllMocks()
})

function mountScroller(
  axis: 'x' | 'y',
  extra: { style?: string; dir?: string; class?: string } = {},
) {
  const Scroller = defineComponent({
    setup: () => () =>
      withDirectives(
        h(
          'div',
          {
            'data-testid': 'scroller',
            dir: extra.dir,
            class: extra.class,
            style:
              (axis === 'x'
                ? 'width: 200px; overflow-x: auto; white-space: nowrap'
                : 'height: 200px; overflow-y: auto') + (extra.style ?? ''),
          },
          axis === 'x'
            ? h('div', { style: 'display: inline-block; width: 1000px; height: 20px' })
            : h('div', { style: 'height: 1000px' }),
        ),
        [[vScrollMask, axis]],
      ),
  })
  return render(Scroller)
}

test('without scroll-driven animation support, the fade follows scroll position via inline variables', async () => {
  vi.spyOn(CSS, 'supports').mockReturnValue(false)
  const screen = await mountScroller('x')
  await nextTick()
  const el = screen.container.querySelector<HTMLElement>('[data-testid="scroller"]')!

  expect(el.classList.contains('scroll-fade-x')).toBe(true)
  expect(el.classList.contains('scroll-fade-manual')).toBe(true)
  expect(el.style.getPropertyValue('--fade-left-end')).toBe('0%')
  expect(el.style.getPropertyValue('--fade-right-start')).toBe('91%')

  el.scrollLeft = el.scrollWidth
  el.dispatchEvent(new Event('scroll'))
  expect(el.style.getPropertyValue('--fade-left-end')).toBe('9%')
  expect(el.style.getPropertyValue('--fade-right-start')).toBe('100%')

  // Unmounted, it keeps its look for a leaving panel, but stops following the scroll.
  screen.unmount()
  el.scrollLeft = 0
  el.dispatchEvent(new Event('scroll'))
  expect(el.style.getPropertyValue('--fade-left-end')).toBe('9%')
})

test('turned off, the fade and its variables are cleared', async () => {
  vi.spyOn(CSS, 'supports').mockReturnValue(false)
  const on = shallowRef<'x' | false>('x')
  const Scroller = defineComponent({
    setup: () => () =>
      withDirectives(
        h(
          'div',
          {
            'data-testid': 'scroller',
            style: 'width: 200px; overflow-x: auto; white-space: nowrap',
          },
          h('div', { style: 'display: inline-block; width: 1000px; height: 20px' }),
        ),
        [[vScrollMask, on.value]],
      ),
  })
  const screen = await render(Scroller)
  const el = screen.container.querySelector<HTMLElement>('[data-testid="scroller"]')!
  expect(el.classList.contains('scroll-fade-x')).toBe(true)
  on.value = false
  await nextTick()
  expect(el.classList.contains('scroll-fade-x')).toBe(false)
  expect(el.classList.contains('scroll-fade-manual')).toBe(false)
  expect(el.style.getPropertyValue('--fade-left-end')).toBe('')
  expect(el.style.getPropertyValue('--ui-scroll-bar-x')).toBe('')
})

test('a panel leaving through a transition keeps its fade until it is gone', async () => {
  const open = shallowRef(true)
  const Panel = defineComponent({
    setup: () => () =>
      h(Transition, { duration: 300 }, () =>
        open.value
          ? withDirectives(
              h(
                'div',
                { 'data-testid': 'scroller', style: 'height: 100px; overflow-y: auto' },
                h('div', { style: 'height: 1000px' }),
              ),
              [[vScrollMask, 'y']],
            )
          : null,
      ),
  })
  const screen = await render(Panel, { global: { stubs: { transition: false } } })
  const el = screen.container.querySelector<HTMLElement>('[data-testid="scroller"]')!
  expect(el.classList.contains('scroll-fade')).toBe(true)
  open.value = false
  await nextTick()
  await frame()
  // Still on screen for its exit, still faded.
  expect(el.isConnected).toBe(true)
  expect(el.classList.contains('scroll-fade')).toBe(true)
  screen.unmount()
})

test('with scroll-driven animation support, no scroll listener or inline variables are used', async () => {
  const screen = await mountScroller('y')
  await nextTick()
  const el = screen.container.querySelector<HTMLElement>('[data-testid="scroller"]')!
  expect(el.classList.contains('scroll-fade')).toBe(true)
  expect(el.classList.contains('scroll-fade-manual')).toBe(false)
  expect(el.style.getPropertyValue('--fade-top-end')).toBe('')
})

test('content that grows inside a child component turns the fade on, and off again when it shrinks', async () => {
  const rows = shallowRef(2)
  // The rows live in a child, so the scroller's own component never re-renders.
  const Rows = defineComponent({
    setup: () => () =>
      Array.from({ length: rows.value }, (_, i) => h('div', { key: i, style: 'height: 40px' })),
  })
  const Scroller = defineComponent({
    setup: () => () =>
      withDirectives(
        h('div', { 'data-testid': 'scroller', style: 'height: 200px; overflow-y: auto' }, h(Rows)),
        [[vScrollMask, 'y']],
      ),
  })
  const screen = await render(Scroller)
  const el = screen.container.querySelector<HTMLElement>('[data-testid="scroller"]')!
  expect(el.classList.contains('scroll-fade')).toBe(false)

  rows.value = 20
  await vi.waitFor(() => expect(el.classList.contains('scroll-fade')).toBe(true))
  rows.value = 2
  await vi.waitFor(() => expect(el.classList.contains('scroll-fade')).toBe(false))
})

test('a child that grows through its style turns the fade on', async () => {
  const Scroller = defineComponent({
    setup: () => () =>
      withDirectives(
        h('div', { 'data-testid': 'scroller', style: 'height: 200px; overflow-y: scroll' }, [
          h('div', { style: 'height: 10px' }),
        ]),
        [[vScrollMask, 'y']],
      ),
  })
  const screen = await render(Scroller)
  const el = screen.container.querySelector<HTMLElement>('[data-testid="scroller"]')!
  expect(el.classList.contains('scroll-fade')).toBe(false)
  // Past the ResizeObserver's first callback, which would otherwise catch the change by chance.
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  // A scrollbar that's always there keeps the box from resizing, so only the content changes.
  // Change the child's style directly, as a child component's own re-render would.
  el.firstElementChild!.setAttribute('style', 'height: 600px')
  await vi.waitFor(() => expect(el.classList.contains('scroll-fade')).toBe(true))
})

test("the scrollbar's strip stays out of the fade: its own width, none when hidden, on the left right to left", async () => {
  const scroller = (screen: { container: Element }) =>
    screen.container.querySelector<HTMLElement>('[data-testid="scroller"]')!
  {
    // A border is not a scrollbar.
    const bordered = await mountScroller('y', {
      style: '; border: 30px solid; scrollbar-width: thin',
    })
    await nextTick()
    const own = scroller(bordered)
    const bar = own.offsetWidth - own.clientWidth - 60
    // An overlay scrollbar (0 here) takes no room, so content runs under it: no strip.
    expect(own.style.getPropertyValue('--ui-scroll-bar-y')).toBe(`${bar}px`)
    bordered.unmount()

    const hidden = await mountScroller('x', { style: '; scrollbar-width: none' })
    await nextTick()
    expect(scroller(hidden).style.getPropertyValue('--ui-scroll-bar-x')).toBe('0px')
    hidden.unmount()

    // Right to left, the vertical scrollbar (and its strip) sits on the left.
    const rtl = await mountScroller('y', { dir: 'rtl' })
    await nextTick()
    expect(getComputedStyle(scroller(rtl)).maskPosition).toBe('100% 0%, 0% 0%')
    rtl.unmount()
  }
})

test('a sliding highlight moving inside the box re-measures nothing; content changing does', async () => {
  const frames = () =>
    new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  const screen = render(() =>
    withDirectives(
      h('div', { class: 'box', style: 'height: 100px; overflow: auto' }, [
        h('div', { class: 'ui-indicator', 'aria-hidden': 'true', style: 'position: absolute' }),
        h('div', { class: 'content', style: 'height: 50px' }),
      ]),
      [[vScrollMask]],
    ),
  )
  const box = (await screen).container.querySelector<HTMLElement>('.box')!
  await frames()
  const toggle = vi.spyOn(box.classList, 'toggle')
  box.querySelector<HTMLElement>('.ui-indicator')!.style.translate = '0 40px'
  await frames()
  expect(toggle).not.toHaveBeenCalled()
  box.querySelector<HTMLElement>('.content')!.style.height = '400px'
  await vi.waitFor(() => expect(box.classList.contains('scroll-fade')).toBe(true))
})

test('x: a child moved past the edge by a transform is not content to scroll to; laid-out overflow is', async () => {
  const frames = () =>
    new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  const box = (children: ReturnType<typeof h>[]) =>
    withDirectives(
      h('div', { class: 'box', style: 'width: 200px; display: flex; overflow-x: auto' }, children),
      [[vScrollMask, 'x']],
    )
  const screen = await render(() =>
    h('div', [
      box([
        h('div', { class: 'tab', style: 'width: 60px; height: 20px; flex: none' }),
        h('div', { class: 'moved', style: 'width: 60px; height: 20px; flex: none' }),
      ]),
      box([h('div', { style: 'width: 600px; height: 20px; flex: none' })]),
      box([h('p', { style: 'margin: 0; white-space: nowrap; width: 100%' }, 'x'.repeat(200))]),
    ]),
  )
  const [moved, wide, text] = screen.container.querySelectorAll<HTMLElement>('.box')
  await frames()
  // A tab dragged out past the right edge, sliding back: no fade, nothing masked off.
  moved!.querySelector<HTMLElement>('.moved')!.style.translate = '400px 0'
  await frames()
  await frames()
  expect(moved!.classList.contains('scroll-fade-x')).toBe(false)
  await vi.waitFor(() => expect(wide!.classList.contains('scroll-fade-x')).toBe(true))
  await vi.waitFor(() => expect(text!.classList.contains('scroll-fade-x')).toBe(true))
})

test('v-scroll-mask.x reads as the axis', async () => {
  const screen = await render(() =>
    withDirectives(
      h('div', { style: 'inline-size: 100px; overflow: auto; white-space: nowrap' }, [
        h('span', { style: 'display: inline-block; inline-size: 400px' }),
      ]),
      [[vScrollMask, undefined, '', { x: true }]],
    ),
  )
  await vi.waitFor(() => expect(screen.container.firstElementChild).toHaveClass('scroll-fade-x'))
})

test('v-scroll-mask: content growing inside a fixed box fades in the same frame it overflows', async () => {
  const screen = await render(() =>
    withDirectives(
      h('div', { style: 'block-size: 100px; overflow: auto' }, [
        h('div', { class: 'grow', style: 'block-size: 50px' }),
      ]),
      [[vScrollMask, undefined]],
    ),
  )
  const box = screen.container.firstElementChild as HTMLElement
  await frame()
  expect(box).not.toHaveClass('scroll-fade')
  // Grows without a mutation the observer sees as new content: a height easing in.
  box
    .querySelector<HTMLElement>('.grow')!
    .animate([{ blockSize: '50px' }, { blockSize: '300px' }], {
      duration: 1,
      fill: 'forwards',
    })
  await frame()
  await frame()
  expect(box).toHaveClass('scroll-fade')
})

test('a box that only clips (overflow: hidden) gets no fade, however tall', async () => {
  const screen = await mountScroller('y', { style: ';overflow-y: hidden; height: 400px' })
  await frame()
  const el = screen.getByTestId('scroller').element() as HTMLElement
  expect(el.scrollHeight).toBeGreaterThan(el.clientHeight)
  expect(el.classList.contains('scroll-fade')).toBe(false)
})

test('a long list keeps its bottom fade until its last 40px, however long it is', async () => {
  const screen = await mountScroller('y', { style: ';height: 200px' })
  const el = screen.getByTestId('scroller').element() as HTMLElement
  ;(el.firstElementChild as HTMLElement).style.height = '20000px'
  await frame()
  const fade = () => getComputedStyle(el).getPropertyValue('--fade-bottom-start')
  // 1,000px from the end, within the old "last tenth": rows still lie below, so the fade shows.
  el.scrollTop = el.scrollHeight - el.clientHeight - 1000
  await frame()
  await vi.waitFor(() => expect(fade()).toBe('91%'))
  el.scrollTop = el.scrollHeight
  await vi.waitFor(() => expect(fade()).toBe('100%'))
})
