// No style.css here, and no component: what a composable or directive needs, it brings itself.
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, ref } from 'vue'
import type { Ref } from 'vue'
import { useHoverIndicator } from '../src/composables/useHoverIndicator'
import { useSortable } from '../src/composables/useSortable'
import { useSortableGroup } from '../src/composables/useSortableGroup'

const frame = () => new Promise(requestAnimationFrame)
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms))

test('useHoverIndicator: the highlight is drawn, and the pointer passes through it', async () => {
  const { container } = await render(
    defineComponent(() => {
      const list = ref<HTMLElement | null>(null)
      const { style } = useHoverIndicator(list, { itemSelector: 'button' })
      return () =>
        h('div', { ref: list, style: 'position: relative; isolation: isolate' }, [
          h('div', { class: 'ui-indicator', style: style.value, 'aria-hidden': 'true' }),
          h('button', 'One'),
        ])
    }),
  )
  const look = getComputedStyle(container.querySelector('.ui-indicator')!)
  expect([look.position, look.pointerEvents]).toEqual(['absolute', 'none'])
  expect(look.backgroundColor).not.toBe('rgba(0, 0, 0, 0)')
})

test.each(['clone', 'element'] as const)(
  'useSortable (%s) between lists: the row shows once while it lands, its placeholder fades',
  async (previewMode) => {
    const lists: Record<string, Ref<string[]>> = { a: ref(['a1', 'a2']), b: ref(['b1']) }
    const { container } = await render(
      defineComponent(() => {
        const group = useSortableGroup({
          onTransfer: (value, from, to) => {
            lists[from.groupId]!.value.splice(from.index, 1)
            lists[to.groupId]!.value.splice(to.index, 0, value as string)
          },
        })
        const engines = ['a', 'b'].map((id) => {
          const root = ref<HTMLElement | null>(null)
          const engine = useSortable({
            rows: () => lists[id]!.value.map((value) => ({ value, depth: 0, parentValue: null })),
            getElement: (value) =>
              root.value?.querySelector<HTMLElement>(`[data-row="${value}"]`) ?? null,
            container: root,
            group,
            groupId: id,
            previewMode,
            onCommit: () => {},
          })
          return { id, root, engine }
        })
        return () =>
          h(
            'div',
            { style: 'display: flex; gap: 40px' },
            engines.map(({ id, root, engine }) =>
              h(
                'ul',
                { ref: root, 'data-list': id, style: 'margin: 0; padding: 0; inline-size: 160px' },
                lists[id]!.value.map((name) =>
                  h(
                    'li',
                    {
                      key: name,
                      'data-row': name,
                      style: 'block-size: 40px',
                      onPointerdown: (event: PointerEvent) =>
                        engine.onHandlePointerdown(event, name),
                    },
                    name,
                  ),
                ),
              ),
            ),
          )
      }),
    )
    const row = container.querySelector('[data-row=a1]')!
    const from = row.getBoundingClientRect()
    const to = container.querySelector('[data-list=b]')!.getBoundingClientRect()
    const at = (type: string, x: number, y: number) =>
      row.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          pointerId: 1,
          pointerType: 'mouse',
          button: 0,
          clientX: x,
          clientY: y,
        }),
      )
    at('pointerdown', from.left + 20, from.top + 20)
    for (let i = 1; i <= 8; i++) {
      at('pointermove', from.left + 20 + ((to.left - from.left + 60) * i) / 8, from.top + 50)
      await frame()
    }
    await pause(300)
    at('pointerup', to.left + 80, from.top + 50)
    await expect.poll(() => document.querySelector('[data-landing]')).toBeTruthy()
    const landing = container.querySelector('[data-list=b] [data-row=a1]')!
    expect(getComputedStyle(landing).opacity).toBe('0')
    const left = container.querySelector('[data-sortable-fading]')
    expect(!!left).toBe(previewMode === 'clone')
    if (left) expect(getComputedStyle(left).transitionProperty).toBe('opacity')
    await expect.poll(() => document.querySelector('[data-landing]')).toBeNull()
    expect(getComputedStyle(landing).opacity).toBe('1')
  },
)
