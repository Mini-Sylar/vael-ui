import { describe, expect, it, vi } from 'vitest'
import { computed, effectScope, nextTick, ref } from 'vue'
import { followShared } from '../src/motion/followShared'

// A nested ConfigProvider's settings follow its parent's, as `source` follows `outer` here.
function provider() {
  const outer = ref(0)
  const read = vi.fn()
  const source = computed(() => (read(), outer.value))
  const follower = () => {
    const run = vi.fn()
    const scope = effectScope(true)
    scope.run(() => followShared(source, run))
    return { run, scope }
  }
  return { outer, read, follower }
}

describe('followShared', () => {
  it('lets go of the source with its last follower, so a nested provider can be freed', async () => {
    const { outer, read, follower } = provider()
    const [a, b] = [follower(), follower()]
    a.scope.stop()
    outer.value++
    await nextTick()
    expect(a.run).not.toHaveBeenCalled()
    expect(b.run).toHaveBeenCalledTimes(1)
    b.scope.stop()
    read.mockClear()
    outer.value++
    await nextTick()
    expect(read).not.toHaveBeenCalled()
  })

  it('follows again when a new one comes after the last has gone', async () => {
    const { outer, follower } = provider()
    follower().scope.stop()
    const next = follower()
    outer.value++
    await nextTick()
    expect(next.run).toHaveBeenCalledTimes(1)
  })
})
