// useFloatingPosition places a panel once its lazily loaded positioning code arrives.
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, shallowRef } from 'vue'
import { isVirtualElement, useFloatingPosition } from '../src/composables/useFloatingPosition'
import type { UseFloatingPositionOptions } from '../src/composables/useFloatingPosition'

function mount(extra: Partial<UseFloatingPositionOptions> = {}) {
  const reference = shallowRef<HTMLElement | null>(null)
  const floating = shallowRef<HTMLElement | null>(null)
  let placed!: ReturnType<typeof useFloatingPosition>
  const Probe = defineComponent({
    setup() {
      placed = useFloatingPosition({
        referenceEl: reference,
        floatingEl: floating,
        active: true,
        ...extra,
      })
      return () => [
        h('button', {
          ref: (el) => (reference.value = el as HTMLElement | null),
          style: 'position: absolute; top: 100px; left: 100px; width: 80px; height: 20px',
        }),
        h('div', {
          ref: (el) => (floating.value = el as HTMLElement | null),
          style: { ...placed.positionerStyle.value, width: '40px', height: '30px' },
        }),
      ]
    },
  })
  return { render: () => render(Probe), placed: () => placed }
}

test('a panel open from mount is placed below its trigger, growing from the trigger centre', async () => {
  const probe = mount({ sideOffset: 4, maxHeightCap: 50, matchReferenceWidth: true })
  await probe.render()
  const placed = probe.placed()
  await vi.waitFor(() => expect(placed.positionerStyle.value.visibility).toBe('visible'))
  const style = placed.positionerStyle.value
  expect(style.position).toBe('absolute')
  expect(style.top).toBe('124px')
  expect(style.left).toBe('120px')
  expect(style['--ui-anchor-inline-size']).toBe('80px')
  expect(placed.placement.value).toBe('bottom')
  expect(placed.transformOrigin.value).toBe('20px 0px')
  expect(placed.maxHeight.value).toBe(50)
})

test('holdFacingEdge pins the edge that faces the trigger', async () => {
  const probe = mount({ side: 'top', align: 'end', holdFacingEdge: true })
  await probe.render()
  const placed = probe.placed()
  await vi.waitFor(() => expect(placed.positionerStyle.value.visibility).toBe('visible'))
  const style = placed.positionerStyle.value
  expect(placed.placement.value).toBe('top-end')
  expect(style.top).toBe('auto')
  expect(style.left).toBe('auto')
  expect(style.bottom).toMatch(/px$/)
  expect(style.right).toMatch(/px$/)
  expect(placed.transformOrigin.value).toBe('0px 30px')
})

test('a trigger in a sticky bar gets a fixed panel, so scrolling the page does not carry it away', async () => {
  const reference = shallowRef<HTMLElement | null>(null)
  const floating = shallowRef<HTMLElement | null>(null)
  let placed!: ReturnType<typeof useFloatingPosition>
  const Probe = defineComponent({
    setup() {
      placed = useFloatingPosition({ referenceEl: reference, floatingEl: floating, active: true })
      return () => [
        h('header', { style: 'position: sticky; top: 0; height: 40px' }, [
          h('button', {
            ref: (el) => (reference.value = el as HTMLElement | null),
            style: 'width: 80px; height: 20px',
          }),
        ]),
        h('div', {
          ref: (el) => (floating.value = el as HTMLElement | null),
          style: { ...placed.positionerStyle.value, width: '40px', height: '30px' },
        }),
      ]
    },
  })
  await render(Probe)
  await vi.waitFor(() => expect(placed.positionerStyle.value.visibility).toBe('visible'))
  expect(placed.positionerStyle.value.position).toBe('fixed')
})

test('a virtual reference (the caret) is placed from its rect, and update() follows it', async () => {
  const host = document.createElement('div')
  document.body.append(host)
  let rect = new DOMRect(200, 150, 0, 18)
  const caret = { getBoundingClientRect: () => rect, contextElement: host }
  const floating = shallowRef<HTMLElement | null>(null)
  let placed!: ReturnType<typeof useFloatingPosition>
  const Probe = defineComponent({
    setup() {
      placed = useFloatingPosition({
        referenceEl: shallowRef(caret),
        floatingEl: floating,
        active: true,
        align: 'start',
        sideOffset: 4,
      })
      return () =>
        h('div', {
          ref: (el) => (floating.value = el as HTMLElement | null),
          style: { ...placed.positionerStyle.value, width: '40px', height: '30px' },
        })
    },
  })
  render(Probe)
  await vi.waitFor(() => expect(placed.positionerStyle.value.visibility).toBe('visible'))
  expect(placed.positionerStyle.value.top).toBe('172px')
  expect(placed.positionerStyle.value.left).toBe('200px')
  rect = new DOMRect(260, 190, 0, 18)
  await placed.update()
  expect(placed.positionerStyle.value.top).toBe('212px')
  expect(placed.positionerStyle.value.left).toBe('260px')
  host.remove()
})

test('an SVG element is an element, not a rect', () => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'circle')
  expect(isVirtualElement(svg)).toBe(false)
  expect(isVirtualElement(document.createRange())).toBe(true)
  expect(isVirtualElement({ getBoundingClientRect: () => new DOMRect() })).toBe(true)
})
