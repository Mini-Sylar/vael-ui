// A v-tooltip in a v-if branch whose row turns into another kind: no stale read of its value.
import '../../ui/src/style.css'
import { expect, test } from 'vitest'
import { createVaporApp, nextTick } from 'vue'
import Root from './fixtures/TooltipBranchVaporRoot.vue'

test('Vapor: v-tooltip in a v-if branch is stopped before its value goes stale', async () => {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const errors: unknown[] = []
  const app = createVaporApp(Root)
  app.config.errorHandler = (err) => void errors.push(err)
  const root = app.mount(host) as unknown as { text: string }
  try {
    expect(host.querySelector('.mention')?.textContent).toBe('@grace')
    root.text = 'Thanks @grac, hi'
    await nextTick()
    await nextTick()
    expect(errors).toEqual([])
    expect(host.querySelector('.mention')).toBeNull()
    expect(host.querySelector('.line')!.textContent).toBe('Thanks @grac, hi')
  } finally {
    app.unmount()
    host.remove()
  }
})
