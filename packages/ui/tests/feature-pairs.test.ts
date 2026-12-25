// Two features on one element or list. Each works alone; these hold them together.
import { expect, test } from 'vitest'
import { userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, ref, withDirectives } from 'vue'
import type { Directive, Ref } from 'vue'
import '../src/style.css'
import AvatarGroup from '../src/components/AvatarGroup/AvatarGroup.vue'
import Avatar from '../src/components/Avatar/Avatar.vue'
import Button from '../src/components/Button/Button.vue'
import ButtonGroup from '../src/components/ButtonGroup/ButtonGroup.vue'
import Sortable from '../src/components/Sortable/Sortable.vue'
import Toolbar from '../src/components/Toolbar/Toolbar.vue'
import { useDragToggle } from '../src/composables/useDragToggle'
import { useSortableGroup } from '../src/composables/useSortableGroup'
import { useWheel } from '../src/composables/useWheel'
import { vDraggable } from '../src/directives/vDraggable'
import { vHoverIndicator } from '../src/directives/vHoverIndicator'
import { vAnimate } from '../src/motion/vAnimate'

const frame = () => new Promise(requestAnimationFrame)
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms))
const point = (el: Element, type: string, x: number, y: number) =>
  el.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      pointerId: 1,
      pointerType: 'mouse',
      button: 0,
      buttons: type === 'pointerup' ? 0 : 1,
      clientX: x,
      clientY: y,
    }),
  )
const hovered = (node: ReturnType<typeof h>, itemSelector: string, on = true) =>
  on ? withDirectives(node, [[vHoverIndicator as Directive, { itemSelector }]]) : node

test('v-draggable in a group: the row you drop is the one that lands', async () => {
  const lists: Record<string, Ref<string[]>> = {
    a: ref(['a1', 'a2']),
    b: ref(['b1', 'b2']),
  }
  const { container } = await render(
    defineComponent(() => {
      const group = useSortableGroup({
        onTransfer: (_, from, to) => {
          const [moved] = lists[from.groupId]!.value.splice(from.index, 1)
          lists[to.groupId]!.value.splice(to.index, 0, moved!)
        },
      })
      return () =>
        h(
          'div',
          { style: 'display: flex; gap: 40px' },
          ['a', 'b'].map((id) =>
            withDirectives(
              h(
                'ul',
                { 'data-list': id, style: 'margin: 0; padding: 0; inline-size: 160px' },
                lists[id]!.value.map((name) =>
                  h('li', { key: name, 'data-row': name, style: 'block-size: 40px' }, name),
                ),
              ),
              [[vDraggable, { items: lists[id]!.value, group, groupId: id }]],
            ),
          ),
        )
    }),
  )
  const row = container.querySelector('[data-row=a1]')!
  const from = row.getBoundingClientRect()
  const to = container.querySelector('[data-list=b]')!.getBoundingClientRect()
  point(row, 'pointerdown', from.left + 20, from.top + 20)
  for (let i = 1; i <= 8; i++) {
    point(row, 'pointermove', from.left + 20 + ((to.left - from.left + 60) * i) / 8, from.top + 70)
    await frame()
  }
  await pause(300)
  const still = container.querySelector('[data-row=b1]')!.getBoundingClientRect()
  point(row, 'pointerup', to.left + 80, from.top + 70)
  await expect.poll(() => lists.b!.value.includes('a1')).toBe(true)
  let travelled = 0
  for (let i = 0; i < 8; i++) {
    await frame()
    const landing = container.querySelector('[data-list=b] [data-row=a1]')!.getBoundingClientRect()
    travelled = Math.max(travelled, landing.left - to.left)
    const other = container.querySelector('[data-row=b1]')!.getBoundingClientRect()
    expect(Math.abs(other.left - still.left)).toBeLessThan(1)
  }
  expect(travelled).toBeGreaterThan(20)
})

test('v-hover-indicator on an attached ButtonGroup: the first button keeps its outer corners', async () => {
  const look = async (on: boolean) => {
    const { container } = await render(() =>
      hovered(
        h(ButtonGroup, null, () => ['One', 'Two', 'Three'].map((t) => h(Button, null, () => t))),
        '.ui-button',
        on,
      ),
    )
    expect(!!container.querySelector('.ui-indicator')).toBe(on)
    return [...container.querySelectorAll('.ui-button')].map((el) => {
      const style = getComputedStyle(el)
      return [style.borderStartStartRadius, style.borderStartEndRadius, style.marginInlineStart]
    })
  }
  expect(await look(true)).toEqual(await look(false))
})

// The real groups: a stubbed one is an element of its own around the items.
const unstubbed = { global: { stubs: { transition: false, 'transition-group': false } } }

test('v-hover-indicator on an AvatarGroup: the first avatar stays at the start', async () => {
  const { container } = await render(
    () =>
      hovered(
        h(AvatarGroup, null, () =>
          ['Alex Morgan', 'Sam Taylor'].map((name) => h(Avatar, { key: name, name })),
        ),
        '.ui-avatar',
      ),
    unstubbed,
  )
  expect(container.querySelector('.ui-indicator')).toBeTruthy()
  const [first, second] = container.querySelectorAll('.ui-avatar')
  expect(getComputedStyle(first!).marginInlineStart).toBe('0px')
  expect(getComputedStyle(second!).marginInlineStart).not.toBe('0px')
})

test('AvatarGroup: as the first avatar leaves, the next one takes the start and stops there', async () => {
  const names = ref(['Alex Morgan', 'Sam Taylor', 'Jo Reed'])
  const look = { avatar: { opacity: 0 } }
  const { container } = await render(
    () =>
      h(AvatarGroup, { motion: { initial: look, exit: look } }, () =>
        names.value.map((name) => h(Avatar, { key: name, name })),
      ),
    unstubbed,
  )
  await pause(300)
  const [first, second] = container.querySelectorAll('.ui-avatar')
  const start = first!.getBoundingClientRect().left
  names.value = names.value.slice(1)
  await expect.poll(() => first!.hasAttribute('data-leaving')).toBe(true)
  expect(getComputedStyle(second!).marginInlineStart).toBe('0px')
  for (let i = 0; i < 40; i++) {
    await frame()
    expect(second!.getBoundingClientRect().left).toBeGreaterThan(start - 0.5)
  }
  expect(first!.isConnected).toBe(false)
})

test('v-animate exit in an attached ButtonGroup: the next button takes the outer corners at once', async () => {
  const names = ref(['One', 'Two', 'Three'])
  const { container } = await render(() =>
    h(ButtonGroup, null, () =>
      names.value.map((name) =>
        withDirectives(
          h(Button, { key: name }, () => name),
          [[vAnimate as Directive, { exit: { opacity: 0, duration: 400 } }]],
        ),
      ),
    ),
  )
  const corner = getComputedStyle(container.querySelector('.ui-button')!).borderStartStartRadius
  names.value = names.value.slice(1)
  await expect.poll(() => container.querySelector('[data-leaving]')).toBeTruthy()
  const next = container.querySelectorAll('.ui-button:not([data-leaving])')[0]!
  const { borderStartStartRadius, marginInlineStart } = getComputedStyle(next)
  expect([borderStartStartRadius, marginInlineStart]).toEqual([corner, '0px'])
})

test('v-hover-indicator on a virtualized Sortable: rows still come in as it scrolls', async () => {
  const items = Array.from({ length: 200 }, (_, i) => ({ id: i, name: `Row ${i}` }))
  const { container } = await render(() =>
    h('div', { 'data-box': '', style: 'block-size: 200px; overflow: auto' }, [
      hovered(
        h(
          Sortable as never,
          { items, itemKey: 'id', virtualize: true },
          { default: ({ item }: { item: { name: string } }) => item.name },
        ),
        '.ui-sortable-item',
      ),
    ]),
  )
  const box = container.querySelector('[data-box]')!
  await expect.poll(() => container.querySelectorAll('.ui-sortable-item').length).toBeLessThan(60)
  box.scrollTop = box.scrollHeight / 2
  await expect
    .poll(() => {
      const { top, bottom } = box.getBoundingClientRect()
      return [...container.querySelectorAll('.ui-sortable-item')].some((el) => {
        const at = el.getBoundingClientRect()
        return at.bottom > top && at.top < bottom
      })
    })
    .toBe(true)
})

test("Toolbar: its own highlight doesn't count against the room for its buttons", async () => {
  const busy = ref(false)
  const width = ref(800)
  const { container } = await render(() =>
    h('div', { style: { display: 'flex', inlineSize: `${width.value}px` } }, [
      h(Toolbar, { style: 'flex: 1; min-inline-size: 0' }, () =>
        ['Undo', 'Redo', 'Copy'].map((name) =>
          h(
            Button,
            {
              variant: 'ghost',
              'data-toolbar-overflow': '',
              disabled: name === 'Redo' && busy.value,
            },
            () => name,
          ),
        ),
      ),
    ]),
  )
  // Just enough room for the three buttons.
  const root = container.querySelector('[role=toolbar]')!
  const { paddingLeft, paddingRight } = getComputedStyle(root)
  const buttons = container.querySelector('.ui-toolbar-group')!.getBoundingClientRect().width
  width.value = Math.ceil(buttons + parseFloat(paddingLeft) + parseFloat(paddingRight)) + 4
  await userEvent.hover(container.querySelector('.ui-button')!)
  await expect
    .poll(() => container.querySelector('.ui-indicator')!.getBoundingClientRect().width)
    .toBeGreaterThan(10)
  busy.value = true
  await pause(100)
  expect(container.querySelector('[data-toolbar-collapsed]')).toBeNull()
})

test('useDragToggle: keys are positions in the list, past a highlight and disabled items', async () => {
  const on = ref<number[]>([])
  const { container } = await render(
    defineComponent(() => {
      const el = ref<HTMLElement | null>(null)
      useDragToggle({ el, selected: on })
      return () =>
        hovered(
          h(
            'div',
            { ref: el },
            ['Mon', 'Tue', 'Wed', 'Thu'].map((day, i) =>
              h('button', { type: 'button', disabled: i < 2 }, day),
            ),
          ),
          'button',
        )
    }),
  )
  const [, , wed, thu] = container.querySelectorAll('button')
  const at = (el: Element, type: string) => {
    const box = el.getBoundingClientRect()
    point(el, type, box.left + box.width / 2, box.top + box.height / 2)
  }
  at(wed!, 'pointerdown')
  at(thu!, 'pointermove')
  expect(on.value).toEqual([2, 3])
  at(thu!, 'pointerup')
})

test('useWheel with v-hover-indicator: each row gets its own offset', async () => {
  const { container } = await render(
    defineComponent(() => {
      const el = ref<HTMLElement | null>(null)
      const index = ref(0)
      useWheel(index, { el, count: 4 })
      return () =>
        hovered(
          h(
            'div',
            { ref: el, style: 'block-size: 120px; overflow: hidden' },
            ['A', 'B', 'C', 'D'].map((t) =>
              h('div', { class: 'row', style: 'block-size: 40px' }, t),
            ),
          ),
          '.row',
        )
    }),
  )
  const offsets = () =>
    [...container.querySelectorAll<HTMLElement>('.row')].map((row) =>
      row.style.getPropertyValue('--ui-wheel-offset'),
    )
  await expect.poll(offsets).toEqual(['0', '1', '2', '3'])
})
