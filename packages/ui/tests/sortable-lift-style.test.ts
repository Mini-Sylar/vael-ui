import '../src/style.css'
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, ref } from 'vue'
import Sortable from '../src/components/Sortable/Sortable.vue'
import { useSortableGroup } from '../src/composables/useSortableGroup'
const frame = () => new Promise(requestAnimationFrame)
const PROPS = [
  'backgroundColor',
  'borderTopWidth',
  'borderTopColor',
  'paddingTop',
  'paddingLeft',
  'color',
  'fontSize',
  'borderRadius',
  'boxShadow',
] as const
test.each(['card', 'plain'] as const)(
  'a row lifted across lists keeps its look, and drops the lift on release (%s)',
  async (variant) => {
    const cols = [ref([{ value: 'a1', label: 'A one' }]), ref([{ value: 'b1', label: 'B one' }])]
    const board = useSortableGroup({ onTransfer: () => {} })
    const screen = await render(() =>
      h(
        'div',
        { style: 'display:flex; gap:16px; padding:20px' },
        cols.map((c, i) =>
          h(
            'div',
            { style: 'inline-size: 200px; isolation: isolate' },
            h(Sortable as never, {
              items: c.value,
              group: board,
              groupId: `c${i}`,
              previewMode: 'element',
              variant,
              motion: false,
              class: 'my-list',
              ui: { item: 'my-row' },
            }),
          ),
        ),
      ),
    )
    const style = document.createElement('style')
    style.textContent = '.my-row { color: rgb(200, 0, 0); border-radius: 12px; }'
    document.head.append(style)
    const row = screen.container.querySelector<HTMLElement>('.ui-sortable-item')!
    const before = Object.fromEntries(PROPS.map((p) => [p, getComputedStyle(row)[p]]))
    const handle = row.querySelector<HTMLElement>('.ui-sortable-handle')!
    const b = handle.getBoundingClientRect()
    handle.dispatchEvent(
      new PointerEvent('pointerdown', {
        bubbles: true,
        pointerId: 61,
        button: 0,
        clientX: b.left + 4,
        clientY: b.top + 4,
      }),
    )
    const t = screen.container
      .querySelectorAll<HTMLElement>('.ui-sortable')[1]!
      .getBoundingClientRect()
    for (const [x, y] of [
      [b.left + 20, b.top + 4],
      [t.left + 60, t.top + 10],
    ]) {
      window.dispatchEvent(
        new PointerEvent('pointermove', { bubbles: true, pointerId: 61, clientX: x, clientY: y }),
      )
      await frame()
    }
    expect(row.matches(':popover-open')).toBe(true)
    const during = Object.fromEntries(PROPS.map((p) => [p, getComputedStyle(row)[p]]))
    window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 61 }))
    style.remove()
    // The grabbed look adds a shadow and the primary border; everything else stays.
    const { boxShadow: _a, borderTopColor: _b, ...restBefore } = before
    const { boxShadow: _c, borderTopColor: _d, ...restDuring } = during
    // variant="plain" lifts the held row onto a surface on purpose: its fill is meant to change.
    if (variant === 'plain') {
      delete (restBefore as Record<string, string>).backgroundColor
      delete (restDuring as Record<string, string>).backgroundColor
    }
    expect(restDuring).toEqual(restBefore)
    await frame()
    // Dropped (a transfer the page didn't apply): the row is back to its own look.
    expect(row.hasAttribute('data-sortable-lifted')).toBe(false)
    expect(row.matches(':popover-open')).toBe(false)
  },
)

// A magnified dock icon, a tilted card: its look comes along once, not on top of itself.
test.each(['clone', 'element'] as const)(
  'a scaled row is lifted at the size and place it had (%s)',
  async (previewMode) => {
    const screen = await render(() =>
      h(Sortable as never, {
        items: [
          { value: 'a', label: 'A' },
          { value: 'b', label: 'B' },
        ],
        handle: 'item',
        previewMode,
        variant: 'plain',
        style: 'inline-size: 200px; margin: 80px',
      }),
    )
    const row = screen.container.querySelector<HTMLElement>('.ui-sortable-item')!
    row.style.transform = 'scale(1.5)'
    row.style.transformOrigin = 'bottom center'
    const before = row.getBoundingClientRect()
    const at = { clientX: before.left + 30, clientY: before.top + 10 }
    const fire = (type: string, target: EventTarget, dy = 0) =>
      target.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          pointerId: 62,
          pointerType: 'mouse',
          button: 0,
          buttons: 1,
          clientX: at.clientX,
          clientY: at.clientY + dy,
        }),
      )
    fire('pointerdown', row)
    fire('pointermove', window, 12)
    await frame()
    const lifted = document.querySelector<HTMLElement>('[data-sortable-preview]') ?? row
    const now = lifted.getBoundingClientRect()
    expect(now.width).toBeCloseTo(before.width, 0)
    expect(now.height).toBeCloseTo(before.height, 0)
    expect(now.left).toBeCloseTo(before.left, 0)
    // And it goes with the pointer from there.
    fire('pointermove', window, 20)
    await frame()
    expect(lifted.getBoundingClientRect().top - now.top).toBeCloseTo(8, 0)
    fire('pointerup', window, 20)
  },
)

test("a held column's copy keeps its list scrolled where it was", async () => {
  const items = ref([{ value: 'a', label: 'Up next' }])
  const screen = await render(() =>
    h(
      Sortable as never,
      { items: items.value, handle: 'item', previewMode: 'clone', motion: false },
      {
        item: () =>
          h('div', [
            h('h3', 'Up next'),
            h(
              'div',
              {
                class: 'list',
                style: 'block-size: 100px; overflow: auto; scroll-behavior: smooth',
              },
              Array.from({ length: 30 }, (_, i) => h('p', { style: 'margin: 0' }, `Row ${i}`)),
            ),
          ]),
      },
    ),
  )
  const list = screen.container.querySelector<HTMLElement>('.list')!
  list.scrollTo({ top: 240, behavior: 'instant' })
  await frame()
  const title = screen.container.querySelector('h3')!
  const b = title.getBoundingClientRect()
  const at = { bubbles: true, pointerId: 62, button: 0, clientX: b.left + 6 }
  title.dispatchEvent(new PointerEvent('pointerdown', { ...at, clientY: b.top + 6 }))
  window.dispatchEvent(new PointerEvent('pointermove', { ...at, clientY: b.top + 30 }))
  await frame()
  const copy = document.querySelector<HTMLElement>('[data-sortable-preview] .list')!
  expect(copy).not.toBe(list)
  expect(copy.scrollTop).toBe(240)
  window.dispatchEvent(new PointerEvent('pointerup', { ...at, clientY: b.top + 30 }))
})
