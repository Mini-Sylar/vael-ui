// Built-in tabs underlined, through the BUILT vapor bundle.
import '../../ui/src/style.css'
import { expect, test } from 'vitest'
import { createVaporApp } from 'vue'
import TabsUnderlineVaporRoot from './fixtures/TabsUnderlineVaporRoot.vue'

test('Vapor: built-in tabs take indicator="underline"', () => {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const app = createVaporApp(TabsUnderlineVaporRoot)
  app.mount(host)
  try {
    const tablist = host.querySelector('[role="tablist"]')!
    expect(tablist.querySelectorAll('[role="tab"]')).toHaveLength(2)
    expect(tablist.querySelector('.ui-tabs-indicator--underline')).not.toBeNull()
    expect(tablist.querySelector('.ui-tabs-indicator--background')).toBeNull()
  } finally {
    app.unmount()
    host.remove()
  }
})
