// A consumer's `<style scoped>` reaches vael-ui's teleported panels and Sortable's floating copy.
import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { userEvent } from 'vitest/browser'
import { defineComponent, h, shallowRef, withDirectives } from 'vue'
import Button from '../src/components/Button/Button.vue'
import CascadeSelect from '../src/components/CascadeSelect/CascadeSelect.vue'
import Drawer from '../src/components/Drawer/Drawer.vue'
import DialogHost from '../src/components/DialogHost/DialogHost.vue'
import Toaster from '../src/components/Toaster/Toaster.vue'
import TooltipHost from '../src/components/TooltipHost/TooltipHost.vue'
import { vTooltip } from '../src/directives/vTooltip'
import { openDialog } from '../src/composables/useDialogService'
import ScopedPanelsFixture from './fixtures/ScopedPanelsFixture.vue'
import ScopedRootsFixture from './fixtures/ScopedRootsFixture.vue'
import ScopedPartsFixture from './fixtures/ScopedPartsFixture.vue'
import { toast } from '../src/composables/useToast'
import Select from '../src/components/Select/Select.vue'
import Popover from '../src/components/Popover/Popover.vue'

const PLAIN = 'rgb(1, 2, 3)'
const DEEP = 'rgb(4, 5, 6)'
const outline = (selector: string) => {
  const el = document.querySelector<HTMLElement>(selector)
  return el ? getComputedStyle(el).outlineColor : null
}
const frame = () => new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)))

const cases = [
  ['dialog', '.my-dialog', '.my-dialog-body'],
  ['popover', '.my-popover', '.my-popover-body'],
  ['select', '.my-select', '.my-select-option'],
  ['tooltip', '.my-tip', '.my-tip-text'],
] as const

test.each(cases)(
  'plain scoped and :deep() classes style the %s panel',
  async (show, plain, deep) => {
    await render(ScopedPanelsFixture, { props: { show } })
    await vi.waitFor(() => {
      expect(outline(plain)).toBe(PLAIN)
      expect(outline(deep)).toBe(DEEP)
    })
  },
)

const parts = [
  ['Dialog', 'dialog', ['.p-header', '.p-title', '.p-body', '.p-footer']],
  ['Drawer', 'drawer', ['.p-body']],
  ['BottomSheet', 'sheet', ['.p-handle', '.p-content']],
  ['Popover', 'popover', ['.p-body']],
  ['Select', 'select', ['.p-list', '.p-option']],
  ['Menu', 'menu', ['.p-body', '.p-icon']],
  ['CommandPalette', 'palette', ['.p-input', '.p-item']],
  ['ColorPicker', 'color', ['.p-presets']],
  ['Tour callout', 'tour', ['.p-panel']],
] as const

// Every `ui` part inside a teleported overlay takes a plain scoped class, not only its panel.
test.each(parts)("a plain scoped class styles %s's inner parts", async (_, show, selectors) => {
  await render(ScopedPartsFixture, { props: { show } })
  await vi.waitFor(() => {
    for (const selector of selectors) expect(outline(selector), selector).toBe(PLAIN)
  })
  // A component of yours inside keeps its own parts to itself.
  const label = document.querySelector('.ui-dialog-body .ui-button-label')
  if (label) expect(label.getAttributeNames().filter((n) => n.startsWith('data-v-'))).toEqual([])
})

test("a plain scoped class styles a toast's parts", async () => {
  await render(ScopedPartsFixture, { props: { show: 'toaster' } })
  toast('Saved')
  await vi.waitFor(() => expect(outline('.p-title')).toBe(PLAIN))
  toast.dismiss()
})

const roots = [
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
] as const

// A multi-root component's outer element gets the scope Vue only gives a single root.
test.each(roots)('a plain scoped class styles the %s', async (_, selector) => {
  await render(ScopedRootsFixture)
  await vi.waitFor(() => expect(outline(selector)).toBe(PLAIN))
})

test("a scoped :deep() rule styles Sortable's floating drag copy, and the copy leaves no carrier", async () => {
  const screen = await render(ScopedPanelsFixture)
  const handle = screen.container.querySelector<HTMLElement>('.ui-sortable-handle')!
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

test.each([
  [
    'Drawer',
    '.ui-dialog-panel',
    () => h(Drawer as never, { open: true, motion: false }, () => 'Body'),
  ],
  [
    'CascadeSelect',
    '.ui-menu-panel',
    () =>
      h(CascadeSelect as never, {
        open: true,
        'aria-label': 'City',
        items: [{ label: 'Accra', value: 'accra' }],
      }),
  ],
] as const)(
  "%s's inner panel carries the scope of the component that used it",
  async (_, panel, child) => {
    const Owner = defineComponent({ __scopeId: 'data-v-owner', setup: () => child })
    await render(Owner)
    await vi.waitFor(() =>
      expect(document.querySelector(panel)?.hasAttribute('data-v-owner')).toBe(true),
    )
  },
)

test("a component that is its scoped parent's root carries both scopes, to its panel and its trigger", async () => {
  const Inner = defineComponent({
    __scopeId: 'data-v-inner',
    setup: () => () =>
      h(
        Popover as never,
        { open: true, openOnTriggerClick: true, motion: false },
        { trigger: () => 'Open', default: () => 'Body' },
      ),
  })
  const Outer = defineComponent({ __scopeId: 'data-v-outer', setup: () => () => h(Inner) })
  await render(Outer)
  const ids = (selector: string) =>
    document
      .querySelector(selector)
      ?.getAttributeNames()
      .filter((name) => name.startsWith('data-v-'))
      .sort()
  await vi.waitFor(() => expect(ids('.ui-popover-panel')).toEqual(['data-v-inner', 'data-v-outer']))
  await vi.waitFor(() =>
    expect(ids('.ui-popover-trigger')).toEqual(['data-v-inner', 'data-v-outer']),
  )
})

test("openDialog in a component's setup carries that component's scope, and only to its own dialog", async () => {
  const open = shallowRef(false)
  const Opener = defineComponent({
    __scopeId: 'data-v-opener',
    setup() {
      openDialog(
        defineComponent(() => () => 'Mine'),
        { ui: { panel: 'mine' } },
      )
      return () => null
    },
  })
  await render(() => [h(DialogHost), open.value ? null : h(Opener)])
  await vi.waitFor(() => expect(document.querySelector('.mine')).not.toBeNull())
  // Opened from a handler, with no component running: no scope.
  openDialog(
    defineComponent(() => () => 'Theirs'),
    { ui: { panel: 'theirs' } },
  )
  await vi.waitFor(() => expect(document.querySelector('.theirs')).not.toBeNull())
  expect(document.querySelector('.mine')!.hasAttribute('data-v-opener')).toBe(true)
  expect(document.querySelector('.theirs')!.hasAttribute('data-v-opener')).toBe(false)
})

test("TooltipHost carries the shown target's scope, and drops it for the next target", async () => {
  await render(() => [
    h(TooltipHost as never, { openDelay: 0, closeDelay: 0 }),
    withDirectives(h('button', { class: 'a', 'data-v-a': '' }, 'A'), [[vTooltip, 'A tip']]),
    withDirectives(h('button', { class: 'b' }, 'B'), [[vTooltip, 'B tip']]),
  ])
  const panel = () => document.querySelector('.ui-tooltip-panel')
  await userEvent.hover(document.querySelector('.a')!)
  await vi.waitFor(() => expect(panel()?.hasAttribute('data-v-a')).toBe(true))
  await userEvent.hover(document.querySelector('.b')!)
  await vi.waitFor(() => expect(panel()?.textContent).toContain('B tip'))
  expect(panel()!.hasAttribute('data-v-a')).toBe(false)
})

test('an app without scoped styles gets no scope attributes on its panels', async () => {
  await render(() => [
    h(Toaster),
    h(Drawer as never, { open: true, motion: false, title: 'T' }, () => 'Body'),
    h(Button, null, () => 'x'),
    h(Select as never, { items: [], 'aria-label': 'Status' }),
  ])
  const panelAttrs = [
    ...document.querySelectorAll(
      '.ui-toaster, .ui-toaster *, .ui-select, .ui-select *, .ui-dialog, .ui-dialog *',
    ),
  ].flatMap((el) => [...el.attributes].map((a) => a.name).filter((n) => n.startsWith('data-v-')))
  expect(panelAttrs).toEqual([])
})
