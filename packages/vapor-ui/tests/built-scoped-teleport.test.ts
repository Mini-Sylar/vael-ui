// A consumer's `<style scoped>` reaches teleported panels and Sortable's drag copy, through the BUILT vapor bundle.
import '../../ui/src/style.css'
import { afterEach, expect, test, vi } from 'vitest'
import { createVaporApp } from 'vue'
import ScopedPanelsVaporRoot from './fixtures/ScopedPanelsVaporRoot.vue'
import ScopedRootsVaporRoot from './fixtures/ScopedRootsVaporRoot.vue'
import ScopedWrappersVaporRoot from './fixtures/ScopedWrappersVaporRoot.vue'
import ScopedPartsVaporRoot from './fixtures/ScopedPartsVaporRoot.vue'

const PLAIN = 'rgb(1, 2, 3)'
const DEEP = 'rgb(4, 5, 6)'
const outline = (selector: string) => {
  const el = document.querySelector<HTMLElement>(selector)
  return el ? getComputedStyle(el).outlineColor : null
}
const frame = () => new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)))

let unmount: (() => void) | undefined
function mount(root: object, props: Record<string, unknown> = {}) {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const app = createVaporApp(root as never, props)
  app.mount(host)
  unmount = () => {
    app.unmount()
    host.remove()
  }
  return host
}
afterEach(() => unmount?.())

test.each([
  ['dialog', '.my-dialog', '.my-dialog-body'],
  ['popover', '.my-popover', '.my-popover-body'],
  ['select', '.my-select', '.my-select-option'],
  ['tooltip', '.my-tip', '.my-tip-text'],
] as const)(
  'Vapor: plain scoped and :deep() classes style the %s panel',
  async (show, plain, deep) => {
    mount(ScopedPanelsVaporRoot, { show })
    await vi.waitFor(() => {
      expect(outline(plain)).toBe(PLAIN)
      expect(outline(deep)).toBe(DEEP)
    })
  },
)

test.each([
  ['drawer', '.my-drawer'],
  ['cascade', '.my-cascade'],
] as const)(
  "Vapor: a scoped class reaches the %s's inner teleported panel",
  async (show, panel) => {
    mount(ScopedWrappersVaporRoot, { show })
    await vi.waitFor(() => expect(outline(panel)).toBe(PLAIN))
  },
)

test.each([
  ['Dialog', 'dialog', ['.p-header', '.p-title', '.p-body', '.p-footer']],
  ['Drawer', 'drawer', ['.p-body']],
  ['BottomSheet', 'sheet', ['.p-handle', '.p-content']],
  ['Popover', 'popover', ['.p-body']],
  ['Select', 'select', ['.p-list', '.p-option']],
  ['Menu item', 'menu', ['.p-icon']],
  ['CommandPalette', 'palette', ['.p-input', '.p-item']],
  ['ColorPicker', 'color', ['.p-presets']],
  ['Tour callout', 'tour', ['.p-panel']],
] as const)("Vapor: a plain scoped class styles %s's inner parts", async (_, show, selectors) => {
  mount(ScopedPartsVaporRoot, { show })
  await vi.waitFor(() => {
    for (const selector of selectors) expect(outline(selector), selector).toBe(PLAIN)
  })
})

test.each([
  ['Select trigger', '.my-select-trigger'],
  ['TreeSelect trigger', '.my-tree-trigger'],
  ['Combobox root', '.my-combobox'],
  ['Combobox class', '.my-combobox-class'],
  ['DatePicker class', '.my-date'],
  ['PasswordInput class', '.my-password'],
  ['Menu trigger', '.ui-menu-trigger'],
  ['Popover trigger', '.ui-popover-trigger'],
  ['ContextMenu trigger', '.ui-context-menu-trigger'],
  ['ConfigProvider class', '.my-provider'],
] as const)('Vapor: a plain scoped class styles the %s', async (_, selector) => {
  mount(ScopedRootsVaporRoot)
  await vi.waitFor(() => expect(outline(selector)).toBe(PLAIN))
})

test("Vapor: a scoped :deep() rule styles Sortable's floating drag copy", async () => {
  const host = mount(ScopedPanelsVaporRoot)
  await vi.waitFor(() => expect(host.querySelector('.ui-sortable-handle')).not.toBeNull())
  const handle = host.querySelector<HTMLElement>('.ui-sortable-handle')!
  const box = handle.getBoundingClientRect()
  const x = box.left + box.width / 2
  const y = box.top + box.height / 2
  handle.dispatchEvent(
    new PointerEvent('pointerdown', {
      bubbles: true,
      pointerId: 7,
      button: 0,
      clientX: x,
      clientY: y,
    }),
  )
  for (const dy of [12, 30]) {
    window.dispatchEvent(
      new PointerEvent('pointermove', { bubbles: true, pointerId: 7, clientX: x, clientY: y + dy }),
    )
    await frame()
  }
  await vi.waitFor(() => expect(outline('[data-sortable-preview]')).toBe(DEEP))
  window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 7 }))
  await vi.waitFor(() => expect(document.querySelector('[data-sortable-preview]')).toBeNull())
  expect(document.querySelector('[data-ui-scope]')).toBeNull()
})
