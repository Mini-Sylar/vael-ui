// What plays a tween loads on first use. When it can't be fetched, the number still arrives.
import { expect, test, vi } from 'vitest'
import { effectScope, nextTick, shallowRef } from 'vue'
import { useTween } from '../src/motion/useTween'

vi.mock('../src/motion/animatePlay', () => {
  throw new Error('Failed to fetch dynamically imported module')
})

test('it jumps to the new value, and to the one after', async () => {
  const total = shallowRef(0)
  const scope = effectScope()
  const shown = scope.run(() => useTween(total, { duration: 300 }))!
  total.value = 100
  await vi.waitFor(() => expect(shown.value).toBe(100))
  total.value = 40
  await nextTick()
  total.value = 60
  await vi.waitFor(() => expect(shown.value).toBe(60))
  scope.stop()
})
