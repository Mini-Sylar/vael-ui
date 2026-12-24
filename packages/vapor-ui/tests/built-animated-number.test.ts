// Run `pnpm build` before this test — it consumes the built output, not source.
import { expect, test, vi } from 'vitest'
import { createVaporApp, nextTick } from 'vue'
import NumbersRoot from './fixtures/NumbersRoot.vue'

// Each rendered twice as it mounted, so TransitionGroup measured its digits: a layout per number.
test('numbers mount without measuring', async () => {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const measure = vi.spyOn(Element.prototype, 'getBoundingClientRect')
  const app = createVaporApp(NumbersRoot)
  try {
    app.mount(host)
    await nextTick()
    expect(host.querySelectorAll('.ui-animated-number')).toHaveLength(20)
    expect(measure).toHaveBeenCalledTimes(0)
  } finally {
    measure.mockRestore()
    app.unmount()
    host.remove()
  }
})
