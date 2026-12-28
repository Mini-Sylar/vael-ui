// Press a toggle and drag across the others: Switch and DataTable's selection column join the
// built-in checkboxes, and useDragToggle does the same for toggles of your own.
import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, nextTick, ref, shallowRef } from 'vue'
import Switch from '../src/components/Switch/Switch.vue'
import Checkbox from '../src/components/Checkbox/Checkbox.vue'
import DataTable from '../src/components/DataTable/DataTable.vue'
import { useDragToggle } from '../src/composables/useDragToggle'

const at = (el: Element, type: string) =>
  el.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      pointerId: 7,
      button: 0,
      buttons: type === 'pointerup' ? 0 : 1,
      pointerType: 'mouse',
    }),
  )
const loaded = async () => {
  await vi.waitFor(() => import('../src/composables/checkDrag'))
  await new Promise((r) => setTimeout(r))
}

test('switches that share a name flip together, and a checkbox with the name joins them', async () => {
  const on = ref([false, false, true])
  const box = ref(false)
  const screen = await render({
    setup: () => () =>
      h('div', [
        ...on.value.map((value, i) =>
          h(Switch, {
            name: 'alerts',
            label: `s${i}`,
            modelValue: value,
            'onUpdate:modelValue': (next: boolean) => (on.value[i] = next),
          }),
        ),
        h(Checkbox, {
          name: 'alerts',
          label: 'box',
          modelValue: box.value,
          'onUpdate:modelValue': (next: unknown) => (box.value = next as boolean),
        }),
      ]),
  })
  const inputs = [...screen.container.querySelectorAll<HTMLInputElement>('input')]
  at(inputs[0]!, 'pointerdown')
  await loaded()
  at(inputs[1]!, 'pointermove')
  at(inputs[3]!, 'pointermove')
  await vi.waitFor(() => expect([...on.value, box.value]).toEqual([true, true, true, true]))
  at(inputs[1]!, 'pointermove')
  await vi.waitFor(() => expect([...on.value, box.value]).toEqual([true, true, true, false]))
  at(inputs[1]!, 'pointerup')
})

test('DataTable selection boxes drag together, and its other boxes stay out', async () => {
  const selection = shallowRef<{ id: number }[]>([])
  const rows = [{ id: 1 }, { id: 2 }, { id: 3 }]
  const done = ref<number[]>([])
  const screen = await render({
    setup: () => () =>
      h(
        DataTable as never,
        {
          data: rows,
          rowKey: 'id',
          selectable: true,
          selection: selection.value,
          'onUpdate:selection': (next: { id: number }[]) => (selection.value = next),
        },
        {
          columns: ({ Column }: { Column: unknown }) => [
            h(
              Column as never,
              { field: 'id', label: 'Done' },
              {
                cell: ({ row }: { row: { id: number } }) =>
                  h(Checkbox, {
                    label: 'done',
                    value: row.id,
                    modelValue: done.value,
                    'onUpdate:modelValue': (next: unknown) => (done.value = next as number[]),
                  }),
              },
            ),
          ],
        },
      ),
  })
  await nextTick()
  const picks = [
    ...screen.container.querySelectorAll<HTMLInputElement>(
      '.ui-datatable-tbody .ui-datatable-td--select input',
    ),
  ]
  expect(picks).toHaveLength(3)
  at(picks[0]!, 'pointerdown')
  await loaded()
  at(picks[2]!, 'pointermove')
  await vi.waitFor(() => expect(selection.value.map((r) => r.id).sort()).toEqual([1, 2, 3]))
  at(picks[2]!, 'pointerup')
  expect(done.value).toEqual([])
  // The header's select-all isn't in the group.
  const all = screen.container.querySelector<HTMLInputElement>('thead input')
  expect(all?.checked ?? true).toBe(true)
})

test('useDragToggle drags across toggles of your own, keeps their own clicks, and swallows the last', async () => {
  const on = ref<string[]>(['wed'])
  const clicks: string[] = []
  const days = ['mon', 'tue', 'wed', 'thu']
  let dragging = shallowRef(false)
  const screen = await render({
    setup() {
      const list = shallowRef<HTMLElement | null>(null)
      dragging = useDragToggle({
        el: list,
        items: 'button',
        getKey: (el) => (el as HTMLElement).dataset.day!,
        selected: on,
      }).isDragging
      const toggle = (day: string) => {
        clicks.push(day)
        on.value = on.value.includes(day) ? on.value.filter((d) => d !== day) : [...on.value, day]
      }
      return () =>
        h(
          'div',
          { ref: list },
          days.map((day) =>
            h(
              'button',
              {
                type: 'button',
                'data-day': day,
                'aria-pressed': on.value.includes(day),
                disabled: day === 'thu',
                onClick: () => toggle(day),
              },
              day,
            ),
          ),
        )
    },
  })
  const buttons = [...screen.container.querySelectorAll<HTMLButtonElement>('button')]
  at(buttons[0]!, 'pointerdown')
  at(buttons[1]!, 'pointermove')
  expect(dragging.value).toBe(true)
  expect([...on.value].sort()).toEqual(['mon', 'tue', 'wed'])
  // Back onto the first: tue goes back to off.
  at(buttons[0]!, 'pointermove')
  expect([...on.value].sort()).toEqual(['mon', 'wed'])
  // A disabled item isn't one: moving onto it changes nothing.
  at(buttons[3]!, 'pointermove')
  expect([...on.value].sort()).toEqual(['mon', 'wed'])
  at(buttons[0]!, 'pointerup')
  buttons[0]!.click()
  expect(dragging.value).toBe(false)
  expect(clicks).toEqual([])
  expect([...on.value].sort()).toEqual(['mon', 'wed'])
  // A plain click is the button's own.
  await new Promise((r) => setTimeout(r))
  buttons[2]!.click()
  expect(clicks).toEqual(['wed'])
  expect(on.value).toEqual(['mon'])
})
