// useOverlayState: whether any vael-ui overlay is open, and whether a page-level modal one is.
import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, shallowRef } from 'vue'
import type { Component } from 'vue'
import { useOverlayState } from '../src/composables/useOverlayState'
import BottomSheet from '../src/components/BottomSheet/BottomSheet.vue'
import CommandPalette from '../src/components/CommandPalette/CommandPalette.vue'
import Dialog from '../src/components/Dialog/Dialog.vue'
import Drawer from '../src/components/Drawer/Drawer.vue'
import Editable from '../src/components/Editable/Editable.vue'
import Menu from '../src/components/Menu/Menu.vue'
import Popover from '../src/components/Popover/Popover.vue'
import Select from '../src/components/Select/Select.vue'
import Tooltip from '../src/components/Tooltip/Tooltip.vue'
import Tour from '../src/components/Tour/Tour.vue'

const items = [
  { label: 'One', value: 'one' },
  { label: 'Two', value: 'two' },
]
const trigger = { trigger: () => h('button', 'Open') }
const cases: Array<[string, Component, Record<string, unknown>, boolean, unknown?]> = [
  ['Dialog', Dialog as never, { 'aria-label': 'D' }, true],
  ['Dialog modal: false', Dialog as never, { 'aria-label': 'D', modal: false }, false],
  ['Drawer', Drawer, { title: 'D' }, true],
  ['BottomSheet', BottomSheet, { title: 'S' }, true],
  ['CommandPalette', CommandPalette as never, { items: [] }, true],
  ['Popover', Popover as never, { 'aria-label': 'P' }, false, trigger],
  ['Menu', Menu as never, { items }, false, trigger],
  ['Select', Select as never, { items, 'aria-label': 'S' }, false],
  ['Tour', Tour as never, { steps: [{ target: '#tour-target', title: 'T' }] }, true],
]

for (const [name, comp, props, modal, slots] of cases)
  test(`${name}: open counts, ${modal ? 'modal' : 'not modal'}, and closing clears it`, async () => {
    const open = shallowRef(false)
    let state!: ReturnType<typeof useOverlayState>
    await render(
      defineComponent(() => {
        state = useOverlayState()
        return () => [
          h('button', { id: 'tour-target' }, 'Target'),
          h(
            comp as never,
            { ...props, open: open.value, 'onUpdate:open': (v: boolean) => (open.value = v) },
            slots as never,
          ),
        ]
      }),
    )
    expect(state.isOpen.value).toBe(false)
    expect(state.isModalOpen.value).toBe(false)
    open.value = true
    await vi.waitFor(() => expect(state.isOpen.value).toBe(true))
    expect(state.isModalOpen.value).toBe(modal)
    open.value = false
    await vi.waitFor(() => expect(state.isOpen.value).toBe(false))
    expect(state.isModalOpen.value).toBe(false)
  })

test('a Dialog contained in a box is open but not a page-level modal', async () => {
  const box = shallowRef<HTMLElement | null>(null)
  let state!: ReturnType<typeof useOverlayState>
  await render(
    defineComponent(() => {
      state = useOverlayState()
      return () =>
        h('div', { ref: box, style: 'position: relative; height: 200px' }, [
          box.value
            ? h(Dialog as never, { open: true, container: box.value, 'aria-label': 'Boxed' })
            : null,
        ])
    }),
  )
  await vi.waitFor(() => expect(state.isOpen.value).toBe(true))
  expect(state.isModalOpen.value).toBe(false)
  expect(state.count.value).toBe(1)
})

test('count follows a Drawer and a Popover inside it, and a tooltip is not counted', async () => {
  const drawer = shallowRef(false)
  const popover = shallowRef(false)
  const tip = shallowRef(false)
  let state!: ReturnType<typeof useOverlayState>
  await render(
    defineComponent(() => {
      state = useOverlayState()
      return () => [
        h(
          Tooltip as never,
          { open: tip.value },
          { default: () => 'Tip', trigger: () => h('button', 'Hint') },
        ),
        h(
          Drawer,
          { title: 'D', open: drawer.value, 'onUpdate:open': (v: boolean) => (drawer.value = v) },
          {
            default: () =>
              h(
                Popover as never,
                {
                  'aria-label': 'P',
                  open: popover.value,
                  'onUpdate:open': (v: boolean) => (popover.value = v),
                },
                trigger,
              ),
          },
        ),
      ]
    }),
  )
  expect(state.count.value).toBe(0)
  tip.value = true
  await new Promise((r) => setTimeout(r, 100))
  expect(document.querySelector('[role="tooltip"]')).not.toBeNull()
  expect(state.count.value).toBe(0)
  tip.value = false
  drawer.value = true
  await vi.waitFor(() => expect(state.count.value).toBe(1))
  popover.value = true
  await vi.waitFor(() => expect(state.count.value).toBe(2))
  popover.value = false
  await vi.waitFor(() => expect(state.count.value).toBe(1))
  drawer.value = false
  await vi.waitFor(() => expect(state.count.value).toBe(0))
})

test('an Editable being edited is not an overlay', async () => {
  let state!: ReturnType<typeof useOverlayState>
  await render(
    defineComponent(() => {
      state = useOverlayState()
      return () => h(Editable as never, { modelValue: 'Name', editing: true, 'aria-label': 'Name' })
    }),
  )
  expect(document.querySelector('.ui-editable input, .ui-editable-input')).not.toBeNull()
  expect(state.isOpen.value).toBe(false)
})
