// Dragging in a long list moves only the rows someone can see; the rest go straight to their place.
import '../src/style.css'
import { afterEach, expect, test, vi } from 'vitest'
import { createApp, h, shallowRef } from 'vue'
import Sortable from '../src/components/Sortable/Sortable.vue'

const COUNT = 600
const frames = (n = 2) =>
  new Promise<void>((resolve) => {
    const step = () => (--n ? requestAnimationFrame(step) : resolve())
    requestAnimationFrame(step)
  })
afterEach(() => {
  document.body.innerHTML = ''
})

function mount() {
  const items = shallowRef(Array.from({ length: COUNT }, (_, id) => ({ id, title: `Song ${id}` })))
  const host = document.body.appendChild(document.createElement('div'))
  host.style.cssText = 'block-size: 400px; overflow: auto'
  const app = createApp({
    render: () =>
      h(
        Sortable as never,
        {
          items: items.value,
          'onUpdate:items': (next: typeof items.value) => (items.value = next),
          itemKey: 'id',
          labelKey: 'title',
          handle: 'item',
        },
        { item: ({ item }: { item: { title: string } }) => h('div', item.title) },
      ),
  })
  app.mount(host)
  const row = (id: number) => host.querySelector<HTMLElement>(`[data-value="${id}"]`)!
  const send = (type: string, target: EventTarget, y: number, x = 40) =>
    target.dispatchEvent(
      new PointerEvent(type, { bubbles: true, pointerId: 9, button: 0, clientX: x, clientY: y }),
    )
  return { items, host, row, send, unmount: () => app.unmount() }
}
const middle = (el: Element) => {
  const { top, height } = el.getBoundingClientRect()
  return top + height / 2
}
const moving = (host: HTMLElement) =>
  [...host.querySelectorAll('[data-sortable-item]')].filter((el) => el.getAnimations().length > 0)

test('a drop settles the rows near the screen, not all of them', async () => {
  const { items, host, row, send, unmount } = mount()
  await frames()
  send('pointerdown', row(1), middle(row(1)))
  const to = middle(row(4)) + 6
  send('pointermove', window, to - 8)
  await frames()
  send('pointermove', window, to)
  await frames()
  expect(moving(host).length).toBeLessThan(120)
  send('pointerup', window, to)
  await vi.waitFor(() => expect(items.value[1]!.id).not.toBe(1))
  await frames()
  const settling = host.querySelectorAll('[data-sortable-settling]').length
  expect(settling).toBeGreaterThan(3)
  expect(settling).toBeLessThan(120)
  await vi.waitFor(() => expect(host.querySelector('[data-sortable-settling]')).toBeNull(), 3000)
  unmount()
})

test('a row scrolled to during a drag is already in its place', async () => {
  const { host, row, send, unmount } = mount()
  await frames()
  const pitch = middle(row(1)) - middle(row(0))
  send('pointerdown', row(1), middle(row(1)))
  send('pointermove', window, 380)
  await frames()
  // Held at the bottom edge the list scrolls; the gap opens far past the rows measured near.
  await vi.waitFor(() => expect(host.scrollTop).toBeGreaterThan(3000), 6000)
  send('pointermove', window, 200)
  // Every step between neighbours is one row, but for the one gap the held row will fill.
  await vi.waitFor(() => {
    expect(moving(host)).toHaveLength(0)
    const box = host.getBoundingClientRect()
    const shown = [...host.querySelectorAll<HTMLElement>('[data-sortable-item]')]
      .filter((el) => el.dataset.value !== '1')
      .map(middle)
      .filter((y) => y > box.top && y < box.bottom)
    const steps = shown.slice(1).map((y, i) => Math.round((y - shown[i]!) / pitch))
    expect(steps.filter((step) => step === 2)).toHaveLength(1)
    expect(steps.every((step) => step === 1 || step === 2)).toBe(true)
  }, 3000)
  send('pointercancel', window, 200)
  unmount()
}, 15000)
