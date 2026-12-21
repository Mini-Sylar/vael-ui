// Many field-driven Menus mounted, used and removed: after a real garbage collection nothing of
// theirs is still reachable, and the heap is back where it was.
import { expect, test } from 'vitest'
import { cdp, userEvent } from 'vitest/browser'
import { createApp, defineComponent, h, shallowRef } from 'vue'
import Menu from '../src/components/Menu/Menu.vue'
import Textarea from '../src/components/Textarea/Textarea.vue'

const people = [
  { label: 'Alex Morgan', value: 'alex' },
  { label: 'Sam Taylor', value: 'sam' },
]
const session = cdp() as unknown as { send: (method: string, params?: object) => Promise<unknown> }
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
async function collect() {
  for (let i = 0; i < 3; i++) {
    await wait(50)
    await session.send('HeapProfiler.collectGarbage')
  }
}
// Not expect.poll: Vitest keeps its callbacks, and so whatever they reach, until the test ends.
async function until(ready: () => boolean) {
  for (let i = 0; i < 250 && !ready(); i++) await wait(20)
  if (!ready()) throw new Error(`timed out: ${ready}`)
}
const heap = async () =>
  ((await session.send('Runtime.getHeapUsage')) as { usedSize: number }).usedSize

// One Menu: type a word, pick with Enter, open again, then remove it open or closed.
async function cycle(refs: WeakRef<object>[], endOpen: boolean, withMenu = true) {
  const seen = new Set<object>()
  const host = document.body.appendChild(document.createElement('div'))
  const app = createApp(
    defineComponent(() => {
      const field = shallowRef<HTMLElement | null>(null)
      const query = shallowRef('')
      return () => [
        h(Textarea, { ref: field, class: 'heap-field', 'aria-label': 'Note' }),
        withMenu &&
          h(Menu as never, {
            items: people.filter((p) => p.label!.toLowerCase().includes(query.value.toLowerCase())),
            'onUpdate:query': (q: string) => (query.value = q),
            triggerEl: field.value,
            trigger: '@',
            'aria-label': 'People',
            ref: (menu: object | null) => menu && !seen.has(menu) && seen.add(menu),
          }),
      ]
    }),
  )
  app.mount(host)
  const textarea = host.querySelector<HTMLTextAreaElement>('.heap-field textarea')!
  refs.push(new WeakRef(textarea))
  textarea.focus()
  await userEvent.keyboard('@sa')
  if (withMenu) {
    await until(() => document.querySelectorAll('[role="option"]').length === 1)
    refs.push(new WeakRef(document.querySelector('[role="listbox"]')!))
  }
  await userEvent.keyboard('{Enter}')
  if (withMenu) await until(() => textarea.value === '@Sam Taylor ')
  if (endOpen) {
    await userEvent.keyboard('@')
    if (withMenu) await until(() => document.querySelectorAll('[role="option"]').length === 2)
  }
  for (const menu of seen) refs.push(new WeakRef(menu))
  seen.clear()
  app.unmount()
  host.remove()
  await until(() => !document.querySelector('[role="listbox"]'))
}

// The browser and the test runner keep a reference to the last field typed in: type in another.
async function moveOn() {
  const other = document.body.appendChild(document.createElement('input'))
  other.focus()
  await userEvent.keyboard('x')
  other.remove()
}

// What `runs` cycles add to the heap once collected, in bytes per cycle.
async function growth(runs: number, withMenu: boolean, refs: WeakRef<object>[] = []) {
  await moveOn()
  await collect()
  const before = await heap()
  for (let i = 0; i < runs; i++) await cycle(refs, i % 2 === 0, withMenu)
  await moveOn()
  await collect()
  return ((await heap()) - before) / runs
}

test('field-driven Menus are collected once removed, and the heap comes back', async () => {
  // Warm up: the lazy chunks, styles and shared state load once and stay.
  for (let i = 0; i < 4; i++) await cycle([], i % 2 === 0)
  // Vue's dev build holds components for devtools until 3 s after its first app.
  await wait(3500)

  const runs = 40
  // The same typing with no Menu: what the field and the test runner cost on their own.
  const field = await growth(runs, false)
  // The first round also pays for what loads once.
  await growth(runs, true)
  const refs: WeakRef<object>[] = []
  const menu = await growth(runs, true, refs)
  // The most recent field stays reachable from the page for a while, Menu or not.
  const alive = refs.slice(0, -3).filter((ref) => ref.deref() !== undefined).length
  console.log(
    `${refs.length - 3} older refs, ${alive} alive; per cycle ${field.toFixed(0)} B without Menu, ${menu.toFixed(0)} B with`,
  )
  expect(refs.length).toBe(runs * 3)
  expect(alive).toBe(0)
  // A kept Menu with its field, panel and rows is about 150 KB; the rest is the runner's noise.
  expect(menu).toBeLessThan(20_000)
}, 60_000)
