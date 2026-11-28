import '../src/style.css'
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, nextTick, shallowRef } from 'vue'
import BottomSheet from '../src/components/BottomSheet/BottomSheet.vue'
import type { DialogMotion } from '../src/motion/types'

const timing = { duration: 400, easing: 'linear' } as const
const fade: DialogMotion = {
  ...timing,
  initial: { panel: { opacity: 0 } },
  exit: { panel: { opacity: { value: 0, ...timing } } },
}

const frame = () => new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)))
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const panel = () => document.querySelector<HTMLElement>('.ui-bottom-sheet-panel')!
const opacity = () => Number(getComputedStyle(panel()).opacity)
const top = () => panel().getBoundingClientRect().top

function mount(motion?: DialogMotion) {
  const open = shallowRef(false)
  render(
    defineComponent(
      () => () =>
        h(BottomSheet, {
          open: open.value,
          'onUpdate:open': (value: boolean) => (open.value = value),
          motion,
          'aria-label': 'Sheet',
        }),
    ),
    { global: { stubs: { transition: false } } },
  )
  return open
}

async function reopen(open: { value: boolean }) {
  open.value = true
  await nextTick()
  await frame()
  await frame()
}

test('a sheet reopened mid-exit fades back from where it is', async () => {
  const open = mount(fade)
  open.value = true
  await wait(600)
  open.value = false
  await wait(200)
  const before = opacity()
  expect(before).toBeLessThan(0.8)
  await reopen(open)
  // The drag's snap reset leaves the fade running, so it never restarts from hidden.
  expect(opacity()).toBeGreaterThan(before - 0.15)
})

test('the built-in slide reopened mid-exit rises from where it is', async () => {
  const open = mount()
  open.value = true
  await wait(800)
  const rest = top()
  open.value = false
  await wait(100)
  const before = top()
  expect(before).toBeGreaterThan(rest + 5)
  await reopen(open)
  expect(top()).toBeLessThan(before + 30)
})
