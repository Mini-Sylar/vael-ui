// The server sends a screenful of a virtualized list, and hydration keeps those rows.
import '../src/style.css'
import { afterEach, expect, test, vi } from 'vitest'
import { createApp, createSSRApp, h } from 'vue'
import Sortable from '../src/components/Sortable/Sortable.vue'

const items = Array.from({ length: 500 }, (_, id) => ({ id }))
let drawn: number[] = []
const view = () =>
  h(
    Sortable as never,
    { items, itemKey: 'id', virtualize: true, 'aria-label': 'Rows' },
    {
      item: ({ item }: { item: { id: number } }) => {
        drawn.push(item.id)
        return h('span', { style: 'display:block;block-size:48px' }, `Row ${item.id}`)
      },
    },
  )

let host: HTMLElement
afterEach(() => {
  host.remove()
  vi.restoreAllMocks()
})

test('hydration starts from the server’s screenful the rows it sent', () => {
  host = document.createElement('div')
  document.body.append(host)
  host.innerHTML = '<div></div>'
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  drawn = []
  const app = createSSRApp({ render: view })
  app.mount(host)
  const first = [...new Set(drawn)]
  expect(first).toHaveLength(15)
  expect(first.at(-1)).toBe(499)
  app.unmount()
})

test('a fresh mount draws no rows before it has measured', () => {
  drawn = []
  host = document.createElement('div')
  document.body.append(host)
  const app = createApp({ render: view })
  app.mount(host)
  expect(drawn.slice(0, 2)).toEqual([0, 499])
  app.unmount()
})
