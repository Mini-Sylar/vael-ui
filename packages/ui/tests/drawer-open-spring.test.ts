// A spring set on a drawer, a sheet or their style times the built-in open as well as the close.
import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, shallowRef } from 'vue'
import ConfigProvider from '../src/components/ConfigProvider/ConfigProvider.vue'
import Drawer from '../src/components/Drawer/Drawer.vue'
import BottomSheet from '../src/components/BottomSheet/BottomSheet.vue'
import Dialog from '../src/components/Dialog/Dialog.vue'
import type { MotionStyle } from '../src/motion/types'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const SLOW = { damping: 1, response: 3 }
const STUBS = { global: { stubs: { transition: false } } }

// How long `prop` animates on `el`: a CSS transition's, or a Web Animation's.
function lengthOf(el: HTMLElement, prop: string): number {
  const found = new RegExp(`(?:^|, )${prop} (\\d+)ms`).exec(el.style.transition)
  if (found) return Number(found[1])
  const run = el
    .getAnimations()
    .find((a) => ((a.effect as KeyframeEffect).getKeyframes?.() ?? []).some((k) => prop in k))
  return Number(run?.effect?.getComputedTiming().duration ?? 0)
}
async function length(selector: string, prop: string): Promise<number> {
  let ms = 0
  await vi.waitFor(() => {
    ms = lengthOf(document.querySelector<HTMLElement>(selector)!, prop)
    expect(ms).toBeGreaterThan(0)
  })
  return ms
}

type Case = { name: string; sheet?: boolean; motion?: object; style?: MotionStyle; app?: object }
function mount({ sheet, motion, style, app }: Case) {
  const open = shallowRef(false)
  const panel = () =>
    h(
      (sheet ? BottomSheet : Drawer) as never,
      {
        open: open.value,
        'onUpdate:open': (v: boolean) => (open.value = v),
        'aria-label': 'Panel',
        motion,
      },
      () => h('p', 'Panel'),
    )
  render(() => h(ConfigProvider, { motion: style ?? app }, panel), STUBS)
  return open
}
async function openAndClose(c: Case) {
  const open = mount(c)
  open.value = true
  const axis = 'translate'
  const opening = await length('.ui-dialog-panel', axis)
  const backdrop = await length('.ui-dialog-overlay', 'opacity')
  await wait(opening + 300)
  await userEvent.keyboard('{Escape}')
  const closing = await length('.ui-dialog-panel', axis)
  return { opening, backdrop, closing }
}

test.each<Case>([
  { name: 'drawer, its own spring', motion: { spring: SLOW } },
  { name: "drawer, the style's drawer key", style: { version: 1, drawer: { spring: SLOW } } },
  { name: "drawer, the style's dialog key", style: { version: 1, dialog: { spring: SLOW } } },
  { name: "drawer, the style's spring", style: { version: 1, spring: SLOW } },
  { name: 'sheet, its own spring', sheet: true, motion: { spring: SLOW } },
  {
    name: "sheet, the style's bottomSheet key",
    sheet: true,
    style: { version: 1, bottomSheet: { spring: SLOW } },
  },
])(
  '$name: the open and the close ride the spring',
  async (c) => {
    const { opening, backdrop, closing } = await openAndClose(c)
    // The drawer token is 500 ms; the slow spring runs for seconds.
    expect(opening).toBeGreaterThan(1500)
    expect(backdrop).toBe(opening)
    expect(closing).toBeGreaterThan(1500)
  },
  20_000,
)

test.each<Case>([{ name: 'drawer, no spring' }, { name: 'sheet, no spring', sheet: true }])(
  '$name: the open keeps the 500 ms drawer token',
  async (c) => {
    const open = mount(c)
    open.value = true
    expect(await length('.ui-dialog-panel', 'translate')).toBe(500)
    expect(await length('.ui-dialog-overlay', 'opacity')).toBe(500)
  },
)

test("the app's spring still opens on the retimed drawer token", async () => {
  const open = mount({ name: 'app', app: { spring: SLOW } })
  open.value = true
  const panel = await length('.ui-dialog-panel', 'translate')
  const token = getComputedStyle(document.querySelector('.ui-dialog-panel')!)
    .getPropertyValue('--ui-duration-drawer')
    .trim()
  expect(`${panel}ms`).toBe(token)
  expect(panel).toBeGreaterThan(1500)
})

test('a dialog grown from its trigger scales on its own spring', async () => {
  const trigger = document.createElement('button')
  document.body.append(trigger)
  trigger.focus()
  render(
    () =>
      h(Dialog as never, {
        open: true,
        origin: 'trigger',
        'aria-label': 'Box',
        motion: { spring: SLOW },
      }),
    STUBS,
  )
  expect(await length('.ui-dialog-panel', 'scale')).toBeGreaterThan(1500)
  trigger.remove()
})

test('a sprung open can be closed midway', async () => {
  const open = mount({ name: 'interrupt', motion: { spring: { damping: 1, response: 0.6 } } })
  open.value = true
  await length('.ui-dialog-panel', 'translate')
  await wait(150)
  await userEvent.keyboard('{Escape}')
  expect(open.value).toBe(false)
  await vi.waitFor(() => expect(document.querySelector('.ui-dialog-panel')).toBeNull(), {
    timeout: 4000,
  })
})
