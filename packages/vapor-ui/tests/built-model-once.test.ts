// Built `vael-ui/vapor`: a wrapper's v-model answers its panel and re-emits once. Run `pnpm build` first.
import { expect, test } from 'vitest'
import { createVaporApp } from 'vue'
import ModelOnceVaporRoot from './fixtures/ModelOnceVaporRoot.vue'

test('Vapor Drawer: Escape emits update:open once while the parent has not answered', async () => {
  const calls: boolean[] = []
  const host = document.createElement('div')
  document.body.appendChild(host)
  const app = createVaporApp(ModelOnceVaporRoot, { calls })
  app.mount(host)
  try {
    await new Promise((resolve) => setTimeout(resolve, 400))
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    )
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect(calls).toEqual([false])
  } finally {
    app.unmount()
    host.remove()
  }
})
