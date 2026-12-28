// Trees with lines, a row indent and their draw-in, and truncated AnimatedTexts that swap their
// text, mounted, used and removed: after a real garbage collection nothing of theirs is reachable.
import '../src/style.css'
import { expect, test } from 'vitest'
import { cdp } from 'vitest/browser'
import { createApp, defineComponent, h, nextTick, shallowRef, withDirectives } from 'vue'
import AnimatedText from '../src/components/AnimatedText/AnimatedText.vue'
import Tree from '../src/components/Tree/Tree.vue'
import { vTruncate } from '../src/directives/vTruncate'

const session = cdp() as unknown as { send: (method: string, params?: object) => Promise<unknown> }
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
async function collect() {
  for (let i = 0; i < 3; i++) {
    await wait(50)
    await session.send('HeapProfiler.collectGarbage')
  }
}
const heap = async () =>
  ((await session.send('Runtime.getHeapUsage')) as { usedSize: number }).usedSize

const items = [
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
const looks = [true, 'guides', 'elbows'] as const

// One Tree: draws in, folds a folder shut and open again, then goes.
async function treeCycle(refs: WeakRef<object>[], n: number) {
  const host = document.body.appendChild(document.createElement('div'))
  const open = shallowRef(['src', 'c', 'f'])
  const app = createApp(
    defineComponent(
      () => () =>
        h(Tree as never, {
          items,
          showLines: looks[n % 3],
          indent: n % 2 ? 'row' : 'content',
          expanded: open.value,
          'onUpdate:expanded': (next: string[]) => (open.value = next),
          motion: { initial: { line: { clipPath: 'inset(0 0 100% 0)' } }, stagger: 0.02 },
          'aria-label': 'Files',
        }),
    ),
  )
  app.mount(host)
  await wait(120)
  refs.push(new WeakRef(host.querySelector('.ui-tree-root')!))
  for (const line of host.querySelectorAll('.ui-tree-line, .ui-tree-line-run'))
    refs.push(new WeakRef(line))
  open.value = ['src', 'f']
  await wait(120)
  open.value = ['src', 'c', 'f']
  await wait(120)
  app.unmount()
  host.remove()
}

// One AnimatedText, cut, its text swapped twice (v-truncate starts over on each new value).
async function textCycle(refs: WeakRef<object>[]) {
  const host = document.body.appendChild(document.createElement('div'))
  host.style.width = '40px'
  const value = shallowRef('Short')
  const app = createApp(
    defineComponent(
      () => () =>
        withDirectives(
          h(AnimatedText as never, {
            value: value.value,
            style: 'display: block; min-inline-size: 0',
          }),
          [[vTruncate, undefined, '', { tooltip: true, marquee: true }]],
        ),
    ),
  )
  app.mount(host)
  for (const next of ['Prepare the quarterly planning report', 'Send it out to leadership']) {
    refs.push(new WeakRef(host.querySelector('.ui-animated-text-value')!))
    value.value = next
    await nextTick()
    await wait(350)
  }
  refs.push(new WeakRef(host.querySelector('.ui-animated-text')!))
  app.unmount()
  host.remove()
}

async function growth(runs: number, cycle: (refs: WeakRef<object>[], n: number) => Promise<void>) {
  const refs: WeakRef<object>[] = []
  await collect()
  const before = await heap()
  // Five at a time: each cycle is mostly waiting for its own motion.
  for (let i = 0; i < runs; i += 5)
    await Promise.all(Array.from({ length: 5 }, (_, n) => cycle(refs, i + n)))
  await wait(100)
  await collect()
  return { perCycle: ((await heap()) - before) / runs, refs }
}

test('trees with lines and truncated AnimatedTexts are collected once removed', async () => {
  // Warm up: lazy chunks, styles and shared state load once and stay.
  for (let i = 0; i < 3; i++) await treeCycle([], i)
  for (let i = 0; i < 3; i++) await textCycle([])
  // Vue's dev build holds components for devtools until 3 s after its first app.
  await wait(3500)
  await growth(10, treeCycle)
  await growth(10, textCycle)

  const tree = await growth(30, treeCycle)
  const text = await growth(30, textCycle)
  const alive = (refs: WeakRef<object>[]) => refs.filter((ref) => ref.deref() !== undefined).length
  console.log(
    `tree: ${tree.refs.length} refs, ${alive(tree.refs)} alive, ${tree.perCycle.toFixed(0)} B a cycle; ` +
      `text: ${text.refs.length} refs, ${alive(text.refs)} alive, ${text.perCycle.toFixed(0)} B a cycle`,
  )
  expect(alive(tree.refs)).toBe(0)
  // The last one stays reachable from the page for a while, v-truncate or not.
  expect(alive(text.refs.slice(0, -3))).toBe(0)
  // A kept Tree is tens of KB; what's left is the runner's noise.
  expect(tree.perCycle).toBeLessThan(10_000)
  expect(text.perCycle).toBeLessThan(5_000)
}, 120_000)
