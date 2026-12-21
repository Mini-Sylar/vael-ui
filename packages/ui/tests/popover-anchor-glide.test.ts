import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, nextTick, shallowRef } from 'vue'
import { Popover } from '../src'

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
