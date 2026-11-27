// Breadcrumb's separator slot with trailingSeparator, through the BUILT vapor bundle.
import '../../ui/src/style.css'
import { expect, test } from 'vitest'
import { createVaporApp } from 'vue'
import BreadcrumbSeparatorVaporRoot from './fixtures/BreadcrumbSeparatorVaporRoot.vue'

test('Vapor: #separator with trailingSeparator', () => {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const app = createVaporApp(BreadcrumbSeparatorVaporRoot)
  app.mount(host)
  try {
    const rows = Array.from(host.querySelectorAll('.ui-breadcrumb-list li'))
    expect(rows.map((li) => li.textContent!.trim())).toEqual(['Home', '/', 'Docs', '/'])
    expect(host.querySelector('.ui-breadcrumb svg')).toBeNull()
  } finally {
    app.unmount()
    host.remove()
  }
})
