// indent="row": rows start at their node; lines and the drop line stay where they were.
import '../src/style.css'
import { expect, test } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-vue'
import { h, nextTick } from 'vue'
import Tree from '../src/components/Tree/Tree.vue'
import type { TreeNode } from '../src/components/Tree/Tree.vue'

const items: TreeNode[] = [
  {
    label: 'src',
    value: 'src',
    children: [
      {
        label: 'components',
        value: 'c',
        children: [
          { label: 'Button.vue', value: 'b' },
          { label: 'forms', value: 'f', children: [{ label: 'Text.vue', value: 't' }] },
        ],
      },
      { label: 'main.ts', value: 'main' },
    ],
  },
]
const rowOf = (root: Element, label: string) =>
  [...root.querySelectorAll<HTMLElement>('.ui-tree-row')].find(
    (row) => row.textContent?.trim() === label,
  )!

async function mount(props: Record<string, unknown>, dir = 'ltr') {
  const screen = await render(() =>
    h('div', { dir, style: 'width: 320px' }, [
      h(Tree as never, {
        items,
        showLines: true,
        expanded: ['src', 'c', 'f'],
        'aria-label': 'Files',
        ...props,
      }),
    ]),
  )
  await nextTick()
  return screen
}

test('rows start at their node, and their label sits where it did', async () => {
  const inside = await mount({})
  const label = (root: Element) =>
    rowOf(root, 'Text.vue').querySelector('.ui-tree-label')!.getBoundingClientRect().left
  const row = (root: Element) => rowOf(root, 'Text.vue').getBoundingClientRect()
  const before = { label: label(document.body), row: row(document.body) }
  await inside.unmount()
  await mount({ indent: 'row' })
  const after = { label: label(document.body), row: row(document.body) }
  expect(after.label).toBe(before.label)
  // Depth 3, 1.25rem a step.
  expect(after.row.left - before.row.left).toBe(60)
  expect(after.row.right).toBe(before.row.right)
})

test('the lines stay where they were', async () => {
  const boxes = () =>
    [...document.querySelectorAll('.ui-tree-line, .ui-tree-line-run')].map((el) => {
      const r = el.getBoundingClientRect()
      return [r.left, r.right, r.top, r.bottom]
    })
  for (const dir of ['ltr', 'rtl']) {
    const inside = await mount({}, dir)
    const before = boxes()
    await page.screenshot({ path: `../.vitest/indent-content-${dir}.png`, element: document.body })
    await inside.unmount()
    const outside = await mount({ indent: 'row', modelValue: 'f' }, dir)
    expect(boxes()).toEqual(before)
    await userEvent.hover(rowOf(document.body, 'Button.vue'))
    await new Promise((r) => setTimeout(r, 400))
    await page.screenshot({ path: `../.vitest/indent-row-${dir}.png`, element: document.body })
    await outside.unmount()
  }
})

test('the hover highlight hugs the row', async () => {
  await mount({ indent: 'row' })
  const row = rowOf(document.body, 'Button.vue')
  await userEvent.hover(row)
  const indicator = document.querySelector<HTMLElement>('.ui-tree-indicator')!
  await expect
    .poll(() => Math.round(indicator.getBoundingClientRect().left))
    .toBe(Math.round(row.getBoundingClientRect().left))
  expect(Math.round(indicator.getBoundingClientRect().width)).toBe(
    Math.round(row.getBoundingClientRect().width),
  )
})
