// A parent that declines a toggle, through the BUILT vapor bundle.
import '../../ui/src/style.css'
import { userEvent } from 'vitest/browser'
import { expect, test } from 'vitest'
import { createVaporApp } from 'vue'
import ControlledTogglesVaporRoot from './fixtures/ControlledTogglesVaporRoot.vue'

test('Vapor: declined Checkbox, Switch and Radio put the native inputs back on the model', async () => {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const app = createVaporApp(ControlledTogglesVaporRoot)
  app.mount(host)
  try {
    const box = host.querySelector<HTMLInputElement>('.ui-checkbox-input')!
    await userEvent.click(box)
    expect(box.checked).toBe(false)
    expect(box.indeterminate).toBe(true)
    const sw = host.querySelector<HTMLInputElement>('.ui-switch-input')!
    await userEvent.click(sw)
    expect(sw.checked).toBe(false)
    const [a, b] = host.querySelectorAll<HTMLInputElement>('.ui-radio-input')
    await userEvent.click(b!)
    expect(b!.checked).toBe(false)
    expect(a!.checked).toBe(true)
  } finally {
    app.unmount()
    host.remove()
  }
})
