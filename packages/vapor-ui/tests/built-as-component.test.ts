// `as` with a Vapor link component (and a vdom one through interop), through the BUILT vapor bundle.
import '../../ui/src/style.css'
import { expect, test, vi } from 'vitest'
import { createVaporApp, vaporInteropPlugin } from 'vue'
import AsComponentVaporRoot from './fixtures/AsComponentVaporRoot.vue'

test('Vapor: Button, Card, Breadcrumb and MenuList render a link component with its attrs', async () => {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const app = createVaporApp(AsComponentVaporRoot)
  app.use(vaporInteropPlugin)
  app.mount(host)
  const q = (id: string) => host.querySelector<HTMLElement>(`[data-testid="${id}"]`)!
  try {
    const button = q('button')
    expect(button.tagName).toBe('A')
    expect(button.getAttribute('href')).toBe('/docs')
    expect(button.classList.contains('ui-button')).toBe(true)
    expect(button.hasAttribute('role')).toBe(false)
    button.click()
    // Disabled: the link's own handler sees the click prevented.
    q('disabled').click()
    await vi.waitFor(() => expect(q('state').textContent).toBe('1 /docs'))
    expect(q('disabled').getAttribute('aria-disabled')).toBe('true')
    expect(q('vdom').tagName).toBe('A')
    expect(q('vdom').classList.contains('ui-button')).toBe(true)
    const card = q('card')
    expect(card.tagName).toBe('A')
    await vi.waitFor(() => expect(q('els').textContent).toBe('/docs /post'))
    await vi.waitFor(() => expect(card.classList.contains('ui-card--interactive')).toBe(true))
    expect(host.querySelector('.ui-breadcrumb-link')!.getAttribute('href')).toBe('/docs')
    const rows = host.querySelectorAll('a[data-menu-item]')
    expect([...rows].map((row) => row.getAttribute('href'))).toEqual(['/a', '/b'])
    expect(rows[1]!.getAttribute('aria-current')).toBe('page')
  } finally {
    app.unmount()
  }
})
