// A list kept as plain data is replaced on a drop, not changed in place: the drop goes on as usual.
import '../src/style.css'
import { h, nextTick, shallowRef, withDirectives } from 'vue'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import Dock from '../src/components/Dock/Dock.vue'
import { vDraggable } from '../src/directives/vDraggable'

const frame = () => new Promise(requestAnimationFrame)
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))
const middle = (el: Element) => {
  const r = el.getBoundingClientRect()
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, size: r.width }
}
const send = (el: EventTarget, type: string, x: number, y: number) =>
  el.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      pointerId: 5,
      pointerType: 'mouse',
      button: 0,
      buttons: type === 'pointerup' ? 0 : 1,
      clientX: x,
      clientY: y,
    }),
  )

function list(rowStyle = '') {
  const items = shallowRef(['a', 'b', 'c'])
  const clicked = vi.fn()
  const screen = render({
    setup: () => () => {
      const order = [...items.value]
      return withDirectives(
        h(
          'ul',
          { style: 'display: flex; gap: 10px; padding: 0; margin: 40px; list-style: none' },
          items.value.map((id) =>
            h('li', {
              key: id,
              id: `row-${id}`,
              style: `width: 50px; height: 50px; background: teal; ${id === 'a' ? rowStyle : ''}`,
              onClick: clicked,
            }),
          ),
        ),
        [[vDraggable, { items: order, axis: 'x', onReorder: () => (items.value = order) }]],
      )
    },
  })
  return { items, clicked, screen }
}

test('the row lands from where it was let go, and the drag ends in no click', async () => {
  const { items, clicked } = list()
  const row = document.querySelector('#row-a')!
  const from = middle(row)
  send(row, 'pointerdown', from.x, from.y)
  for (const dx of [10, 40, 80]) send(window, 'pointermove', from.x + dx, from.y)
  await wait(300)
  send(window, 'pointerup', from.x + 80, from.y)
  await nextTick()
  // As the browser does, once the pointer is up.
  row.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
  expect(items.value).toEqual(['b', 'a', 'c'])
  expect(clicked).not.toHaveBeenCalled()
  expect(middle(row).x - from.x).toBeGreaterThan(65)
  await vi.waitFor(() => expect(middle(row).x - from.x).toBeCloseTo(60, 0), 3000)
})

test('a row drawn larger than its place makes room of the size of its place', async () => {
  list('transform: scale(1.5)')
  const [row, next] = [document.querySelector('#row-a')!, document.querySelector('#row-b')!]
  const [from, was] = [middle(row), middle(next)]
  send(row, 'pointerdown', from.x, from.y)
  for (const dx of [10, 40, 70]) send(window, 'pointermove', from.x + dx, from.y)
  await vi.waitFor(() => expect(middle(next).x - was.x).toBeCloseTo(-60, 0), 3000)
  send(window, 'pointercancel', from.x, from.y)
})

const APPS = ['Mail', 'Notes', 'Music', 'Maps', 'Chat'].map((label) => ({ label, value: label }))
function dock() {
  const items = shallowRef(APPS)
  const picked = vi.fn()
  render({
    setup: () => () => {
      const order = [...items.value]
      return h('div', { style: 'padding: 80px 20px; inline-size: 600px' }, [
        withDirectives(
          h(Dock as never, {
            items: items.value,
            tooltips: false,
            style: 'inline-size: fit-content',
            onSelect: picked,
          }),
          [[vDraggable, { items: order, axis: 'x', onReorder: () => (items.value = order) }]],
        ),
      ])
    },
  })
  const icon = (label: string) =>
    document.querySelector<HTMLElement>(`.ui-dock-item[aria-label="${label}"]:not([popover])`)!
  return { items, picked, icon }
}

test('icons put in another order keep the size they are drawn at', async () => {
  const { items, icon } = dock()
  await frame()
  await frame()
  const at = middle(icon('Mail'))
  send(icon('Mail'), 'pointermove', at.x, at.y)
  await vi.waitFor(() => expect(middle(icon('Mail')).size).toBeGreaterThan(70), 2000)
  const [mail, chat] = [middle(icon('Mail')).size, middle(icon('Chat')).size]
  items.value = [...APPS].reverse()
  await nextTick()
  expect(middle(icon('Mail')).size).toBeCloseTo(mail, 0)
  expect(middle(icon('Chat')).size).toBeCloseTo(chat, 0)
})

test('an icon dragged along a dock is let go at the size it has in the hand', async () => {
  const { items, icon, picked } = dock()
  await frame()
  await frame()
  const at = middle(icon('Mail'))
  send(icon('Mail'), 'pointermove', at.x, at.y)
  await vi.waitFor(() => expect(middle(icon('Mail')).size).toBeGreaterThan(74), 2000)
  const row = icon('Mail')
  send(row, 'pointerdown', at.x, at.y)
  for (let dx = 6; dx <= 66; dx += 6) {
    send(row, 'pointermove', at.x + dx, at.y)
    await frame()
  }
  await wait(500)
  const held = middle(document.querySelector('[data-sortable-preview]')!)
  send(row, 'pointerup', at.x + 66, at.y)
  await nextTick()
  await frame()
  const after = middle(icon('Mail'))
  expect(items.value[1]!.label).toBe('Mail')
  expect(Math.abs(after.size - held.size)).toBeLessThan(6)
  expect(Math.abs(after.x - held.x)).toBeLessThan(12)
  expect(picked).not.toHaveBeenCalled()
})

test('an icon flicked away is let go at the size it was held, though the dock is still catching up', async () => {
  const { icon } = dock()
  await frame()
  await frame()
  const at = middle(icon('Mail'))
  send(icon('Mail'), 'pointermove', at.x, at.y)
  await vi.waitFor(() => expect(middle(icon('Mail')).size).toBeGreaterThan(74), 2000)
  const row = icon('Mail')
  send(row, 'pointerdown', at.x, at.y)
  for (let dx = 30; dx <= 180; dx += 30) {
    send(row, 'pointermove', at.x + dx, at.y)
    await frame()
  }
  const held = middle(document.querySelector('[data-sortable-preview]')!)
  send(row, 'pointerup', at.x + 180, at.y)
  await nextTick()
  const after = middle(icon('Mail'))
  expect(Math.abs(after.size - held.size)).toBeLessThan(2)
  expect(Math.abs(after.x - held.x)).toBeLessThan(4)
})

test.each(['relative', 'static'])(
  'a centred %s list that closes in round its rows lands them where they go',
  async (position) => {
    const { items } = list()
    const [row, ul] = [document.querySelector('#row-a')!, document.querySelector('ul')!]
    ul.style.cssText += `; position: ${position}; margin: 40px auto; padding-inline: 60px; inline-size: fit-content`
    const from = middle(row)
    send(row, 'pointerdown', from.x, from.y)
    for (const dx of [10, 40, 85]) send(window, 'pointermove', from.x + dx, from.y)
    await wait(400)
    send(window, 'pointerup', from.x + 85, from.y)
    await nextTick()
    expect(items.value).toEqual(['b', 'a', 'c'])
    const seen: number[] = []
    for (let room = 60; room >= 0; room -= 5) {
      ul.style.paddingInline = `${room}px`
      await frame()
      seen.push(middle(row).x - from.x)
    }
    expect(Math.max(...seen)).toBeLessThan(80)
    expect(Math.min(...seen)).toBeGreaterThan(56)
    await vi.waitFor(() => expect(middle(row).x - from.x).toBeCloseTo(60, 0), 3000)
  },
)
