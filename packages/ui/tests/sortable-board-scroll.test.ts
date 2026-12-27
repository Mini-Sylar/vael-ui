// A board that scrolls sideways and stops short of the screen's edge, on a phone: the finger at the
// very edge of the screen is past the board's own edge.
import '../src/style.css'
import { afterEach, expect, test, vi } from 'vitest'
import { createApp, h, shallowRef } from 'vue'
import Sortable from '../src/components/Sortable/Sortable.vue'
import { useSortableGroup } from '../src/composables/useSortableGroup'

const frames = (n = 2) =>
  new Promise<void>((resolve) => {
    const step = () => (--n ? requestAnimationFrame(step) : resolve())
    requestAnimationFrame(step)
  })
let unmount = () => {}
afterEach(() => {
  unmount()
  document.body.innerHTML = ''
})

function mount(rows: number[], beside = false) {
  const lists = shallowRef(
    rows.map((length, list) => Array.from({ length }, (_, i) => ({ id: `${list}-${i}` }))),
  )
  const host = document.body.appendChild(document.createElement('div'))
  const app = createApp({
    setup() {
      const group = useSortableGroup({ onTransfer: () => {} })
      const column = (list: number) =>
        h('div', { style: 'flex: none; inline-size: 200px; block-size: 300px; overflow-y: auto' }, [
          h(
            Sortable as never,
            {
              items: lists.value[list],
              'onUpdate:items': (next: { id: string }[]) =>
                (lists.value = lists.value.map((old, i) => (i === list ? next : old))),
              itemKey: 'id',
              handle: 'item',
              group,
              groupId: list,
            },
            { item: ({ item }: { item: { id: string } }) => h('div', item.id) },
          ),
        ])
      return () => {
        const last = beside ? rows.length - 1 : rows.length
        return h('div', { style: 'display: flex' }, [
          beside ? column(last) : null,
          h(
            'div',
            {
              class: 'board',
              style:
                'display: flex; gap: 12px; margin-inline-start: 24px; inline-size: 300px; overflow-x: auto',
            },
            rows.slice(0, last).map((_, i) => column(i)),
          ),
        ])
      }
    },
  })
  app.mount(host)
  unmount = () => app.unmount()
  const board = host.querySelector<HTMLElement>('.board')!
  const send = (type: string, target: EventTarget, x: number, y: number) =>
    target.dispatchEvent(
      new PointerEvent(type, { bubbles: true, pointerId: 9, button: 0, clientX: x, clientY: y }),
    )
  const row = (id: string) => host.querySelector<HTMLElement>(`[data-value="${id}"]`)!
  const at = (el: Element): [number, number] => {
    const { left, top, width, height } = el.getBoundingClientRect()
    return [left + width / 2, top + height / 2]
  }
  return { board, send, row, at }
}

test('a board keeps scrolling with the pointer past its edge, both ways', async () => {
  const { board, send, row, at } = mount([3, 3, 3, 3])
  await frames()
  const [x, y] = at(row('0-1'))
  send('pointerdown', row('0-1'), x, y)
  const { left, right } = board.getBoundingClientRect()
  send('pointermove', window, right + 8, y)
  const end = board.scrollWidth - board.clientWidth
  await vi.waitFor(() => expect(board.scrollLeft).toBeGreaterThan(end - 2), 3000)
  send('pointermove', window, left - 8, y)
  await vi.waitFor(() => expect(board.scrollLeft).toBe(0), 3000)
  send('pointerup', window, left - 8, y)
  await frames()
})

test('a board stays put while the row is over a list beside it', async () => {
  const { board, send, row, at } = mount([3, 3, 3, 3], true)
  await frames()
  board.scrollLeft = 200
  await frames()
  const [x, y] = at(row('1-1'))
  send('pointerdown', row('1-1'), x, y)
  const [overX, overY] = at(row('3-1'))
  send('pointermove', window, overX + 20, overY)
  send('pointermove', window, overX, overY)
  await frames(4)
  const before = board.scrollLeft
  await frames(12)
  expect(board.scrollLeft).toBe(before)
  send('pointerup', window, overX, overY)
  await frames()
})

test('entering a long list reads the size of the window a few times, not once a row', async () => {
  const { send, row, at } = mount([3, 600])
  await frames()
  const own = Object.getOwnPropertyDescriptor(window, 'innerHeight')!
  let reads = 0
  Object.defineProperty(window, 'innerHeight', {
    configurable: true,
    get: () => (reads++, own.get!.call(window)),
  })
  try {
    const [x, y] = at(row('0-1'))
    send('pointerdown', row('0-1'), x, y)
    const [overX] = at(row('1-1'))
    send('pointermove', window, overX - 10, y)
    await frames()
    reads = 0
    send('pointermove', window, overX, y)
    expect(reads).toBeLessThan(20)
    send('pointerup', window, overX, y)
    await frames()
  } finally {
    Object.defineProperty(window, 'innerHeight', own)
  }
})
