// useSpringValue under `motion: false` and reduced motion: `set` is there at once, as useTween's is.
import { defineComponent, h } from 'vue'
import { afterEach, expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import ConfigProvider from '../src/components/ConfigProvider/ConfigProvider.vue'
import { useSpringValue } from '../src/motion/useSpringValue'
import type { UseSpringValueReturn } from '../src/motion/useSpringValue'

afterEach(() => vi.restoreAllMocks())

async function spring(motion?: boolean) {
  let made!: UseSpringValueReturn
  const Child = defineComponent(() => ((made = useSpringValue(0)), () => h('i')))
  await render(defineComponent(() => () => h(ConfigProvider, { motion }, () => h(Child))))
  return made
}

test('it springs by default', async () => {
  const { value, set } = await spring()
  set(100)
  expect(value.value).toBeLessThan(100)
  await expect.poll(() => value.value).toBe(100)
})

test('with `motion: false` around it, it is there at once', async () => {
  const { value, set } = await spring(false)
  set(100, { velocity: 900 })
  expect(value.value).toBe(100)
})

test('under reduced motion it is there at once', async () => {
  const { value, set } = await spring()
  // The query is shared and cached: its answer is what changes.
  vi.spyOn(MediaQueryList.prototype, 'matches', 'get').mockReturnValue(true)
  set(100)
  expect(value.value).toBe(100)
})
