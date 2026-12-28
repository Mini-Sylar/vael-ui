// `reverse()` once it has played: its runs have let go, so they're taken up again and go back.
import '../src/style.css'
import { afterEach, expect, test } from 'vitest'
import { animate } from '../src/motion/animate'

afterEach(() => {
  document.body.innerHTML = ''
})
const box = () => {
  const el = document.createElement('div')
  el.style.cssText = 'width: 40px; height: 40px'
  document.body.append(el)
  return el
}
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const shownX = (el: HTMLElement) =>
  Number.parseFloat(getComputedStyle(el).translate.split(' ')[0]!) || 0
const linear = { duration: 200, easing: 'linear' } as const

test('one animation: back to where it began, and forward again', async () => {
  const el = box()
  const run = animate(el, { x: 100, opacity: [0.2, 1] }, linear)
  await run
  await wait(50)
  run.reverse()
  await wait(100)
  expect(shownX(el)).toBeGreaterThan(10)
  expect(shownX(el)).toBeLessThan(90)
  await wait(250)
  expect(shownX(el)).toBe(0)
  expect(getComputedStyle(el).opacity).toBe('0.2')
  expect(el.getAnimations()).toHaveLength(0)
  run.reverse()
  await wait(100)
  // It plays there, not jumps.
  expect(shownX(el)).toBeLessThan(90)
  await wait(250)
  expect(shownX(el)).toBe(100)
  expect(getComputedStyle(el).opacity).toBe('1')
})

test('a sequence goes back as one, the last step first, steps on one element included', async () => {
  const [a, b] = [box(), box()]
  const run = animate([
    [a, { x: 100 }, linear],
    [a, { x: 50 }, linear],
    [b, { x: 100, y: 20 }, linear],
  ])
  await run
  await wait(50)
  run.reverse()
  await wait(100)
  // The last step goes first; the others still sit at their ends.
  expect(shownX(b)).toBeLessThan(90)
  expect(shownX(a)).toBe(50)
  await wait(700)
  expect(shownX(a)).toBe(0)
  expect(shownX(b)).toBe(0)
})

test('a stagger goes back in the order it came, the last one first', async () => {
  const els = [box(), box(), box()]
  const run = animate(els, { x: 100 }, { ...linear, stagger: 0.15 })
  await run
  await wait(50)
  run.reverse()
  await wait(100)
  expect(shownX(els[2]!)).toBeLessThan(90)
  expect(shownX(els[0]!)).toBe(100)
  await wait(600)
  expect(els.map(shownX)).toEqual([0, 0, 0])
})

test('stopped, it stays; a new animation takes over from one going back', async () => {
  const el = box()
  const run = animate(el, { x: 100 }, linear)
  await run
  await wait(50)
  run.reverse()
  await wait(80)
  await animate(el, { x: 300 }, linear)
  await wait(50)
  expect(shownX(el)).toBe(300)
  run.stop()
  run.reverse()
  await wait(100)
  expect(shownX(el)).toBe(300)
})
