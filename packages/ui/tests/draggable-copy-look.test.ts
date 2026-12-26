// No style.css here: an app loads only what it uses, and v-draggable on its own is the case.
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, ref, withDirectives } from 'vue'
import ConfigProvider from '../src/components/ConfigProvider/ConfigProvider.vue'
import { vDraggable } from '../src/directives/vDraggable'

test("v-draggable's copy keeps the row's look: none of the browser's popover box", async () => {
  const items = ref(['a', 'b', 'c'])
  const { container } = await render(
    defineComponent(
      () => () =>
        withDirectives(
          h(
            'ul',
            { style: 'color: rgb(200, 0, 0); inline-size: 200px' },
            items.value.map((item) =>
              h('li', { key: item, style: 'position: relative; block-size: 40px' }, item),
            ),
          ),
          [[vDraggable, items.value]],
        ),
    ),
  )
  const row = container.querySelector('li')!
  const box = row.getBoundingClientRect()
  const at = (type: string, y: number) =>
    row.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        pointerId: 1,
        button: 0,
        clientX: box.left + 20,
        clientY: y,
      }),
    )
  at('pointerdown', box.top + 10)
  at('pointermove', box.top + 40)
  await expect.poll(() => document.querySelector('[data-sortable-preview]')).toBeTruthy()
  const look = getComputedStyle(document.querySelector('[data-sortable-preview]')!)
  const own = getComputedStyle(row)
  for (const prop of ['overflow', 'borderTopWidth', 'paddingTop', 'backgroundColor'] as const)
    expect([prop, look[prop]]).toEqual([prop, own[prop]])
  at('pointerup', box.top + 40)
})

test('the copy keeps the text styles the row inherits from the page around it', async () => {
  const items = ref(['a', 'b', 'c'])
  const text =
    'font: italic 600 19px/31px monospace; letter-spacing: 2px; text-transform: uppercase; color: rgb(0, 90, 0); direction: rtl'
  const { container } = await render(
    defineComponent(
      () => () =>
        h('section', { style: text }, [
          withDirectives(
            h(
              'ul',
              items.value.map((item) => h('li', { key: item, class: 'lifted' }, item)),
            ),
            [[vDraggable, items.value]],
          ),
        ]),
    ),
  )
  const row = container.querySelector('li')!
  const box = row.getBoundingClientRect()
  const at = (type: string, y: number) =>
    row.dispatchEvent(
      new PointerEvent(type, { bubbles: true, pointerId: 2, button: 0, clientX: 30, clientY: y }),
    )
  at('pointerdown', box.top + 10)
  at('pointermove', box.top + 40)
  const copy = () => document.querySelector('[data-sortable-preview]')
  await expect.poll(copy).toBeTruthy()
  const [look, own] = [getComputedStyle(copy()!), getComputedStyle(row)]
  for (const prop of [
    'fontFamily',
    'fontSize',
    'fontWeight',
    'fontStyle',
    'lineHeight',
    'letterSpacing',
    'textTransform',
    'color',
    'direction',
  ] as const)
    expect([prop, look[prop]]).toEqual([prop, own[prop]])
  at('pointerup', box.top + 40)
  await expect.poll(copy).toBeNull()
  expect(document.querySelector('[data-ui-scope]')).toBeNull()
})

test("the copy keeps its ConfigProvider's theme, and smaller text inside keeps its own line", async () => {
  const items = ref(['a', 'b', 'c'])
  const { container } = await render(
    defineComponent(
      () => () =>
        h(ConfigProvider, { theme: { textMuted: 'rgb(0, 90, 0)' } }, () =>
          h(ConfigProvider, { theme: { primary: 'rgb(90, 0, 0)' } }, () =>
            h('section', { style: 'font-size: 20px; line-height: 1.5' }, [
              withDirectives(
                h(
                  'ul',
                  items.value.map((item) =>
                    h('li', { key: item }, [
                      h(
                        'small',
                        {
                          style:
                            'font-size: 12px; color: var(--ui-text-muted); outline: 1px solid var(--ui-primary)',
                        },
                        item,
                      ),
                    ]),
                  ),
                ),
                [[vDraggable, items.value]],
              ),
            ]),
          ),
        ),
    ),
  )
  const row = container.querySelector('li')!
  await expect.poll(() => getComputedStyle(row.firstElementChild!).color).toBe('rgb(0, 90, 0)')
  const { top } = row.getBoundingClientRect()
  const at = (type: string, y: number) =>
    row.dispatchEvent(
      new PointerEvent(type, { bubbles: true, pointerId: 3, button: 0, clientX: 30, clientY: y }),
    )
  at('pointerdown', top + 10)
  at('pointermove', top + 40)
  const copy = () => document.querySelector('[data-sortable-preview] small')
  await expect.poll(copy).toBeTruthy()
  const [look, own] = [copy()!, row.querySelector('small')!].map((el) => getComputedStyle(el))
  for (const prop of ['color', 'lineHeight', 'outlineColor'] as const)
    expect([prop, look![prop]]).toEqual([prop, own![prop]])
  at('pointerup', top + 40)
  await expect.poll(copy).toBeNull()
})
