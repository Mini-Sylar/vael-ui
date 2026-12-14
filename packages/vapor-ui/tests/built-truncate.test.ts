/**
 * v-truncate through the BUILT vapor bundle: Vapor writes a text update straight into the node it
 * made, so the directive must leave that node in place and follow it.
 */
import { userEvent } from 'vitest/browser'
import { expect, test, vi } from 'vitest'
import { createVaporApp } from 'vue'
import TruncateRoot from './fixtures/TruncateRoot.vue'

test('the built vapor bundle draws the middle tail, follows a new name, and plays a pass', async () => {
  const host = document.createElement('div')
  document.body.appendChild(host)
  let exposed: { rename: (next: string) => void } | undefined
  const app = createVaporApp(TruncateRoot, {
    ref: (value: unknown) => (exposed = value as typeof exposed),
  } as never)
  const instance = app.mount(host) as unknown as { rename: (next: string) => void }
  exposed ??= instance
  try {
    const middle = host.querySelector<HTMLElement>('[data-testid="vapor-middle"]')!
    await vi.waitFor(() => expect(middle.getAttribute('data-ui-truncate-tail')).toBe('l-v2.pdf'))

    exposed.rename('quarterly-report-final-draft-v9.pdf')
    await vi.waitFor(() => expect(middle.getAttribute('data-ui-truncate-tail')).toBe('t-v9.pdf'))
    expect(middle.textContent).toBe('quarterly-report-final-draft-v9.pdf')

    const label = host.querySelector<HTMLElement>('[data-testid="vapor-button"] .ui-button-label')!
    await vi.waitFor(() => expect(label.getAttribute('data-ui-truncate-tail')).toBe('t-v9.pdf'))

    const marquee = host.querySelector<HTMLElement>('[data-testid="vapor-marquee"]')!
    await userEvent.hover(marquee)
    await vi.waitFor(() => expect(marquee.hasAttribute('data-ui-truncate-run')).toBe(true))
  } finally {
    app.unmount()
  }
})
