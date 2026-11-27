// Built-in tabs underlined, Breadcrumb's separator slot, MenuList's indicator part and root tag, through the BUILT vapor bundle.
import '../../ui/src/style.css'
import { expect, test } from 'vitest'
import { createVaporApp } from 'vue'
import NavGapsVaporRoot from './fixtures/NavGapsVaporRoot.vue'

test('Vapor: indicator="underline", #separator with trailingSeparator, MenuList ui.indicator and as', async () => {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const app = createVaporApp(NavGapsVaporRoot)
  app.mount(host)
  try {
    const tablist = host.querySelector('[role="tablist"]')!
    expect(tablist.querySelectorAll('[role="tab"]')).toHaveLength(2)
    expect(tablist.querySelector('.ui-tabs-indicator--underline')).not.toBeNull()
    expect(tablist.querySelector('.ui-tabs-indicator--background')).toBeNull()

    const rows = Array.from(host.querySelectorAll('.ui-breadcrumb-list li'))
    expect(rows.map((li) => li.textContent!.trim())).toEqual(['Home', '/', 'Docs', '/'])
    expect(host.querySelector('.ui-breadcrumb svg')).toBeNull()

    const list = host.querySelector<HTMLElement>('.ui-menu-list')!
    expect(list.tagName).toBe('DIV')
    expect(list.querySelector('.ui-menu-list-indicator')!.classList.contains('my-current')).toBe(
      true,
    )
  } finally {
    app.unmount()
    host.remove()
  }
})
