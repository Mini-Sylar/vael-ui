// What a popover's open costs: its panel's ARIA defaults come from one cached object, not an attrs probe per render.
import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, nextTick, shallowRef } from 'vue'
import Popover from '../src/components/Popover/Popover.vue'

const slots = { trigger: () => h('button', { type: 'button' }, 'Open'), default: () => 'Body' }

test("opening and closing never probes the popover's attrs", async () => {
  const open = shallowRef(false)
  const popover = shallowRef<{ $: { attrs: object } }>()
  await render(() =>
    h(
      Popover as never,
      { ref: popover, open: open.value, motion: false, openOnTriggerClick: true, 'data-x': '' },
      slots,
    ),
  )
  await nextTick()
  // `key in attrs` for a key it lacks (`role`, `aria-label`) falls through to the prototype: count those.
  const attrs = popover.value!.$.attrs
  const proto = Object.getPrototypeOf(attrs) as object
  let probes = 0
  Object.setPrototypeOf(attrs, new Proxy(proto, { has: (t, k) => (probes++, Reflect.has(t, k)) }))
  try {
    for (let round = 0; round < 2; round++) {
      open.value = true
      await vi.waitFor(() => expect(document.querySelector('.ui-popover-panel')).not.toBeNull())
      open.value = false
      await vi.waitFor(() => expect(document.querySelector('.ui-popover-panel')).toBeNull())
    }
  } finally {
    Object.setPrototypeOf(attrs, proto)
  }
  expect(probes).toBe(0)
})

test("an open writes each of the panel's ARIA attributes once", async () => {
  const open = shallowRef(false)
  await render(() =>
    h(Popover as never, { open: open.value, motion: false, openOnTriggerClick: true }, slots),
  )
  await nextTick()
  const writes: [Element, string][] = []
  const setAttribute = Element.prototype.setAttribute
  Element.prototype.setAttribute = function (this: Element, name: string, value: string) {
    writes.push([this, name])
    return setAttribute.call(this, name, value)
  }
  try {
    open.value = true
    await vi.waitFor(() => expect(document.querySelector('.ui-popover-panel')).not.toBeNull())
    await new Promise((resolve) => setTimeout(resolve, 50))
  } finally {
    Element.prototype.setAttribute = setAttribute
  }
  const panel = document.querySelector('.ui-popover-panel')!
  const aria = writes.filter(([el, name]) => el === panel && /^(role|aria-|data-state)/.test(name))
  expect(panel.getAttribute('role')).toBe('dialog')
  // `role` goes in as a DOM property, so it isn't an attribute write.
  expect(aria.map(([, name]) => name).sort()).toEqual([
    'aria-labelledby',
    'aria-modal',
    'data-state',
  ])
})

test('a placement pass reads the offset parent and direction once, however many middlewares ask', async () => {
  const open = shallowRef(false)
  await render(() =>
    h(Popover as never, { open: open.value, motion: false, openOnTriggerClick: true }, slots),
  )
  await nextTick()
  const parent = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetParent')!
  const getComputed = window.getComputedStyle
  let parentReads = 0
  let styleReads = 0
  Object.defineProperty(HTMLElement.prototype, 'offsetParent', {
    ...parent,
    get() {
      parentReads++
      return parent.get!.call(this)
    },
  })
  window.getComputedStyle = (...args) => (styleReads++, getComputed(...args))
  try {
    open.value = true
    await vi.waitFor(() =>
      expect(document.querySelector<HTMLElement>('.ui-popover-positioner')?.style.visibility).toBe(
        'visible',
      ),
    )
  } finally {
    Object.defineProperty(HTMLElement.prototype, 'offsetParent', parent)
    window.getComputedStyle = getComputed
  }
  // Was 18 and 143, while flip, shift and size each read them again.
  expect(parentReads).toBeLessThanOrEqual(3)
  expect(styleReads).toBeLessThanOrEqual(80)
})
