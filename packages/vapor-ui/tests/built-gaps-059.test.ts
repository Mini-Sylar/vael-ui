// The 0.5.9 parts and switches through the BUILT vapor bundle.
import '../../ui/src/style.css'
import { expect, test, vi } from 'vitest'
import { createVaporApp } from 'vue'
import Gaps059VaporRoot from './fixtures/Gaps059VaporRoot.vue'

test('Vapor: ui.inner, motion off, theme ui merge, link underline, ghost Select, Sortable ui.content', async () => {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const app = createVaporApp(Gaps059VaporRoot)
  app.mount(host)
  try {
    const row = host.querySelector<HTMLElement>('[data-testid="row"]')!
    expect(row.querySelector('.ui-button-inner')!.classList.contains('row-inner')).toBe(true)
    expect(row.getAttribute('data-motion')).toBe('off')
    expect(row.classList.contains('themed')).toBe(true)
    expect(row.classList.contains('local')).toBe(true)
    const link = host.querySelector<HTMLElement>('[data-testid="link"]')!
    expect(getComputedStyle(link).textDecorationLine).toBe('none')
    await vi.waitFor(() => expect(host.querySelector('.ui-select-trigger')).not.toBeNull())
    const trigger = host.querySelector<HTMLElement>('.ui-select-trigger')!
    expect(trigger.classList.contains('ui-select-trigger--ghost')).toBe(true)
    expect(trigger.hasAttribute('data-disabled')).toBe(true)
    expect(host.querySelectorAll('.ui-sortable-content.row-content')).toHaveLength(2)
  } finally {
    app.unmount()
  }
})
