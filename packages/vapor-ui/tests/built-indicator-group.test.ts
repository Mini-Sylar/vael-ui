// The current page gliding between a MenuList and a Tree, through the BUILT vapor bundle.
import '../../ui/src/style.css'
import { expect, test, vi } from 'vitest'
import { createVaporApp } from 'vue'
import Root from './fixtures/IndicatorGroupVaporRoot.vue'
import { current } from './fixtures/indicatorGroupState'

// The flight is a copy of the highlight; the real one is hidden until it lands.
const flying = () => document.getAnimations().find((a) => a.id === 'ui-indicator-handoff')
const handoffOn = (el: Element | null | undefined) =>
  !!el && !!flying() && getComputedStyle(el).opacity === '0'
const settle = () => new Promise((r) => setTimeout(r, 80))

test('Vapor: the current page glides from a MenuList into a Tree and back', async () => {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const app = createVaporApp(Root)
  app.mount(host)
  try {
    await settle()
    current.value = 'p2'
    await vi.waitFor(() =>
      expect(handoffOn(host.querySelector('.ui-tree-row-highlight'))).toBe(true),
    )
    await settle()
    current.value = 'inbox'
    await vi.waitFor(() =>
      expect(handoffOn(host.querySelector('.ui-menu-list-indicator'))).toBe(true),
    )
  } finally {
    app.unmount()
    host.remove()
  }
})
