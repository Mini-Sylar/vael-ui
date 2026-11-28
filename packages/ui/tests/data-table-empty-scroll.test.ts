import '../src/style.css'
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, nextTick, shallowRef } from 'vue'
import DataTable from '../src/components/DataTable/DataTable.vue'

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

test('a scrolled table emptied under the pointer shows its empty state, not a scrolled-away blank', async () => {
  const rows = shallowRef(Array.from({ length: 30 }, (_, i) => ({ id: `r${i}`, name: `Row ${i}` })))
  await render(() =>
    h(
      DataTable as never,
      { data: rows.value, rowKey: 'id', scrollHeight: '12rem' },
      {
        columns: ({ Column }: { Column: never }) => h(Column, { field: 'name', label: 'Name' }),
        empty: () => h('p', { class: 'nothing' }, 'Nothing here'),
      },
    ),
  )
  await sleep(150)
  const scroller = document.querySelector<HTMLElement>('.ui-datatable-scroll-y')!
  scroller.scrollTop = scroller.scrollHeight
  await sleep(100)
  const last = [
    ...document.querySelectorAll<HTMLElement>('.ui-datatable-tbody .ui-datatable-tr'),
  ].at(-1)!
  last.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }))
  await sleep(250)
  expect(scroller.scrollTop).toBeGreaterThan(200)
  rows.value = []
  await nextTick()
  await sleep(400)
  // Nothing past the empty state to scroll to, and it sits in the middle of the body, under the header.
  expect(scroller.scrollTop).toBe(0)
  expect(scroller.scrollHeight).toBeLessThanOrEqual(scroller.clientHeight + 1)
  const empty = document.querySelector('.nothing')!.getBoundingClientRect()
  const box = scroller.getBoundingClientRect()
  const headBottom = scroller.querySelector('thead')?.getBoundingClientRect().bottom ?? box.top
  expect(Math.abs(empty.top - headBottom - (box.bottom - empty.bottom))).toBeLessThan(3)
  expect(Math.abs(empty.left + empty.width / 2 - (box.left + box.width / 2))).toBeLessThan(3)
})
