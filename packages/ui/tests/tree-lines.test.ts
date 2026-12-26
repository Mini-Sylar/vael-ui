// showLines: elbows on the rows, runs on the branches (outside any fold), rails on a flat tree's rows.
import '../src/style.css'
import { expect, test, vi } from 'vitest'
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
const lineOf = (label: string) =>
  [...document.querySelectorAll<HTMLElement>('.ui-tree-row')]
    .find((row) => row.textContent?.trim() === label)!
    .querySelector<HTMLElement>(':scope > .ui-tree-line')!

async function mount(props: Record<string, unknown> = {}) {
  await render(() =>
    h(Tree as never, {
      items,
      showLines: true,
      expanded: ['src', 'c', 'f'],
      'aria-label': 'Files',
      ...props,
    }),
  )
  await nextTick()
}

test('off by default: no line boxes', async () => {
  await mount({ showLines: undefined })
  expect(document.querySelector('.ui-tree-line, .ui-tree-line-run')).toBeNull()
})

test('a nested tree: an elbow per row, a run per row with a sibling below, a first child reaching up', async () => {
  await mount()
  // One line box per row, so a stagger by part lines up with the rows.
  expect(document.querySelectorAll('.ui-tree-line')).toHaveLength(
    document.querySelectorAll('.ui-tree-row').length,
  )
  expect(lineOf('src').dataset.elbow).toBeUndefined()
  expect(lineOf('components').dataset.elbow).toBe('mid')
  expect(lineOf('main.ts').dataset.elbow).toBe('last')
  expect(lineOf('components').dataset.first).toBe('true')
  expect(lineOf('main.ts').dataset.first).toBeUndefined()
  expect(lineOf('Button.vue').dataset.leaf).toBe('true')
  // components and Button.vue have a sibling below; main.ts, forms and Text.vue don't.
  expect(document.querySelectorAll('.ui-tree-line-run')).toHaveLength(2)
  // Nested rows draw no rails: the runs do.
  expect(lineOf('Text.vue').style.backgroundImage).toBe('')
})

test("a folding block doesn't hold the run past it", async () => {
  await mount()
  const components = lineOf('components').closest('.ui-tree-node')!
  const run = components.querySelector(':scope > .ui-tree-line-run')!
  ;(components.querySelector('.ui-tree-chevron') as HTMLElement).click()
  await vi.waitFor(() => expect(components.querySelector('[data-folding]')).not.toBeNull())
  expect(run.closest('[data-folding]')).toBeNull()
  expect(run.isConnected).toBe(true)
})

test('a folder opening in a list that fits never makes it scroll', async () => {
  await mount({ expanded: undefined, defaultExpanded: undefined })
  const list = document.querySelector<HTMLElement>('.ui-tree-list')!
  ;(document.querySelector('.ui-tree-chevron') as HTMLElement).click()
  await vi.waitFor(() => expect(document.querySelector('[data-folding]')).not.toBeNull())
  let most = 0
  while (document.querySelector('[data-folding]')) {
    most = Math.max(most, list.scrollHeight - list.clientHeight)
    await new Promise(requestAnimationFrame)
  }
  expect(most).toBeLessThanOrEqual(1)
})

test('the line part styles every line box', async () => {
  await mount({ ui: { line: 'my-line' } })
  expect(lineOf('components')).toHaveClass('my-line')
  expect(document.querySelector('.ui-tree-line-run')).toHaveClass('my-line')
})

test('a flat tree draws the lines passing through each row', async () => {
  // Past 500 visible rows, the list is flat.
  const big: TreeNode[] = Array.from({ length: 3 }, (_, a) => ({
    label: `folder ${a}`,
    value: `f${a}`,
    children: Array.from({ length: 2 }, (_, b) => ({
      label: `sub ${a}.${b}`,
      value: `s${a}.${b}`,
      children: Array.from({ length: 100 }, (_, c) => ({
        label: `file ${a}.${b}.${c}`,
        value: `x${a}.${b}.${c}`,
      })),
    })),
  }))
  await render(() =>
    h('div', { style: 'height: 300px; display: flex' }, [
      h(Tree as never, {
        items: big,
        showLines: true,
        expanded: big.flatMap((f) => [f.value, ...f.children!.map((s) => s.value)]),
        'aria-label': 'Big',
      }),
    ]),
  )
  await vi.waitFor(() => expect(document.querySelector('.ui-tree-rows--virtual')).not.toBeNull())
  // file 0.0.x: sub 0.0 has a sibling below, so its line passes through.
  await vi.waitFor(() => expect(lineOf('file 0.0.1').style.backgroundImage).toContain('gradient'))
  expect(lineOf('file 0.0.1').dataset.flat).toBe('true')
  expect(lineOf('sub 0.0').dataset.open).toBe('true')
  expect(document.querySelector('.ui-tree-line-run')).toBeNull()
})

test('motion draws the lines in by the line part', async () => {
  await mount({ motion: { initial: { line: { opacity: 0 } }, stagger: 0.03 } })
  await vi.waitFor(() => expect(lineOf('main.ts').getAnimations().length).toBeGreaterThan(0))
  // The trunk past a folder's rows draws in on that folder's beat.
  const run = lineOf('components')
    .closest('.ui-tree-node')!
    .querySelector(':scope > .ui-tree-line-run')!
  const drawing = (el: Element) => el.getAnimations().find((a) => a.id !== 'ui-held')
  await vi.waitFor(() => expect(drawing(run) && drawing(lineOf('components'))).toBeTruthy())
  const delay = (el: Element) => drawing(el)!.effect!.getTiming().delay
  expect(delay(run)).toBe(delay(lineOf('components')))
  // One stroke at the rows' pace: on past Button, forms and Text, reaching main.ts as it starts.
  const timing = drawing(run)!.effect!.getTiming()
  expect(timing.duration).toBe(120)
  expect(timing.easing).toBe('linear')
})

test("rows of your own: a leaf's arm stops where a folder's does", async () => {
  await render(() =>
    h(
      Tree as never,
      { items, showLines: true, expanded: ['src', 'c', 'f'], 'aria-label': 'Files' },
      { node: ({ node }: { node: TreeNode }) => h('span', node.label) },
    ),
  )
  await nextTick()
  expect(lineOf('Button.vue').dataset.leaf).toBeUndefined()
})

test("guides: the verticals only, the last child's line on to its row's end", async () => {
  await mount({ showLines: 'guides' })
  expect(getComputedStyle(lineOf('components'), '::after').display).toBe('none')
  const last = getComputedStyle(lineOf('main.ts'), '::before')
  expect(last.borderBottomWidth).toBe('0px')
  expect(last.height).toBe(`${lineOf('main.ts').getBoundingClientRect().height}px`)
  expect(document.querySelector('.ui-tree-line-run')).not.toBeNull()
})

test("elbows: each row's own corner from its top, nothing joining them", async () => {
  await mount({ showLines: 'elbows' })
  expect(document.querySelector('.ui-tree-line-run')).toBeNull()
  const mid = lineOf('components')
  expect(getComputedStyle(mid, '::after').display).toBe('none')
  expect(getComputedStyle(mid, '::before').borderBottomWidth).toBe('1px')
  expect(mid.getBoundingClientRect().top).toBe(mid.parentElement!.getBoundingClientRect().top)
})

test("'connectors' is the same as true", async () => {
  await mount({ showLines: 'connectors' })
  expect(document.querySelector('.ui-tree-root')!.getAttribute('data-lines')).toBe('')
  expect(document.querySelector('.ui-tree-line-run')).not.toBeNull()
})

test('a trunk running past the fold ends with the last row that plays', async () => {
  const kids = Array.from({ length: 40 }, (_, i) => ({ label: `file ${i}`, value: `k${i}` }))
  const big = { label: 'big', value: 'big', children: kids }
  await render(() =>
    h(Tree as never, {
      items: [{ label: 'root', value: 'root', children: [big, { label: 'after', value: 'a' }] }],
      showLines: true,
      expanded: ['root', 'big'],
      'aria-label': 'Big',
      motion: { initial: { line: { clipPath: 'inset(0 0 100% 0)' } }, stagger: 0.01 },
    }),
  )
  // Big's trunk, past its 40 rows down to "after".
  const run = document.querySelector('.ui-tree-line-run')!
  const drawing = () => run.getAnimations().find((a) => a.id !== 'ui-held')
  await vi.waitFor(() => expect(drawing()).toBeTruthy())
  const shown = [...document.querySelectorAll('.ui-tree-row')].filter(
    (row) => row.getBoundingClientRect().top < innerHeight,
  ).length
  // The rows after root and big that are in view, 10 ms each; not all 41.
  expect(shown).toBeLessThan(43)
  expect(drawing()!.effect!.getTiming().duration).toBe((shown - 2) * 10)
})
