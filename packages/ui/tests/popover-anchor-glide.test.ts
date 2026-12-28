import { expect, test, vi } from 'vitest'
import { page } from 'vitest/browser'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, nextTick, shallowRef } from 'vue'
import { Popover } from '../src'
import { loadAnchorGlide } from '../src/composables/lazyParts'

const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))

function setup(motion?: false) {
  const a = document.createElement('button')
  const b = document.createElement('button')
  a.style.cssText = 'position:fixed;left:20px;top:200px'
  b.style.cssText = 'position:fixed;left:400px;top:300px'
  document.body.append(a, b)
  const target = shallowRef<HTMLElement>(a)
  const App = defineComponent(
    () => () =>
      h(
        Popover as never,
        { triggerEl: target.value, open: true, motion, 'aria-label': 'Card' },
        () => 'card',
      ),
  )
  return { a, b, target, App }
}

test('an element triggerEl changing while open glides the panel there', async () => {
  const { b, target, App } = setup()
  const screen = await render(App)
  // Loaded as the panel sets up; a move before that jumps.
  await loadAnchorGlide()
  await frame()
  await frame()
  const positioner = document.querySelector<HTMLElement>('.ui-popover-positioner')!
  const before = positioner.getBoundingClientRect().x
  target.value = b
  await vi.waitFor(() =>
    expect(positioner.getAnimations().some((run) => run.id === 'ui-anchor-glide')).toBe(true),
  )
  // It starts back where it was: about the whole way across.
  const glide = positioner.getAnimations().find((run) => run.id === 'ui-anchor-glide')!
  const [dx] = String((glide.effect as KeyframeEffect).getKeyframes()[0]!.translate).split(' ')
  glide.cancel()
  const at = positioner.getBoundingClientRect().x + parseFloat(dx!)
  expect(Math.abs(parseFloat(dx!))).toBeGreaterThan(300)
  expect(Math.abs(at - before)).toBeLessThan(2)
  screen.unmount()
})

test('with motion: false it jumps', async () => {
  const { b, target, App } = setup(false)
  const screen = await render(App)
  await frame()
  await frame()
  const positioner = document.querySelector<HTMLElement>('.ui-popover-positioner')!
  target.value = b
  await nextTick()
  await frame()
  await frame()
  expect(positioner.getAnimations().some((run) => run.id === 'ui-anchor-glide')).toBe(false)
  screen.unmount()
})

test('content that swaps takes its size along, and lands under the new anchor', async () => {
  const { a, b, target } = setup()
  a.style.left = '300px'
  b.style.left = '700px'
  await page.viewport(1100, 700)
  const wide = (el: HTMLElement) => (el === a ? '400px' : '160px')
  const App = defineComponent(
    () => () =>
      h(
        Popover as never,
        { triggerEl: target.value, open: true, motion: { swap: 'sync' }, 'aria-label': 'Card' },
        () =>
          h('div', { key: wide(target.value), style: { inlineSize: wide(target.value) } }, 'view'),
      ),
  )
  const screen = await render(App, { global: { stubs: { transition: false } } })
  await new Promise((resolve) => setTimeout(resolve, 500))
  const panel = document.querySelector<HTMLElement>('.ui-popover-positioner')!
  const from = panel.getBoundingClientRect().width
  target.value = b
  await nextTick()
  const widths: number[] = []
  const end = performance.now() + 600
  while (performance.now() < end) {
    await frame()
    widths.push(panel.getBoundingClientRect().width)
  }
  const to = widths.at(-1)!
  expect(widths.filter((w) => w < from - 20 && w > to + 20).length).toBeGreaterThan(2)
  const box = panel.getBoundingClientRect()
  const at = b.getBoundingClientRect()
  expect(Math.abs(box.x + box.width / 2 - at.x - at.width / 2)).toBeLessThan(2)
  screen.unmount()
})
