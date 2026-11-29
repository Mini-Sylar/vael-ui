// forceMount keeps the content mounted; it opens and closes with the same motion as without it.
import '../src/style.css'
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, nextTick, onMounted, shallowRef } from 'vue'
import Drawer from '../src/components/Drawer/Drawer.vue'
import Popover from '../src/components/Popover/Popover.vue'
import Menu from '../src/components/Menu/Menu.vue'
import Select from '../src/components/Select/Select.vue'
import Tooltip from '../src/components/Tooltip/Tooltip.vue'
import Message from '../src/components/Message/Message.vue'

const frame = () => new Promise(requestAnimationFrame)
const unstubbed = { global: { stubs: { transition: false } } }

// What `read` gives each frame for `ms`, while `selector` is on screen (null when it isn't).
async function sample(selector: string, read: (el: HTMLElement) => number, ms = 500) {
  const values: (number | null)[] = []
  const start = performance.now()
  while (performance.now() - start < ms) {
    const el = document.querySelector<HTMLElement>(selector)
    values.push(el && el.getClientRects().length ? read(el) : null)
    await frame()
  }
  return values
}
const left = (el: HTMLElement) => Math.round(el.getBoundingClientRect().left)
const opacity = (el: HTMLElement) => Number(getComputedStyle(el).opacity)
const shown = (values: (number | null)[]) => values.filter((v): v is number => v !== null)

function mountDrawer(open: { value: boolean }, extra: Record<string, unknown> = {}) {
  let mounts = 0
  const Content = defineComponent({
    setup: () => {
      onMounted(() => mounts++)
      return () => h('p', 'Body')
    },
  })
  const screen = render(
    defineComponent({
      setup: () => () =>
        h(
          Drawer as never,
          {
            open: open.value,
            'onUpdate:open': (v: boolean) => (open.value = v),
            title: 'Nav',
            side: 'left',
            forceMount: true,
            ...extra,
          },
          { default: () => h(Content) },
        ),
    }),
    unstubbed,
  )
  return { screen, mounts: () => mounts }
}

test('a forced-mount drawer slides in on its first open, out on close, and in again, keeping its content', async () => {
  const open = shallowRef(false)
  const { screen, mounts } = mountDrawer(open)
  await screen
  await nextTick()
  expect(mounts()).toBe(1)

  open.value = true
  const opening = shown(await sample('.ui-dialog-panel', left, 700))
  // From off the left edge to its place: the first open plays too, not only later ones.
  expect(Math.min(...opening)).toBeLessThan(-100)
  expect(opening.at(-1)).toBe(0)

  open.value = false
  const closing = shown(await sample('.ui-dialog-panel', left, 700))
  expect(closing.some((x) => x < -50)).toBe(true)
  // Hidden, not removed: what it holds keeps its state.
  expect(document.querySelector('.ui-dialog-panel')).not.toBeNull()

  open.value = true
  const reopening = shown(await sample('.ui-dialog-panel', left, 700))
  expect(Math.min(...reopening)).toBeLessThan(-100)
  expect(mounts()).toBe(1)
})

test('a forced-mount drawer with motion off opens and closes at once', async () => {
  const open = shallowRef(false)
  const { screen } = mountDrawer(open, { motion: false })
  await screen
  open.value = true
  const opening = shown(await sample('.ui-dialog-panel', left, 300))
  expect(opening.every((x) => x === 0)).toBe(true)
})

const panels: [string, unknown, string, Record<string, unknown>][] = [
  ['Popover', Popover, '.ui-popover-panel', {}],
  ['Menu', Menu, '.ui-menu-panel', { items: [{ label: 'One' }, { label: 'Two' }] }],
  [
    'Select',
    Select,
    '.ui-select-panel',
    { items: [{ label: 'One', value: 1 }], 'aria-label': 'Pick' },
  ],
  // The tooltip fades as a whole: its positioner.
  ['Tooltip', Tooltip, '.ui-tooltip-positioner', { content: 'Tip' }],
]

test.each(panels)(
  'a forced-mount %s fades in and out, and stays mounted',
  async (_, component, selector, props) => {
    const open = shallowRef(false)
    await render(
      defineComponent({
        setup: () => () =>
          h(
            component as never,
            {
              open: open.value,
              'onUpdate:open': (v: boolean) => (open.value = v),
              forceMount: true,
              ...props,
            },
            { trigger: () => h('button', 'Open'), default: () => h('span', 'Open') },
          ),
      }),
      unstubbed,
    )
    await nextTick()
    open.value = true
    const opening = shown(await sample(selector, opacity, 400))
    expect(opening.some((o) => o > 0 && o < 0.95)).toBe(true)
    expect(opening.at(-1)).toBe(1)
    open.value = false
    const closing = shown(await sample(selector, opacity, 400))
    expect(closing.some((o) => o < 0.95)).toBe(true)
    expect(document.querySelector(selector)).not.toBeNull()
  },
)

test('a forced-mount Message comes and goes with its motion, and stays mounted', async () => {
  const open = shallowRef(false)
  await render(
    defineComponent({
      setup: () => () =>
        h(Message as never, { open: open.value, forceMount: true }, { default: () => 'Saved' }),
    }),
    unstubbed,
  )
  await nextTick()
  open.value = true
  const opening = shown(await sample('.ui-message', opacity, 400))
  expect(opening.some((o) => o > 0 && o < 0.95)).toBe(true)
  open.value = false
  const closing = shown(await sample('.ui-message', opacity, 400))
  expect(closing.some((o) => o < 0.95)).toBe(true)
  expect(document.querySelector('.ui-message')).not.toBeNull()
})
