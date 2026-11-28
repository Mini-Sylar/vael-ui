// Lists and tab strips create a ResizeObserver only once there is something to observe.
import '../src/style.css'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, nextTick } from 'vue'
import Menu from '../src/components/Menu/Menu.vue'
import Select from '../src/components/Select/Select.vue'
import Combobox from '../src/components/Combobox/Combobox.vue'
import Tabs from '../src/components/Tabs/Tabs.vue'
import DataTable from '../src/components/DataTable/DataTable.vue'

// Each observer, with the number of elements it observes.
let observers: { targets: number }[] = []
const Native = window.ResizeObserver
beforeEach(() => {
  observers = []
  window.ResizeObserver = class extends Native {
    own = { targets: 0 }
    constructor(callback: ResizeObserverCallback) {
      super(callback)
      observers.push(this.own)
    }
    override observe(target: Element, options?: ResizeObserverOptions) {
      this.own.targets++
      super.observe(target, options)
    }
  }
})
afterEach(() => {
  window.ResizeObserver = Native
})

const empty = () => observers.filter((observer) => observer.targets === 0).length
const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))
const settle = async () => {
  await nextTick()
  await frame()
}
const items = Array.from({ length: 5 }, (_, i) => ({ label: `Item ${i}`, value: i }))
const trigger = () => h('button', { type: 'button' }, 'Open')

test('a closed menu creates no ResizeObserver', async () => {
  await render(() => h(Menu as never, { items, motion: false }, { trigger }))
  await settle()
  // Was 3, none observing anything.
  expect(observers).toHaveLength(0)
})

for (const [name, Component] of [
  ['Select', Select],
  ['Combobox', Combobox],
] as const)
  test(`a closed ${name} creates no observer that watches nothing`, async () => {
    await render(() => h(Component as never, { items, 'aria-label': 'x' }))
    await settle()
    expect(observers.length).toBeLessThanOrEqual(1)
    expect(empty()).toBe(0)
  })

test('a tab strip observes only what it has', async () => {
  await render(() => h(Tabs as never, { active: 'a', items: ['a', 'b', 'c'] }))
  await settle()
  expect(empty()).toBe(0)
})

const columns = ({ Column }: { Column: never }) => h(Column, { field: 'name', header: 'Name' })
const rows = Array.from({ length: 20 }, (_, id) => ({ id, name: `Row ${id}` }))
for (const virtualize of [false, { itemSize: 40 }, true])
  test(`a data table (virtualize: ${JSON.stringify(virtualize)}) has no observer that watches nothing`, async () => {
    await render(() =>
      h(
        DataTable as never,
        { data: rows, rowKey: 'id', scrollHeight: virtualize ? '200px' : undefined, virtualize },
        { columns },
      ),
    )
    await settle()
    // Was 5 of 8 plain, 5 of 13 virtualized.
    expect(empty()).toBe(0)
  })
