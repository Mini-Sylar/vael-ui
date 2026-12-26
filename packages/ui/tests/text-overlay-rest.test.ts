// The text drawn over a field's input follows it with one observer, and renders nothing at rest.
import '../src/style.css'
import { h } from 'vue'
import { afterEach, expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import Combobox from '../src/components/Combobox/Combobox.vue'
import Input from '../src/components/Input/Input.vue'
import Textarea from '../src/components/Textarea/Textarea.vue'

const Native = window.ResizeObserver
afterEach(() => {
  window.ResizeObserver = Native
})

for (const [name, field] of [
  ['an animated Input', () => h(Input, { animated: true, placeholder: 'Name' })],
  ['an animated Textarea', () => h(Textarea, { animated: true, placeholder: 'Notes' })],
  ['a Combobox', () => h(Combobox as any, { items: [], placeholder: 'Country' })],
] as const)
  test(`${name} stops measuring once its text is in place`, async () => {
    let made = 0
    window.ResizeObserver = class extends Native {
      constructor(callback: ResizeObserverCallback) {
        super(callback)
        made++
      }
    }
    await render(field)
    await new Promise((done) => setTimeout(done, 200))
    const settled = made
    await new Promise((done) => setTimeout(done, 200))
    expect(made).toBe(settled)
    expect(settled).toBeLessThan(6)
  })
