import '../src/style.css'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { computed, defineComponent, h, shallowRef, watch } from 'vue'
import type { Component } from 'vue'
import MenuListSfc from '../src/components/MenuList/MenuList.vue'
import TreeSfc from '../src/components/Tree/Tree.vue'

// h() can't type a generic SFC's props.
const MenuList = MenuListSfc as Component
const Tree = TreeSfc as Component

// A sidebar: a MenuList of pages above a Tree of projects, both following one current page.
function sidebar(group?: string | false | { value: string | false | undefined }, busyMs = 0) {
  const current = shallowRef<string>('home')
  const Side = defineComponent({
    setup() {
      // A page mounting in the same update: the main thread busy past the next frame.
      watch(
        current,
        () => {
          const end = performance.now() + busyMs
          while (performance.now() < end);
        },
        { flush: 'post' },
      )
      const inTree = computed(() => (current.value.startsWith('p') ? current.value : null))
      return () =>
        h('div', { style: 'width: 240px' }, [
          h(MenuList, {
            items: [
              { label: 'Home', value: 'home' },
              { label: 'Inbox', value: 'inbox' },
            ],
            active: current.value,
            indicatorGroup: typeof group === 'object' ? group.value : group,
          }),
          h(Tree, {
            items: [
              { label: 'Alpha', value: 'p1' },
              { label: 'Beta', value: 'p2' },
            ],
            modelValue: inTree.value,
            indicatorGroup: typeof group === 'object' ? group.value : group,
          }),
        ])
    },
  })
  return { Side, current }
}

// The flight is a copy of the highlight; the real one is hidden until it lands.
const flying = () => document.getAnimations().find((a) => a.id === 'ui-indicator-handoff')
const handoffOn = (el: Element | null | undefined) =>
  !!el && !!flying() && getComputedStyle(el).opacity === '0'
const treeHighlight = () => document.querySelector('.ui-tree-row-highlight')
const pageIndicator = () => document.querySelector('.ui-menu-list-indicator')
const settle = () => new Promise((r) => setTimeout(r, 80))

test('a shared group: the current page glides from a MenuList into a Tree and back', async () => {
  const { Side, current } = sidebar('sidebar')
  const screen = await render(Side)
  await settle()
  current.value = 'p2'
  await vi.waitFor(() => expect(handoffOn(treeHighlight())).toBe(true))
  await settle()
  current.value = 'inbox'
  await vi.waitFor(() => expect(handoffOn(pageIndicator())).toBe(true))
  screen.unmount()
})

test('a group turned on after mounting glides the current page across', async () => {
  const group = shallowRef<string | false>(false)
  const { Side, current } = sidebar(group)
  const screen = await render(Side)
  await settle()
  group.value = 'sidebar'
  await settle()
  current.value = 'p2'
  await vi.waitFor(() => expect(handoffOn(treeHighlight())).toBe(true))
  screen.unmount()
})

test('indicator-group false keeps the highlight in its own list', async () => {
  const { Side, current } = sidebar(false)
  const screen = await render(Side)
  await settle()
  current.value = 'p2'
  await vi.waitFor(() => expect(treeHighlight()).not.toBeNull())
  await settle()
  expect(handoffOn(treeHighlight())).toBe(false)
  screen.unmount()
})

test('by default a MenuList and a Tree keep their own highlights', async () => {
  const { Side, current } = sidebar()
  const screen = await render(Side)
  await settle()
  current.value = 'p2'
  await vi.waitFor(() => expect(treeHighlight()).not.toBeNull())
  await settle()
  expect(handoffOn(treeHighlight())).toBe(false)
  screen.unmount()
})

test('lists in different groups do not hand over', async () => {
  const current = shallowRef('home')
  const Side = defineComponent({
    setup: () => () =>
      h('div', { style: 'width: 240px' }, [
        h(MenuList, {
          items: [{ label: 'Home', value: 'home' }],
          active: current.value,
          indicatorGroup: 'a',
        }),
        h(Tree, {
          items: [{ label: 'Alpha', value: 'p1' }],
          modelValue: current.value === 'p1' ? 'p1' : null,
          indicatorGroup: 'b',
        }),
      ]),
  })
  const screen = await render(Side)
  await settle()
  current.value = 'p1'
  await vi.waitFor(() => expect(treeHighlight()).not.toBeNull())
  await settle()
  expect(handoffOn(treeHighlight())).toBe(false)
  screen.unmount()
})

test('the glide survives a long page mount in the same update', async () => {
  const { Side, current } = sidebar('sidebar', 300)
  const screen = await render(Side)
  await settle()
  current.value = 'p2'
  let glide: Animation | undefined
  await vi.waitFor(() => {
    expect(handoffOn(treeHighlight())).toBe(true)
    glide = flying()
  })
  // Still playing a frame later: its time wasn't spent during the long task.
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  expect(glide!.playState).toBe('running')
  screen.unmount()
})

test('a Tree row selected before the route changes still glides from the MenuList', async () => {
  const menuActive = shallowRef<string | null>('home')
  const treeValue = shallowRef<string | null>(null)
  const Side = defineComponent({
    setup: () => () =>
      h('div', { style: 'width: 240px' }, [
        h(MenuList, {
          items: [{ label: 'Home', value: 'home' }],
          active: menuActive.value,
          indicatorGroup: 'side',
        }),
        h(Tree, {
          items: [{ label: 'Alpha', value: 'p1' }],
          modelValue: treeValue.value,
          indicatorGroup: 'side',
        }),
      ]),
  })
  const screen = await render(Side)
  await settle()
  // The row selects on the click; the route (and the MenuList) follow a few frames later.
  treeValue.value = 'p1'
  await vi.waitFor(() => expect(handoffOn(treeHighlight())).toBe(true))
  menuActive.value = null
  await settle()
  screen.unmount()
})

test('two separate lists in one group (far apart) keep their own highlights', async () => {
  const a = shallowRef<string | null>('p1')
  const b = shallowRef<string | null>(null)
  const Page = defineComponent({
    setup: () => () =>
      h('div', { style: 'width: 240px' }, [
        h(Tree, { items: [{ label: 'Alpha', value: 'p1' }], modelValue: a.value }),
        h('div', { style: 'height: 400px' }),
        h(Tree, { items: [{ label: 'Beta', value: 'p2' }], modelValue: b.value }),
      ]),
  })
  const screen = await render(Page)
  await settle()
  b.value = 'p2'
  await vi.waitFor(() => expect(document.querySelectorAll('.ui-tree-row-highlight').length).toBe(2))
  await settle()
  expect(flying()).toBeUndefined()
  screen.unmount()
})

test('the highlight shows on every frame while the page it goes to is mounting', async () => {
  const { Side, current } = sidebar('sidebar', 150)
  const screen = await render(Side)
  await settle()
  const visible = () =>
    [
      ...document.querySelectorAll(
        '.ui-menu-list-indicator, .ui-tree-row-highlight, .ui-indicator-flight',
      ),
    ].filter((el) => getComputedStyle(el).opacity !== '0').length
  for (const page of ['p2', 'inbox']) {
    current.value = page
    const painted: number[] = []
    const end = performance.now() + 700
    while (performance.now() < end) {
      // A task after the frame's callbacks: what that frame painted.
      await new Promise((done) =>
        requestAnimationFrame(() => {
          const { port1, port2 } = new MessageChannel()
          port1.onmessage = done
          port2.postMessage(0)
        }),
      )
      painted.push(visible())
    }
    expect(new Set(painted)).toEqual(new Set([1]))
  }
  screen.unmount()
})
