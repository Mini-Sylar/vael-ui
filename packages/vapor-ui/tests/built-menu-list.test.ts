// MenuList's indicator part and root tag, through the BUILT vapor bundle.
import '../../ui/src/style.css'
import { expect, test } from 'vitest'
import { createVaporApp } from 'vue'
import MenuListVaporRoot from './fixtures/MenuListVaporRoot.vue'

test('Vapor: MenuList ui.indicator and as="div"', () => {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const app = createVaporApp(MenuListVaporRoot)
  app.mount(host)
  try {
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
