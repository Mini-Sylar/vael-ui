// Sortable's ui.content part, through the BUILT vapor bundle.
import '../../ui/src/style.css'
import { expect, test } from 'vitest'
import { createVaporApp } from 'vue'
import SortableContentVaporRoot from './fixtures/SortableContentVaporRoot.vue'

test('Vapor: Sortable ui.content reaches each row', () => {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const app = createVaporApp(SortableContentVaporRoot)
  app.mount(host)
  try {
    expect(host.querySelectorAll('.ui-sortable-content.row-content')).toHaveLength(2)
  } finally {
    app.unmount()
  }
})
