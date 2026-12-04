// A large tree's fold, frame by frame: rows never overlap or leave a gap, the view stays covered,
// and the fold lands on the static layout.
import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, nextTick, shallowRef } from 'vue'
import Tree from '../src/components/Tree/Tree.vue'
import type { TreeNode } from '../src/components/Tree/Tree.vue'

type TreeApi = {
  expandAll: () => void
  collapseNode: (v: string) => void
  expandNode: (v: string) => void
}

// Folder s (5 rows) first, so its fold and the rows below it are all in view; then 2,000 rows.
const items: TreeNode[] = [
  {
    label: 'Small',
    value: 's',
    children: Array.from({ length: 5 }, (_, c) => ({ label: `Small ${c}`, value: `s${c}` })),
  },
  ...Array.from({ length: 40 }, (_, f) => ({
    label: `Folder ${f}`,
    value: `f${f}`,
    children: Array.from({ length: 50 }, (_, c) => ({
      label: `Item ${f}-${c}`,
      value: `f${f}-${c}`,
    })),
  })),
]
const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))
const list = () => document.querySelector<HTMLElement>('.ui-tree-list')!
const block = () => document.querySelector<HTMLElement>('.ui-tree-rows--virtual')!
const slots = () => [...block().querySelectorAll<HTMLElement>(':scope > [data-virtual-index]')]

async function renderTree() {
  const tree = shallowRef<TreeApi | null>(null)
  await render(() =>
    h('div', { style: { blockSize: '400px', display: 'flex' } }, [
      h(Tree as never, { items, ref: (el: unknown) => (tree.value = el as TreeApi) }),
    ]),
  )
  await vi.waitFor(() => expect(document.querySelector('[role="treeitem"]')).not.toBeNull())
  tree.value!.expandAll()
  await vi.waitFor(() => expect(block()).not.toBeNull())
  await frame()
  return tree.value!
}

interface Box {
  index: number
  top: number
  bottom: number
  opacity: string
}
/** Each rendered row's visible box, after its clip, in index order. */
function boxes(): Box[] {
  return slots()
    .map((el) => {
      const rect = el.getBoundingClientRect()
      // The browser writes it back as `inset(0px 0px Npx)`: the third value is the bottom.
      const inset = /inset\(([^)]*)\)/.exec(el.style.clipPath)
      const hidden = inset ? Number.parseFloat(inset[1]!.trim().split(/\s+/)[2] ?? '0') : 0
      return {
        index: Number(el.dataset.virtualIndex),
        top: rect.top,
        bottom: rect.bottom - hidden,
        opacity: el.style.opacity,
      }
    })
    .sort((a, b) => a.index - b.index)
}
/** The row pitch and gap, read off the settled layout. */
function pitch() {
  const [a, b] = boxes()
  const gap = Number.parseFloat(getComputedStyle(block()).rowGap) || 0
  return { pitch: b!.top - a!.top, gap }
}

/** What's wrong with this frame's rows, or null. */
function frameProblem(gap: number): string | null {
  const view = list().getBoundingClientRect()
  const shown = boxes().filter((b) => b.bottom - b.top > 0.5)
  for (let k = 1; k < shown.length; k++) {
    const [a, b] = [shown[k - 1]!, shown[k]!]
    if (b.top < a.bottom - 0.5)
      return `row ${b.index} overlaps row ${a.index} by ${a.bottom - b.top}px`
    // Between two rows: at most the row gap (past a partly shown row, none).
    if (b.index === a.index + 1 || shown.every((x) => x.index <= a.index || x.index >= b.index))
      if (b.top - a.bottom > gap + 0.5 && b.top < view.bottom && a.bottom > view.top)
        return `a ${b.top - a.bottom}px gap between rows ${a.index} and ${b.index}`
  }
  const inView = shown.filter((b) => b.bottom > view.top && b.top < view.bottom)
  if (!inView.length) return 'no row in view'
  if (inView[0]!.top > view.top + 0.5 && inView[0]!.index !== 0)
    return `the view's top is uncovered down to row ${inView[0]!.index}`
  const last = inView.at(-1)!
  if (last.bottom < view.bottom - gap - 0.5)
    return `the view's bottom is uncovered below row ${last.index}`
  for (const b of shown)
    if (b.opacity !== '' && !(Number(b.opacity) >= 0 && Number(b.opacity) <= 1))
      return `row ${b.index} fades to ${b.opacity}`
  return null
}

async function watchFold(run: () => void, gap: number) {
  const problems: string[] = []
  let frames = 0
  let moving = true
  run()
  await nextTick()
  // Every frame until no row is shifted, clipped or faded.
  while (moving && frames < 240) {
    await frame()
    await nextTick()
    frames++
    const problem = frameProblem(gap)
    if (problem) problems.push(`frame ${frames}: ${problem}`)
    moving = slots().some(
      (el) =>
        el.style.clipPath !== '' ||
        el.style.opacity !== '' ||
        (Number.parseFloat(el.style.getPropertyValue('--ui-tree-shift')) || 0) !== 0,
    )
  }
  return { problems, frames }
}

function settledProblem(p: number): string | null {
  const origin = block().getBoundingClientRect().top
  for (const el of slots()) {
    const index = Number(el.dataset.virtualIndex)
    const top = el.getBoundingClientRect().top - origin
    if (Math.abs(top - index * p) > 0.5) return `row ${index} settled at ${top}, owed ${index * p}`
    if (el.style.clipPath || el.style.opacity) return `row ${index} still clipped or faded`
  }
  return null
}

test('a folder folding shut: no overlap, no gap, the view covered, then the static layout', async () => {
  const tree = await renderTree()
  const { pitch: p, gap } = pitch()
  const { problems, frames } = await watchFold(() => tree.collapseNode('s'), gap)
  expect(frames).toBeGreaterThan(2)
  expect(problems).toEqual([])
  await vi.waitFor(() => expect(document.querySelector('[data-tree-value="s0"]')).toBeNull())
  expect(settledProblem(p)).toBeNull()
})

test('a folder folding open: no overlap, no gap, the view covered, then the static layout', async () => {
  const tree = await renderTree()
  const { pitch: p, gap } = pitch()
  tree.collapseNode('s')
  await vi.waitFor(() => expect(document.querySelector('[data-tree-value="s0"]')).toBeNull(), {
    timeout: 3000,
  })
  await frame()
  const { problems, frames } = await watchFold(() => tree.expandNode('s'), gap)
  expect(frames).toBeGreaterThan(2)
  expect(problems).toEqual([])
  expect(document.querySelector('[data-tree-value="s4"]')).not.toBeNull()
  expect(settledProblem(p)).toBeNull()
})

test('a fold scrolled partway: rows below keep the view covered at every frame', async () => {
  const tree = await renderTree()
  const { gap } = pitch()
  // Folder f0 sits in view with its 50 rows running past the bottom: closing pulls rows up.
  list().scrollTop = 4 * 33
  list().dispatchEvent(new Event('scroll'))
  await frame()
  const { problems } = await watchFold(() => tree.collapseNode('f0'), gap)
  expect(problems).toEqual([])
})
