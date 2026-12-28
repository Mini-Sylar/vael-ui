import { afterEach, expect, test } from 'vitest'
import { cleanup, render } from 'vitest-browser-vue'
import { defineComponent, h, nextTick, ref, withDirectives } from 'vue'
import { animate, vAnimate } from '../src/motion'

afterEach(() => cleanup())

const box = () => document.querySelector<HTMLElement>('.auto-box')
const frame = () => new Promise(requestAnimationFrame)

/** Its height on each drawn frame until it has stayed at `end` a while. */
async function heights(end: number): Promise<number[]> {
  const out: number[] = []
  let rested = 0
  for (let i = 0; i < 240 && rested < 8; i++) {
    out.push(box()?.getBoundingClientRect().height ?? 0)
    rested = Math.abs(out.at(-1)! - end) < 0.5 ? rested + 1 : 0
    await frame()
  }
  return out
}
/** Sizes on the way, not only the two ends. */
const between = (all: number[]) => new Set(all.filter((v) => v > 2 && v < 38).map(Math.round)).size

const TIMINGS = [
  ['a spring', { spring: 'smooth' }],
  ['a duration', { duration: 300 }],
] as const

function mount(value: () => object, shown = ref(true), tall = ref(40)) {
  render(
    defineComponent(
      () => () =>
        shown.value
          ? withDirectives(
              h('div', { class: 'auto-box', style: 'overflow: hidden' }, [
                h('div', { style: `height: ${tall.value}px` }),
              ]),
              [[vAnimate, value() as never]],
            )
          : null,
    ),
  )
}

test.each(TIMINGS)('a height of `auto` is eased to and from, on %s', async (_, timing) => {
  const open = ref(false)
  const tall = ref(40)
  mount(() => ({ animate: { height: open.value ? 'auto' : '0px' }, ...timing }), undefined, tall)
  await nextTick()
  expect(box()!.offsetHeight).toBe(0)
  open.value = true
  await nextTick()
  expect(between(await heights(40))).toBeGreaterThan(3)
  // It rests at `auto`, not at the height it had then.
  tall.value = 90
  await nextTick()
  expect(box()!.offsetHeight).toBe(90)
  tall.value = 40
  await nextTick()
  open.value = false
  await nextTick()
  expect(between(await heights(0))).toBeGreaterThan(3)
})

test('a size no longer held eases back to its own', async () => {
  const small = ref(true)
  const tall = ref(40)
  const value = () => ({
    animate: { opacity: 1, ...(small.value && { height: '0px' }) },
    duration: 300,
  })
  mount(value, undefined, tall)
  await nextTick()
  expect(box()!.offsetHeight).toBe(0)
  await frame()
  small.value = false
  await nextTick()
  expect(between(await heights(40))).toBeGreaterThan(3)
  tall.value = 90
  await nextTick()
  expect(box()!.offsetHeight).toBe(90)
})

test.each(TIMINGS)('an element coming in grows to its own height, on %s', async (_, timing) => {
  const shown = ref(false)
  const tall = ref(40)
  mount(() => ({ initial: { height: '0px', opacity: 0 }, appear: true, ...timing }), shown, tall)
  shown.value = true
  await nextTick()
  const seen = await heights(40)
  expect(Math.min(...seen)).toBeLessThan(5)
  expect(between(seen)).toBeGreaterThan(3)
  tall.value = 90
  await nextTick()
  expect(box()!.offsetHeight).toBe(90)
})

test('animate() eases to a height of `auto` and rests there', async () => {
  const tall = ref(40)
  mount(() => ({}), undefined, tall)
  box()!.style.height = '0px'
  const run = animate(box()!, { height: 'auto' }, { duration: 300 })
  expect(between(await heights(40))).toBeGreaterThan(3)
  await run.finished
  tall.value = 90
  await nextTick()
  expect(box()!.offsetHeight).toBe(90)
})
