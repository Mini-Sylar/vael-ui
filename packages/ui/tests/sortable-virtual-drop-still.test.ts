// A drag on a board renders every row of a long virtualized column; the drop puts them back into
// spacers. Columns derived from one list all get new arrays, so with list motion each of those
// rows played its exit: hundreds of animations holding the main thread while the card settled.
import '../src/style.css'
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { computed, h, ref } from 'vue'
import Sortable from '../src/components/Sortable/Sortable.vue'
import { useSortableGroup } from '../src/composables/useSortableGroup'

const raf = () => new Promise((resolve) => requestAnimationFrame(resolve))
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

type Task = { id: string; title: string; done: boolean }

test('a drop on a board leaves the long column still', async () => {
  const tasks = ref<Task[]>([
    ...Array.from({ length: 3 }, (_, i) => ({ id: `t${i}`, title: `Todo ${i}`, done: false })),
    ...Array.from({ length: 200 }, (_, i) => ({ id: `d${i}`, title: `Done ${i}`, done: true })),
  ])
  const todo = computed(() => tasks.value.filter((task) => !task.done))
  const done = computed(() => tasks.value.filter((task) => task.done))
  await render(
    {
      setup() {
        const board = useSortableGroup({ onTransfer: () => {} })
        const column = (list: () => Task[], id: string, extra: object) =>
          h('div', { style: 'height: 400px; width: 200px; overflow: auto' }, [
            h(
              Sortable as never,
              {
                items: list(),
                itemKey: 'id',
                labelKey: 'title',
                handle: 'item',
                group: board,
                groupId: id,
                motion: { exit: { item: { opacity: 0 } } },
                'onUpdate:items': (value: Task[]) =>
                  (tasks.value = [...value, ...tasks.value.filter((task) => task.done)]),
                ...extra,
              },
              {
                item: ({ item }: { item: Task }) =>
                  h('article', { style: 'block-size: 60px' }, item.title),
              },
            ),
          ])
        return () =>
          h('div', { style: 'display: flex; gap: 24px' }, [
            column(() => todo.value, 'todo', {}),
            column(() => done.value, 'done', { virtualize: true }),
          ])
      },
    },
    { global: { stubs: { 'transition-group': false } } },
  )
  await wait(800)
  const row = document.querySelector<HTMLElement>('[data-value="t0"]')!
  const box = row.getBoundingClientRect()
  const x = box.left + 20
  const y = box.top + 20
  const pointer = { bubbles: true, pointerId: 7, button: 0, isPrimary: true }
  row.dispatchEvent(new PointerEvent('pointerdown', { ...pointer, clientX: x, clientY: y }))
  for (let moved = 8; moved <= 96; moved += 8) {
    window.dispatchEvent(
      new PointerEvent('pointermove', { ...pointer, clientX: x, clientY: y + moved }),
    )
    await raf()
  }
  // The long column rendered every row for the drag.
  expect(document.querySelectorAll('[data-sortable-resting]').length).toBeGreaterThan(100)
  const played = new Set<Element>()
  const animate = Element.prototype.animate
  Element.prototype.animate = function (this: Element, ...args: Parameters<Element['animate']>) {
    if (this.matches('[data-value^="d"]')) played.add(this)
    return animate.apply(this, args)
  }
  try {
    window.dispatchEvent(new PointerEvent('pointerup', { ...pointer, clientX: x, clientY: y + 96 }))
    const end = performance.now() + 3000
    while (document.querySelectorAll('[data-sortable-resting]').length && performance.now() < end)
      await wait(50)
    await wait(400)
  } finally {
    Element.prototype.animate = animate
  }
  expect(todo.value[0]!.id).not.toBe('t0')
  expect(document.querySelectorAll('[data-sortable-resting]').length).toBe(0)
  // No row of the long column moved: they only went out of view.
  expect(played.size).toBe(0)
})
