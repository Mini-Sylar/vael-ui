// `animate()` stopped, refused by the browser or repeating; `onStart` on a replay; scroll progress
// right to left.
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, shallowRef, useTemplateRef, withDirectives } from 'vue'
import type { ObjectDirective } from 'vue'
import { animate, settled, useScrollProgress, useScrollVelocity, vAnimate } from '../src/motion'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
function box() {
  const el = document.createElement('div')
  el.style.cssText = 'width:50px;height:50px'
  document.body.append(el)
  return el
}
const within = (work: PromiseLike<unknown>, ms: number) =>
  Promise.race([Promise.resolve(work).then(() => 'done'), wait(ms).then(() => 'stuck')])

test('stop() lets go: it stays where it was, nothing waits on it, and your style applies', async () => {
  const el = box()
  const run = animate(el, { x: 100, opacity: 0.2 }, { duration: 2000, easing: 'linear' })
  // Under way, however long its player takes to load.
  const x = () => Number.parseFloat(getComputedStyle(el).translate)
  await vi.waitFor(() => expect(x()).toBeGreaterThan(6), { timeout: 3000 })
  run.stop()
  expect(await within(run, 100)).toBe('done')
  const held = x()
  expect(held).toBeGreaterThan(5)
  expect(held).toBeLessThan(95)
  await wait(100)
  expect(x()).toBeCloseTo(held, 1)
  expect(el.getAnimations()).toHaveLength(0)
  expect(await within(settled(), 700)).toBe('done')
  expect(await within(settled(el), 700)).toBe('done')
  el.style.translate = '7px'
  expect(getComputedStyle(el).translate).toBe('7px')
})

test('stop() on a pseudo-element keeps what it shows', async () => {
  const el = box()
  const css = document.createElement('style')
  css.textContent = '.stops::after { content: ""; opacity: 0 }'
  document.head.append(css)
  el.className = 'stops'
  const run = animate(
    el,
    { opacity: [0, 1] },
    { duration: 2000, easing: 'linear', pseudoElement: '::after' },
  )
  const shown = () => Number(getComputedStyle(el, '::after').opacity)
  await vi.waitFor(() => expect(shown()).toBeGreaterThan(0.12), { timeout: 3000 })
  run.stop()
  const held = shown()
  expect(held).toBeGreaterThan(0.1)
  await wait(100)
  expect(shown()).toBeCloseTo(held, 2)
  expect(await within(settled(el), 700)).toBe('done')
  css.remove()
})

test('a timing the browser refuses still resolves', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const el = box()
  expect(await within(animate(el, { x: 9 }, { duration: 50, easing: 'nope(1)' }), 700)).toBe('done')
  expect(warn.mock.calls.flat().join()).toContain("animate() couldn't play")
  for (const duration of [-5, Number.NaN])
    expect(await within(animate(el, { x: 100 }, { duration }), 700)).toBe('done')
  expect(getComputedStyle(el).translate).toBe('100px')
  warn.mockRestore()
})

test('onRepeat reports the last repeat even when the page was too busy to see it', async () => {
  const seen: number[] = []
  const run = animate(
    box(),
    { x: [0, 10] },
    { duration: 60, repeat: 3, onRepeat: (n) => seen.push(n) },
  )
  await wait(120)
  for (const from = performance.now(); performance.now() - from < 200;);
  await run
  await wait(50)
  expect(seen.at(-1)).toBe(3)
  expect(seen).toEqual([...new Set(seen)].sort())
})

test('onStart runs once when a replay comes before its delay is up', async () => {
  const replay = shallowRef(0)
  const onStart = vi.fn()
  await render(() =>
    withDirectives(h('div', 'a'), [
      [
        vAnimate as ObjectDirective,
        { initial: { opacity: 0 }, delay: 0.3, duration: 50, replay: replay.value, onStart },
      ],
    ]),
  )
  await wait(100)
  replay.value++
  await wait(700)
  expect(onStart).toHaveBeenCalledTimes(1)
})

for (const dir of ['ltr', 'rtl'] as const)
  test(`horizontal scroll progress and speed run from the start, ${dir}`, async () => {
    let all = shallowRef(0) as Readonly<{ value: number }>
    let past = all
    let speed = all
    await render(
      defineComponent({
        setup() {
          const container = useTemplateRef<HTMLElement>('box')
          all = useScrollProgress(undefined, { container, axis: 'x' })
          past = useScrollProgress(useTemplateRef<HTMLElement>('item'), {
            container,
            axis: 'x',
            offset: ['start start', 'end start'],
          })
          speed = useScrollVelocity(container, { axis: 'x' })
          return () =>
            h(
              'div',
              {
                ref: 'box',
                class: `sc-${dir}`,
                dir,
                style: 'width:100px;overflow:auto;border:8px solid',
              },
              [
                h('div', { style: 'width:300px;height:10px' }, [
                  h('div', {
                    ref: 'item',
                    style: 'width:100px;height:10px;margin-inline-start:50px',
                  }),
                ]),
              ],
            )
        },
      }),
    )
    const el = document.querySelector(`.sc-${dir}`)!
    const to = (x: number) => (el.scrollLeft = dir === 'rtl' ? -x : x)
    await wait(50)
    expect(all.value).toBe(0)
    expect(past.value).toBe(0)
    to(100)
    await vi.waitFor(() => expect(speed.value).toBeGreaterThan(0))
    await vi.waitFor(() => expect(all.value).toBeCloseTo(0.5, 2))
    expect(past.value).toBeCloseTo(0.5, 2)
    to(200)
    await vi.waitFor(() => expect(all.value).toBeCloseTo(1, 2))
  })
