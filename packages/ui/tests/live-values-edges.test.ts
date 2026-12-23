// Live values at their edges: a direction change, a value with a unit on a spring, useAnimate outside a component.
import { afterEach, expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, nextTick, shallowRef, withDirectives } from 'vue'
import { vAnimate } from '../src/motion/vAnimate'
import { useAnimate } from '../src/motion/animate'

const frame = () => new Promise(requestAnimationFrame)
afterEach(() => vi.restoreAllMocks())

test('a live x mirrors once the layout turns right-to-left', async () => {
  const x = shallowRef(10)
  const dir = shallowRef<'ltr' | 'rtl'>('ltr')
  const screen = await render(() =>
    h('div', { dir: dir.value }, [
      withDirectives(h('div', { 'data-p': '' }), [[vAnimate, { animate: { x } }]]),
    ]),
  )
  const el = screen.container.querySelector<HTMLElement>('[data-p]')!
  expect(el.style.translate).toBe('10px')
  dir.value = 'rtl'
  await nextTick()
  x.value = 20
  // Checked with the tick's other live values, before the next paint.
  await nextTick()
  expect(el.style.translate).toBe('-20px')
})

test('a live value with a unit follows its spring, unit kept', async () => {
  const x = shallowRef('0%')
  const screen = await render(() =>
    withDirectives(h('div', { 'data-p': '' }), [
      [vAnimate, { animate: { x: { value: x, spring: 'smooth' } } }],
    ]),
  )
  const el = screen.container.querySelector<HTMLElement>('[data-p]')!
  expect(el.style.translate).toBe('0%')
  x.value = '50%'
  await frame()
  await frame()
  const mid = Number.parseFloat(el.style.translate)
  expect(el.style.translate).toMatch(/%$/)
  expect(mid).toBeGreaterThan(0)
  expect(mid).toBeLessThan(50)
})

test('useAnimate outside a component or scope does not warn', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const { animate } = useAnimate()
  expect(typeof animate).toBe('function')
  expect(warn).not.toHaveBeenCalled()
})
