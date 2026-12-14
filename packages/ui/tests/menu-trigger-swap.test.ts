import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, shallowRef } from 'vue'
import Menu from '../src/components/Menu/Menu.vue'

test('a trigger that swaps its own button, with no Menu update, gets the popup state', async () => {
  const ready = shallowRef(false)
  // Its own state: the swap re-renders this component only, not the Menu.
  const Trigger = defineComponent(
    () => () =>
      ready.value
        ? h('button', { type: 'button', class: 'real' }, 'Actions')
        : h('span', 'Loading'),
  )
  await render(() =>
    h(Menu as never, { items: [{ label: 'Edit' }] }, { trigger: () => h(Trigger) }),
  )
  ready.value = true
  await vi.waitFor(() => {
    const button = document.querySelector('.real')!
    expect(button.getAttribute('aria-haspopup')).toBe('menu')
    expect(button.getAttribute('aria-expanded')).toBe('false')
  })
})
