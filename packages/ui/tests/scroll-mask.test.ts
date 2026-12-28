import '../src/style.css'
import { afterEach, expect, test, vi } from 'vitest'
import { server } from 'vitest/browser'
import { render } from 'vitest-browser-vue'
import { Transition, defineComponent, h, nextTick, shallowRef, withDirectives } from 'vue'
import { vScrollMask } from '../src/directives/vScrollMask'

const frame = () => new Promise(requestAnimationFrame)
// The fade comes from the observer's first report, after layout: read it in the next frame.
const firstReport = () => frame().then(frame)

// A screenshot of the element, read pixel by pixel in CSS pixels.
async function pixelsOf(el: HTMLElement) {
  const { page } = await import('vitest/browser')
  const base64 = await page.screenshot({ element: el, save: false })
  const image = new Image()
  image.src = `data:image/png;base64,${base64}`
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = image.width
  canvas.height = image.height
  const context = canvas.getContext('2d')!
  context.drawImage(image, 0, 0)
  const scale = image.width / el.offsetWidth
  return (x: number, y: number) => [
    ...context.getImageData(Math.round(x * scale), Math.round(y * scale), 1, 1).data,
  ]
}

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
  await firstReport()
  await nextTick()
  const el = screen.container.querySelector<HTMLElement>('[data-testid="scroller"]')!

  expect(el.classList.contains('scroll-fade-x')).toBe(true)
  expect(el.classList.contains('scroll-fade-manual')).toBe(true)
  expect(el.style.getPropertyValue('--fade-left-end')).toBe('calc(var(--fade-size) * 0)')
  expect(el.style.getPropertyValue('--fade-right-start')).toBe('calc(100% - var(--fade-size) * 1)')

  el.scrollLeft = el.scrollWidth
  el.dispatchEvent(new Event('scroll'))
  expect(el.style.getPropertyValue('--fade-left-end')).toBe('calc(var(--fade-size) * 1)')
  expect(el.style.getPropertyValue('--fade-right-start')).toBe('calc(100% - var(--fade-size) * 0)')

  // Unmounted, it keeps its look for a leaving panel, but stops following the scroll.
  screen.unmount()
  el.scrollLeft = 0
  el.dispatchEvent(new Event('scroll'))
  expect(el.style.getPropertyValue('--fade-left-end')).toBe('calc(var(--fade-size) * 1)')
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
  await firstReport()
  const el = screen.container.querySelector<HTMLElement>('[data-testid="scroller"]')!
  expect(el.classList.contains('scroll-fade-x')).toBe(true)
  on.value = false
  await nextTick()
  expect(el.classList.contains('scroll-fade-x')).toBe(false)
  expect(el.classList.contains('scroll-fade-manual')).toBe(false)
  expect(el.style.getPropertyValue('--fade-left-end')).toBe('')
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
  await firstReport()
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
  await firstReport()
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
  await firstReport()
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
  await firstReport()
  const el = screen.container.querySelector<HTMLElement>('[data-testid="scroller"]')!
  expect(el.classList.contains('scroll-fade')).toBe(false)
  // Past the ResizeObserver's first callback, which would otherwise catch the change by chance.
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  // A scrollbar that's always there keeps the box from resizing, so only the content changes.
  // Change the child's style directly, as a child component's own re-render would.
  el.firstElementChild!.setAttribute('style', 'height: 600px')
  await vi.waitFor(() => expect(el.classList.contains('scroll-fade')).toBe(true))
})

test('the box keeps its border solid where its content fades, left to right and right to left', async () => {
  for (const dir of ['ltr', 'rtl']) {
    const screen = await mountScroller('y', {
      dir,
      style: '; width: 200px; border: 10px solid rgb(255 0 0); background: rgb(0 0 255)',
    })
    await firstReport()
    const el = screen.container.querySelector<HTMLElement>('[data-testid="scroller"]')!
    const pixels = await pixelsOf(el)
    const at = (x: number, y: number) => pixels(x, y).join()
    // The bottom border, and the sides beside the fading edge: as drawn.
    expect(at(110, el.offsetHeight - 3)).toBe('255,0,0,255')
    expect(at(3, el.offsetHeight - 14)).toBe('255,0,0,255')
    expect(at(el.offsetWidth - 3, el.offsetHeight - 14)).toBe('255,0,0,255')
    // The blue content just inside it fades out to the white page.
    expect(pixels(110, el.offsetHeight - 12)[0]).toBeGreaterThan(100)
    screen.unmount()
  }
})

// Firefox clips a mask to square corners, so there the fade reaches a thick border's curve.
test.skipIf(server.browser === 'firefox')(
  "a rounded box keeps its corners' border solid while its top edge fades",
  async () => {
    const screen = await mountScroller('y', {
      style: '; width: 200px; border: 4px solid rgb(255 0 0); border-radius: 24px',
    })
    const el = screen.container.querySelector<HTMLElement>('[data-testid="scroller"]')!
    el.scrollTop = 100
    await firstReport()
    await firstReport()
    const pixels = await pixelsOf(el)
    // On the border's curve, inside the padding box's square corner.
    expect(pixels(8, 8).join()).toBe('255,0,0,255')
    expect(pixels(el.offsetWidth - 9, 8).join()).toBe('255,0,0,255')
    screen.unmount()
  },
)

test('a small box fades at least 2rem of each edge; a tall one 9% of it', async () => {
  for (const [height, band] of [
    [128, 32],
    [600, 54],
  ] as const) {
    const screen = await mountScroller('y', {
      style: `; height: ${height}px; background: rgb(0 0 255)`,
    })
    const el = screen.container.querySelector<HTMLElement>('[data-testid="scroller"]')!
    ;(el.firstElementChild as HTMLElement).style.height = '5000px'
    await firstReport()
    const pixels = await pixelsOf(el)
    // The bottom fade starts `band` px from the edge: solid just above it, partly faded inside it.
    expect(pixels(50, height - band - 2)[0]).toBe(0)
    expect(pixels(50, height - band / 2)[0]).toBeGreaterThan(40)
    screen.unmount()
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
  await firstReport()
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
  await firstReport()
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
  await firstReport()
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
  await firstReport()
  await frame()
  const el = screen.getByTestId('scroller').element() as HTMLElement
  expect(el.scrollHeight).toBeGreaterThan(el.clientHeight)
  expect(el.classList.contains('scroll-fade')).toBe(false)
})

test('a long list keeps its bottom fade until its last 40px, however long it is', async () => {
  const screen = await mountScroller('y', { style: ';height: 200px; background: rgb(0 0 255)' })
  await firstReport()
  const el = screen.getByTestId('scroller').element() as HTMLElement
  ;(el.firstElementChild as HTMLElement).style.height = '20000px'
  await frame()
  const bottomRed = async () => (await pixelsOf(el))(50, el.clientHeight - 4)[0]!
  // 1,000px from the end, within the old "last tenth": rows still lie below, so the fade shows.
  el.scrollTop = el.scrollHeight - el.clientHeight - 1000
  await vi.waitFor(async () => expect(await bottomRed()).toBeGreaterThan(100))
  el.scrollTop = el.scrollHeight
  await vi.waitFor(async () => expect(await bottomRed()).toBe(0))
})

test.each(['x', 'y'] as const)(
  'near the end of the scroll the %s fade still reaches the edge, with no blank strip',
  async (axis) => {
    const wide = axis === 'x'
    const Scroller = defineComponent({
      setup: () => () =>
        withDirectives(
          h(
            'div',
            {
              'data-testid': 'scroller',
              style: `overflow: auto; scrollbar-width: none; ${wide ? 'width: 400px; height: 40px' : 'width: 40px; height: 400px'}`,
            },
            h('div', {
              style: `background: #000; ${wide ? 'width: 1000px; height: 40px' : 'height: 1000px'}`,
            }),
          ),
          [[vScrollMask, axis]],
        ),
    })
    const screen = await render(Scroller)
    await firstReport()
    const el = screen.container.querySelector<HTMLElement>('[data-testid="scroller"]')!
    el.scrollTo(wide ? { left: 595 } : { top: 595 })
    await firstReport()
    await firstReport()
    const at = await pixelsOf(el)
    // 3px in from the edge: some of the black shows through.
    const [red] = wide ? at(396, 20) : at(20, 396)
    expect(red).toBeLessThan(250)
  },
)

test('.fixed fades both ends of a box that does not scroll, and watches nothing', async () => {
  const observe = vi.spyOn(ResizeObserver.prototype, 'observe')
  const on = shallowRef<boolean | 'x'>('x')
  render(
    defineComponent({
      setup: () => () =>
        withDirectives(
          h(
            'div',
            {
              'data-testid': 'belt',
              style: 'width: 200px; height: 20px; overflow: hidden; background: rgb(255 0 0)',
            },
            h('div', { style: 'width: 1000px; height: 20px; transform: translateX(-100px)' }),
          ),
          [[vScrollMask, on.value, '', { fixed: true }]],
        ),
    }),
  )
  const belt = document.querySelector<HTMLElement>('[data-testid=belt]')!
  document.body.style.background = '#fff'
  const green = async () => {
    const at = await pixelsOf(belt)
    return [at(2, 10)[1]!, at(100, 10)[1]!, at(197, 10)[1]!]
  }
  const [left, middle, right] = await green()
  expect(left).toBeGreaterThan(200)
  expect(middle).toBeLessThan(5)
  expect(right).toBeGreaterThan(200)
  expect(observe.mock.calls.some(([el]) => el === belt)).toBe(false)

  on.value = false
  await nextTick()
  expect(await green()).toEqual([0, 0, 0])
  expect(belt.className).toBe('')
  document.body.style.background = ''
})

test('a class of yours that comes and goes on the box leaves its fade', async () => {
  const busy = shallowRef(false)
  const box = (id: string, modifiers: Record<string, boolean>) =>
    withDirectives(
      h(
        'div',
        {
          'data-testid': id,
          class: { busy: busy.value },
          style: 'width: 200px; height: 100px; overflow: auto',
        },
        h('div', { style: 'height: 900px' }),
      ),
      [[vScrollMask, undefined, '', modifiers]],
    )
  render(
    defineComponent({
      setup: () => () => h('div', [box('live', {}), box('fixed', { fixed: true })]),
    }),
  )
  await firstReport()
  const masks = () =>
    ['live', 'fixed'].map(
      (id) => getComputedStyle(document.querySelector(`[data-testid=${id}]`)!).maskImage !== 'none',
    )
  expect(masks()).toEqual([true, true])
  for (const now of [true, false]) {
    busy.value = now
    await nextTick()
    await firstReport()
    expect(masks()).toEqual([true, true])
  }
})
