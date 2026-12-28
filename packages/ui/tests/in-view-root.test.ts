// `viewport.root`: in view is measured in the scrolling box you name, wherever that box is on the
// page, so a list can say which of its parts you're reading.
import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, nextTick, shallowRef, withDirectives } from 'vue'
import type { Ref } from 'vue'
import { vAnimate } from '../src/motion/vAnimate'

const TOP = '0px 0px -80% 0px'

/** Four parts in a box that scrolls, low on the page, inside another that clips. */
async function parts(root: Ref<Element | null>, named: () => Element | null) {
  const now = new Set<number>()
  const part = (n: number) =>
    withDirectives(h('section', { style: 'height: 120px' }, `Part ${n}`), [
      [
        vAnimate,
        {
          states: {
            inView: {
              viewport: { root: () => root.value, margin: TOP },
              onAfterEnter: () => now.add(n),
              onAfterLeave: () => now.delete(n),
            },
          },
        },
      ],
    ])
  const screen = await render(() =>
    h('div', { class: 'clip', style: 'margin-top: 260px; height: 220px; overflow: hidden' }, [
      h('div', { class: 'box', style: 'height: 200px; overflow: auto' }, [1, 2, 3, 4].map(part)),
    ]),
  )
  root.value = named() ?? screen.container.querySelector('.box')
  return { now, box: screen.container.querySelector<HTMLElement>('.box')! }
}

test('the margin counts from the box named as root, also when it comes after mount', async () => {
  const { now, box } = await parts(shallowRef(null), () => null)
  await vi.waitFor(() => expect([...now]).toEqual([1]))
  box.scrollTop = 130
  await vi.waitFor(() => expect([...now]).toEqual([2]))
  box.scrollTop = 250
  await vi.waitFor(() => expect([...now]).toEqual([3]))
})

test('a root that changes is measured in from then on', async () => {
  const root = shallowRef<Element | null>(null)
  const { now, box } = await parts(root, () => null)
  await vi.waitFor(() => expect([...now]).toEqual([1]))
  // One it isn't in: nothing of it shows there.
  const other = document.body.appendChild(document.createElement('div'))
  root.value = other
  await vi.waitFor(() => expect([...now]).toEqual([]))
  root.value = box
  await vi.waitFor(() => expect([...now]).toEqual([1]))
  other.remove()
})

test('a `when: visible` entrance waits for its place in the box, and with no box, for the window', async () => {
  const box = shallowRef<HTMLElement>()
  const played: string[] = []
  const row = (name: string, root: () => Element | null | undefined) =>
    withDirectives(h('p', { style: 'height: 80px; margin: 0' }, name), [
      [
        vAnimate,
        {
          initial: { opacity: 0 },
          duration: 10,
          when: 'visible',
          viewport: { root, margin: '0px 0px -60% 0px' },
          onAfterEnter: () => played.push(name),
        },
      ],
    ])
  await render(() =>
    h('div', [
      row('no box', () => null),
      h('div', { ref: box, style: 'height: 160px; overflow: auto' }, [
        row('first', () => box.value),
        row('second', () => box.value),
        row('third', () => box.value),
      ]),
    ]),
  )
  await vi.waitFor(() => expect(played.toSorted()).toEqual(['first', 'no box']))
  await nextTick()
  box.value!.scrollTop = 60
  await vi.waitFor(() => expect(played.toSorted()).toEqual(['first', 'no box', 'second']))
})
