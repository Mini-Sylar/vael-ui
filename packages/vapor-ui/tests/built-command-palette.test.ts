// Run `pnpm build` before this test — it consumes the built output, not source.
// Vapor hands the TransitionGroup ref over without `$el`; listEl must still be the list element.
import { expect, test, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { createVaporApp } from 'vue'
import CommandPaletteVaporRoot from './fixtures/CommandPaletteVaporRoot.vue'

test('listEl is the results list, and the list eases to its new height', async () => {
  const host = document.createElement('div')
  document.body.append(host)
  const app = createVaporApp(CommandPaletteVaporRoot)
  const root = app.mount(host) as unknown as { palette: { listEl: HTMLElement | null } }

  await vi.waitFor(() => expect(root.palette.listEl?.getAttribute('role')).toBe('listbox'))
  const list = root.palette.listEl!
  // The transition's own start event, not sampled frames: under load the frames can miss it.
  let eased = false
  list.addEventListener('transitionstart', (event) => {
    if (event.propertyName === 'block-size' || event.propertyName === 'height') eased = true
  })
  await userEvent.type(page.getByRole('combobox'), 'Item 1')

  await vi.waitFor(() => expect(eased).toBe(true))
  app.unmount()
  host.remove()
})

test("the panel doesn't ease the change the list already eases (one animation, not two racing)", async () => {
  const host = document.createElement('div')
  document.body.append(host)
  const app = createVaporApp(CommandPaletteVaporRoot)
  const root = app.mount(host) as unknown as { palette: { listEl: HTMLElement | null } }
  await vi.waitFor(() => expect(root.palette.listEl?.getAttribute('role')).toBe('listbox'))
  const panel = root.palette.listEl!.closest<HTMLElement>('.ui-dialog-panel')!
  await vi.waitFor(() => expect(panel.getAnimations()).toHaveLength(0))
  await new Promise((resolve) => setTimeout(resolve, 300))
  let resized = false
  const watch = () => {
    if (panel.getAnimations().some((a) => a.id === 'ui-size')) resized = true
    if (panel.isConnected) requestAnimationFrame(watch)
  }
  watch()
  await userEvent.type(page.getByRole('combobox'), 'Item 1')
  for (let i = 0; i < 10; i++) await new Promise(requestAnimationFrame)
  expect(resized).toBe(false)
  app.unmount()
  host.remove()
})
