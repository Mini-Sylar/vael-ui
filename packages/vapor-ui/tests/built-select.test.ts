// Select's ghost variant and disabled trigger, through the BUILT vapor bundle.
import '../../ui/src/style.css'
import { expect, test, vi } from 'vitest'
import { createVaporApp } from 'vue'
import SelectGhostVaporRoot from './fixtures/SelectGhostVaporRoot.vue'

test('Vapor: Select variant="ghost" and a disabled trigger', async () => {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const app = createVaporApp(SelectGhostVaporRoot)
  app.mount(host)
  try {
    await vi.waitFor(() => expect(host.querySelector('.ui-select-trigger')).not.toBeNull())
    const trigger = host.querySelector<HTMLElement>('.ui-select-trigger')!
    expect(trigger.classList.contains('ui-select-trigger--ghost')).toBe(true)
    expect(trigger.hasAttribute('data-disabled')).toBe(true)
  } finally {
    app.unmount()
  }
})
