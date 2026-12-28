// A ScrollArea with nothing to scroll passes the wheel to the scroller around it; one that
// scrolls stops at its end instead of moving the page behind it.
import '../src/style.css'
import { expect, test } from 'vitest'
import { userEvent, server } from 'vitest/browser'
import { render } from 'vitest-browser-vue'
import { h, ref } from 'vue'
import ScrollArea from '../src/components/ScrollArea/ScrollArea.vue'

const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))

async function nested(rows: number, ui?: object) {
  const count = ref(rows)
  await render(() =>
    h('div', { 'data-testid': 'outer', style: 'height: 300px; overflow: auto' }, [
      h('div', { style: 'height: 100px' }),
      h(ScrollArea as never, { style: 'max-height: 160px', ui }, () =>
        Array.from({ length: count.value }, (_, i) =>
          h('p', { style: 'height: 40px; margin: 0' }, `Row ${i}`),
        ),
      ),
      h('div', { style: 'height: 600px' }),
    ]),
  )
  await frames()
  return {
    count,
    outer: document.querySelector<HTMLElement>('[data-testid="outer"]')!,
    viewport: document.querySelector<HTMLElement>('.ui-scroll-area-viewport')!,
  }
}

test('a ScrollArea whose content fits passes the wheel to the scroller around it', async () => {
  const { outer, viewport } = await nested(3)
  expect(viewport.scrollHeight).toBe(viewport.clientHeight)
  await userEvent.wheel(viewport, { delta: { y: 200 } })
  await expect.poll(() => outer.scrollTop).toBeGreaterThan(0)
})

// Firefox ignores `overscroll-behavior` for the wheel events a test sends, on a plain box too.

test.skipIf(server.browser === 'firefox')(
  'a ScrollArea that scrolls keeps the wheel at its end',
  async () => {
    const { outer, viewport } = await nested(10)
    viewport.scrollTop = viewport.scrollHeight
    await frames()
    await userEvent.wheel(viewport, { delta: { y: 200 } })
    await frames()
    await new Promise((r) => setTimeout(r, 200))
    expect(outer.scrollTop).toBe(0)
  },
)

test('content that grows past the box starts containing, and stops once it fits again', async () => {
  const { count, viewport } = await nested(3)
  expect(getComputedStyle(viewport).overscrollBehaviorY).toBe('auto')
  count.value = 10
  await frames()
  expect(getComputedStyle(viewport).overscrollBehaviorY).toBe('contain')
  count.value = 2
  await frames()
  expect(getComputedStyle(viewport).overscrollBehaviorY).toBe('auto')
})

test('your own overscroll-behavior wins', async () => {
  const { viewport } = await nested(10, { viewport: { style: { overscrollBehavior: 'none' } } })
  expect(getComputedStyle(viewport).overscrollBehaviorY).toBe('none')
})

test('a ScrollArea inside another follows its own content, not the outer one', async () => {
  await render(() =>
    h(ScrollArea as never, { style: 'max-height: 200px', 'data-testid': 'outer-area' }, () => [
      h(ScrollArea as never, { style: 'max-height: 80px' }, () =>
        h('p', { style: 'height: 40px; margin: 0' }, 'fits'),
      ),
      h('div', { style: 'height: 600px' }),
    ]),
  )
  await frames()
  const [outer, inner] = [...document.querySelectorAll<HTMLElement>('.ui-scroll-area-viewport')]
  expect(getComputedStyle(outer!).overscrollBehaviorY).toBe('contain')
  expect(getComputedStyle(inner!).overscrollBehaviorY).toBe('auto')
})
