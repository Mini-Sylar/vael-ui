// Springs and tweens given what they can't use: a NaN, a call outside a component.
import { afterEach, expect, test, vi } from 'vitest'
import { createSpring } from '../src/motion/useSpringValue'
import { useTween } from '../src/motion/useTween'

const frames = (n: number) =>
  new Promise<void>((resolve) => {
    const next = (left: number) => (left ? requestAnimationFrame(() => next(left - 1)) : resolve())
    next(n)
  })
afterEach(() => vi.restoreAllMocks())

test('a spring sent to NaN stays where it is and stops asking for frames', async () => {
  const seen: number[] = []
  const spring = createSpring(10, {}, (value) => seen.push(value))
  spring.set(Number.NaN)
  await frames(3)
  expect(spring.isAnimating).toBe(false)
  expect(spring.value).toBe(10)
  // It still moves to a real target afterwards.
  spring.set(20)
  await frames(60)
  expect(spring.value).toBeCloseTo(20, 1)
  expect(seen.some(Number.isNaN)).toBe(false)
  spring.destroy()
})

test('a spring jumped to NaN recovers on its next real target', async () => {
  const spring = createSpring(0)
  spring.jump(Number.NaN)
  spring.set(5)
  await frames(60)
  expect(spring.value).toBeCloseTo(5, 1)
  expect(spring.isAnimating).toBe(false)
  spring.destroy()
})

test('useTween outside a component or scope does not warn', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const shown = useTween(() => 4)
  expect(shown.value).toBe(4)
  expect(warn).not.toHaveBeenCalled()
})
