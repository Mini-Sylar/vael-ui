// List motion follows `items` changed in place (`push`), not only a new array.
import '../src/style.css'
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, ref } from 'vue'
import Sortable from '../src/components/Sortable/Sortable.vue'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const moving = () =>
  document
    .getAnimations()
    .filter(
      (a) =>
        a.id !== 'ui-held' &&
        ((a.effect as KeyframeEffect).target as Element | null)?.matches('[data-sortable-item]'),
    ).length

test.each([false, true])(
  'a push animates one row, a first fill none (virtual: %s)',
  async (virtual) => {
    const items = ref<{ id: number; name: string }[]>([])
    const row = (id: number) => ({ id, name: `Row ${id}` })
    await render(
      defineComponent(
        () => () =>
          h('div', { style: 'height:300px;overflow:auto' }, [
            h(
              Sortable as never,
              {
                items: items.value,
                itemKey: 'id',
                itemLabel: 'name',
                motion: { duration: 300 },
                virtualize: virtual ? 40 : undefined,
              },
              { item: ({ item }: { item: { name: string } }) => item.name },
            ),
          ]),
      ),
      { global: { stubs: { 'transition-group': false } } },
    )
    await wait(500)
    items.value.push(row(1), row(2), row(3))
    await wait(70)
    expect(moving()).toBe(0)
    await wait(500)
    items.value.push(row(4))
    await wait(70)
    expect(moving()).toBeGreaterThan(0)
  },
)
