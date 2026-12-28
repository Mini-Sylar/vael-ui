// A closed popover sets up as little as it can: its panel's parts wait for the first open.
import '../src/style.css'
import { beforeEach, expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, nextTick, shallowRef } from 'vue'
import Popover from '../src/components/Popover/Popover.vue'

beforeEach(() => {
  for (const el of document.querySelectorAll('.ui-popover-positioner')) el.remove()
})

const trigger = () => h('button', { type: 'button' }, 'Open')
const slots = { trigger, default: () => 'Body' }

// A Teleport leaves two empty text nodes in its target.
const bodyAnchors = () =>
  [...document.body.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE).length

test('the first closed popover sets its panel up in idle time, still rendering nothing; the rest keep none', async () => {
  const names: string[] = []
  const tally = {
    beforeMount(this: { $: { type: { __name?: string } } }) {
      names.push(this.$.type.__name ?? '')
    },
  }
  const before = bodyAnchors()
  await render(() => h(Popover as never, { motion: false, openOnTriggerClick: true }, slots), {
    global: { mixins: [tally] },
  })
  expect(names).not.toContain('PopoverPanel')
  await vi.waitFor(() => expect(names).toContain('PopoverPanel'))
  await nextTick()
  expect(bodyAnchors()).toBe(before)
  expect(document.querySelector('.ui-popover-positioner')).toBeNull()

  // Its code is compiled now, so another has nothing to gain from it.
  names.length = 0
  await render(() => h(Popover as never, { motion: false, openOnTriggerClick: true }, slots), {
    global: { mixins: [tally] },
  })
  await new Promise((resolve) => setTimeout(resolve, 300))
  expect(names).toContain('Popover')
  expect(names).not.toContain('PopoverPanel')
})

test('closed popovers mount no Teleport; forceMount still does', async () => {
  const before = bodyAnchors()
  const screen = await render(
    defineComponent({
      setup: () => () =>
        Array.from({ length: 10 }, () =>
          h(Popover as never, { motion: false, openOnTriggerClick: true }, slots),
        ),
    }),
  )
  await nextTick()
  expect(bodyAnchors()).toBe(before)
  screen.unmount()
  await render(() => h(Popover as never, { forceMount: true }, slots))
  expect(document.querySelector('.ui-popover-positioner')).not.toBeNull()
})

test('a closed popover sets up a fixed number of watchers', async () => {
  const popover = shallowRef<{ $: { scope: { deps?: { nextDep?: unknown } } } }>()
  await render(() =>
    h(Popover as never, { ref: popover, motion: false, openOnTriggerClick: true }, slots),
  )
  await nextTick()
  let effects = 0
  for (let link = popover.value!.$.scope.deps; link; link = link.nextDep as typeof link) effects++
  // Was 21, when the trigger's MutationObserver was a watcher of its own beside the trigger's.
  // Then 19, while its motion set up a watcher per job before it ever opened.
  expect(effects).toBeLessThanOrEqual(15)
})

test('the first open plays the enter, and every open after it too', async () => {
  const open = shallowRef(false)
  await render(
    () =>
      h(
        Popover as never,
        {
          open: open.value,
          openOnTriggerClick: true,
          'onUpdate:open': (v: boolean) => (open.value = v),
        },
        slots,
      ),
    { global: { stubs: { transition: false } } },
  )
  const moving = () =>
    (document.querySelector('.ui-popover-panel')?.getAnimations({ subtree: true }).length ?? 0) > 0
  for (let round = 0; round < 2; round++) {
    open.value = true
    await vi.waitFor(() => expect(moving()).toBe(true))
    open.value = false
    await vi.waitFor(() => expect(document.querySelector('.ui-popover-panel')).toBeNull())
  }
})

test('a trigger that changes while closed is still the one the panel opens from', async () => {
  const label = shallowRef('One')
  const open = shallowRef(false)
  await render(() =>
    h(
      Popover as never,
      { open: open.value, motion: false, openOnTriggerClick: true },
      {
        trigger: () => h('button', { type: 'button', key: label.value }, label.value),
        default: () => 'Body',
      },
    ),
  )
  label.value = 'Two'
  await nextTick()
  const button = document.querySelector('.ui-popover-trigger button')!
  expect(button.textContent).toBe('Two')
  await vi.waitFor(() => expect(button.getAttribute('aria-expanded')).toBe('false'))
  open.value = true
  await vi.waitFor(() => expect(button.getAttribute('aria-expanded')).toBe('true'))
  await vi.waitFor(() => expect(document.querySelector('.ui-popover-panel')).not.toBeNull())
})

test('mounting 200 closed Selects, Popovers and Menus reads no layout; opening one still places it', async () => {
  const { default: Select } = await import('../src/components/Select/Select.vue')
  const { default: Menu } = await import('../src/components/Menu/Menu.vue')
  const style = vi.spyOn(window, 'getComputedStyle')
  const rect = vi.spyOn(Element.prototype, 'getBoundingClientRect')
  const open = shallowRef(false)
  try {
    await render(() =>
      h('div', [
        h(
          Popover as never,
          { open: open.value, motion: false, openOnTriggerClick: true, class: 'last' },
          {
            trigger: () => h('button', { type: 'button', id: 'last' }, 'Last'),
            default: () => 'Body',
          },
        ),
        ...Array.from({ length: 200 }, () =>
          h(Select as never, { items: ['a', 'b'], modelValue: 'a', 'aria-label': 'x' }),
        ),
        ...Array.from({ length: 200 }, () =>
          h(Popover as never, { motion: false, openOnTriggerClick: true }, slots),
        ),
        ...Array.from({ length: 200 }, () =>
          h(Menu as never, { items: [{ label: 'a' }] }, { trigger }),
        ),
      ]),
    )
    await new Promise((resolve) => setTimeout(resolve, 50))
    // Was 401 style reads: one per Popover and Menu trigger, each forcing a layout.
    expect(style).toHaveBeenCalledTimes(0)
    expect(rect).toHaveBeenCalledTimes(0)
  } finally {
    style.mockRestore()
    rect.mockRestore()
  }
  const button = document.getElementById('last')!
  expect(button.getAttribute('aria-expanded')).toBe('false')
  open.value = true
  const positioner = () =>
    document.querySelector<HTMLElement>('.last.ui-popover-panel')?.parentElement
  await vi.waitFor(() => expect(positioner()?.style.visibility).toBe('visible'))
  const at = button.getBoundingClientRect()
  const panel = positioner()!.getBoundingClientRect()
  expect(Math.abs(panel.top - (at.bottom + 8))).toBeLessThanOrEqual(1)
})

test('mounting 200 closed Comboboxes and 200 DatePickers forces no layout; the text overlay still lines up', async () => {
  const { default: Combobox } = await import('../src/components/Combobox/Combobox.vue')
  const { default: DatePicker } = await import('../src/components/DatePicker/DatePicker.vue')
  const style = vi.spyOn(window, 'getComputedStyle')
  const rect = vi.spyOn(Element.prototype, 'getBoundingClientRect')
  try {
    await render(() =>
      h('div', [
        ...Array.from({ length: 200 }, () =>
          h(Combobox as never, { items: ['a', 'b'], placeholder: 'Pick', 'aria-label': 'x' }),
        ),
        ...Array.from({ length: 200 }, () => h(DatePicker as never, { 'aria-label': 'x' })),
      ]),
    )
    await nextTick()
    // Was 800 style and 800 rect reads in mount, each forcing a layout; the overlay now measures after it.
    expect(style).toHaveBeenCalledTimes(0)
    expect(rect).toHaveBeenCalledTimes(0)
  } finally {
    style.mockRestore()
    rect.mockRestore()
  }
  const input = document.querySelector<HTMLInputElement>('.ui-input-el[data-ui-display]')!
  const overlay = input.parentElement!.querySelector<HTMLElement>('.ui-input-display')!
  await vi.waitFor(() => {
    const css = getComputedStyle(input)
    const left =
      input.getBoundingClientRect().left +
      Number.parseFloat(css.borderLeftWidth) +
      Number.parseFloat(css.paddingLeft)
    expect(Math.abs(overlay.getBoundingClientRect().left - left)).toBeLessThan(0.5)
    expect(getComputedStyle(overlay).fontSize).toBe(css.fontSize)
  })
})
