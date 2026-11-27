// The app's spring reaches what says it follows it: useTween, a drawer's close, a teleported v-animate.
import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, shallowRef, Teleport, withDirectives } from 'vue'
import ConfigProvider from '../src/components/ConfigProvider/ConfigProvider.vue'
import Drawer from '../src/components/Drawer/Drawer.vue'
import BottomSheet from '../src/components/BottomSheet/BottomSheet.vue'
import Dialog from '../src/components/Dialog/Dialog.vue'
import { animate } from '../src/motion/animate'
import { useTween } from '../src/motion/useTween'
import { vAnimate } from '../src/motion/vAnimate'
import type { MotionStyle } from '../src/motion/types'

const frame = () => new Promise(requestAnimationFrame)
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const SLOW = { damping: 1, response: 3 }
const QUICK = { damping: 1, response: 0.1 }
const STUBS = { global: { stubs: { transition: false } } }

test("useTween rides the nearest ConfigProvider's spring", async () => {
  const total = shallowRef(0)
  const seen: number[] = []
  const Total = defineComponent({
    setup() {
      const shown = useTween(() => total.value)
      return () => {
        seen.push(shown.value)
        return h('span', Math.round(shown.value))
      }
    },
  })
  render(() => h(ConfigProvider, { motion: { spring: SLOW } }, () => h(Total)))
  await frame()
  total.value = 100
  await wait(400)
  // On vael-ui's default spring (0.32 s) it would be nearly there by now.
  expect(seen.at(-1)!).toBeGreaterThan(0)
  expect(seen.at(-1)!).toBeLessThan(60)
})

// How long `prop` animates on `el`: a CSS transition's, or a Web Animation's.
function lengthOf(el: HTMLElement, prop: string): number {
  const found = new RegExp(`${prop} (\\d+)ms`).exec(el.style.transition)
  if (found) return Number(found[1])
  const run = el
    .getAnimations()
    .find((a) => ((a.effect as KeyframeEffect).getKeyframes?.() ?? []).some((k) => prop in k))
  return Number(run?.effect?.getComputedTiming().duration ?? 0)
}

// A panel's leaving `translate`, in ms.
async function closeLength(panelSelector: string): Promise<number> {
  await userEvent.keyboard('{Escape}')
  let ms = 0
  await vi.waitFor(() => {
    const panel = document.querySelector<HTMLElement>(panelSelector)!
    ms = lengthOf(panel, 'translate')
    expect(ms).toBeGreaterThan(0)
  })
  return ms
}

test("a style's drawer spring times a drawer's close, over the dialog key", async () => {
  const style: MotionStyle = { version: 1, dialog: { spring: QUICK }, drawer: { spring: SLOW } }
  const open = shallowRef(false)
  render(
    () =>
      h(ConfigProvider, { motion: style }, () =>
        h(
          Drawer,
          { open: open.value, 'onUpdate:open': (v: boolean) => (open.value = v), side: 'right' },
          () => h('p', 'Drawer'),
        ),
      ),
    STUBS,
  )
  open.value = true
  await vi.waitFor(() => expect(document.querySelector('.ui-dialog-panel')).not.toBeNull())
  await wait(3500)
  // The slow spring runs for seconds, the quick one for a fraction of one.
  expect(await closeLength('.ui-dialog-panel')).toBeGreaterThan(1500)
})

test("a style's dialog spring times a sheet's close", async () => {
  const style: MotionStyle = { version: 1, spring: QUICK, dialog: { spring: SLOW } }
  const open = shallowRef(false)
  render(
    () =>
      h(ConfigProvider, { motion: style }, () =>
        h(
          BottomSheet,
          {
            open: open.value,
            'onUpdate:open': (v: boolean) => (open.value = v),
            'aria-label': 'Sheet',
          },
          () => h('p', 'Sheet'),
        ),
      ),
    STUBS,
  )
  open.value = true
  await vi.waitFor(() => expect(document.querySelector('.ui-dialog-panel')).not.toBeNull())
  await wait(3500)
  expect(await closeLength('.ui-dialog-panel')).toBeGreaterThan(1500)
})

test.each([false, true])(
  "a v-animate rides its provider's spring (teleported: %s)",
  async (far) => {
    const look = shallowRef(0)
    render(() =>
      h(ConfigProvider, { motion: { spring: SLOW } }, () =>
        h(Teleport, { to: 'body', disabled: !far }, [
          withDirectives(h('div', { class: 'far' }, 'Far'), [
            [vAnimate, { animate: { x: look.value } }],
          ]),
        ]),
      ),
    )
    await wait(100)
    look.value = 40
    let ms = 0
    await vi.waitFor(() => {
      const el = document.querySelector<HTMLElement>('.far')!
      const run = el
        .getAnimations()
        .find((a) => (a.effect as KeyframeEffect).getKeyframes().at(-1)?.translate === '40px')
      ms = Number(run?.effect?.getComputedTiming().duration ?? 0)
      expect(ms).toBeGreaterThan(0)
    })
    expect(ms).toBeGreaterThan(1500)
  },
)

test("animate() inside a teleported dialog rides the provider's spring", async () => {
  render(
    () =>
      h(ConfigProvider, { motion: { spring: SLOW } }, () =>
        h(Dialog as never, { open: true, 'aria-label': 'Box' }, () =>
          h('div', { class: 'box' }, 'Box'),
        ),
      ),
    STUBS,
  )
  await vi.waitFor(() => expect(document.querySelector('.box')).not.toBeNull())
  const el = document.querySelector<HTMLElement>('.box')!
  animate(el, { x: 40 })
  await vi.waitFor(() => expect(lengthOf(el, 'translate')).toBeGreaterThan(0))
  expect(lengthOf(el, 'translate')).toBeGreaterThan(1500)
})

test("a component's own look with no timing rides the provider's { spring }", async () => {
  render(
    () =>
      h(ConfigProvider, { motion: { spring: SLOW } }, () =>
        h(
          Dialog as never,
          { open: true, 'aria-label': 'Look', motion: { initial: { panel: { y: 40 } } } },
          () => h('p', 'Look'),
        ),
      ),
    STUBS,
  )
  let ms = 0
  await vi.waitFor(() => {
    ms = lengthOf(document.querySelector<HTMLElement>('.ui-dialog-panel')!, 'translate')
    expect(ms).toBeGreaterThan(0)
  })
  expect(ms).toBeGreaterThan(1500)
})

test('animate() inside a teleported dialog is instant under motion: false', async () => {
  render(
    () =>
      h(ConfigProvider, { motion: false }, () =>
        h(Dialog as never, { open: true, 'aria-label': 'Still' }, () =>
          h('div', { class: 'still' }, 'Still'),
        ),
      ),
    STUBS,
  )
  await vi.waitFor(() => expect(document.querySelector('.still')).not.toBeNull())
  const el = document.querySelector<HTMLElement>('.still')!
  animate(el, { x: 40 })
  await vi.waitFor(() => expect(getComputedStyle(el).translate).toBe('40px'))
  expect(el.getAnimations().filter((a) => a.playState === 'running')).toHaveLength(0)
})
