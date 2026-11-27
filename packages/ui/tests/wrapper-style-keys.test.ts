// A style's `bottomSheet`, `contextMenu` and `splitButton` keys reach them, over `dialog` and `menu`.
import '../src/style.css'
import { userEvent } from 'vitest/browser'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, shallowRef } from 'vue'
import ConfigProvider from '../src/components/ConfigProvider/ConfigProvider.vue'
import BottomSheet from '../src/components/BottomSheet/BottomSheet.vue'
import ContextMenu from '../src/components/ContextMenu/ContextMenu.vue'
import SplitButton from '../src/components/SplitButton/SplitButton.vue'
import { parseMotionStyle } from '../src/motion/parse'
import type { MotionStyle } from '../src/motion/types'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const SLOW = { damping: 1, response: 3 }
const QUICK = { damping: 1, response: 0.1 }
const STUBS = { global: { stubs: { transition: false } } }
const PANEL = '.ui-dialog-panel'

// How long `translate` animates on `el`: a CSS transition's, or a Web Animation's.
function lengthOf(el: HTMLElement): number {
  const found = /translate (\d+)ms/.exec(el.style.transition)
  if (found) return Number(found[1])
  const run = el
    .getAnimations()
    .find((a) =>
      ((a.effect as KeyframeEffect).getKeyframes?.() ?? []).some((k) => 'translate' in k),
    )
  return Number(run?.effect?.getComputedTiming().duration ?? 0)
}

async function measured(): Promise<number> {
  let ms = 0
  await vi.waitFor(() => {
    ms = lengthOf(document.querySelector<HTMLElement>(PANEL)!)
    expect(ms).toBeGreaterThan(0)
  })
  return ms
}

function renderSheet(style: MotionStyle) {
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
  return open
}

test('parseMotionStyle keeps `bottomSheet`, `contextMenu` and `splitButton`', () => {
  const { style, issues } = parseMotionStyle({
    version: 1,
    bottomSheet: { spring: 'gentle', initial: { panel: { y: '100%' } } },
    contextMenu: { duration: 120 },
    splitButton: { initial: { panel: { opacity: 0 } } },
  })
  expect(issues).toEqual([])
  expect(style.bottomSheet).toBeDefined()
  expect(style.contextMenu).toBeDefined()
  expect(style.splitButton).toBeDefined()
})

test("a style's bottomSheet values retime the sheet's open and close, over the dialog key", async () => {
  const rise = { value: '100%', duration: 1800, easing: 'var(--ui-ease-drawer)' } as const
  const open = renderSheet({
    version: 1,
    dialog: { initial: { panel: { y: { value: '100%', duration: 100 } } } },
    bottomSheet: { initial: { panel: { y: rise } }, exit: { panel: { y: rise } } },
  })
  open.value = true
  expect(await measured()).toBe(1800)
  await wait(2000)
  await userEvent.keyboard('{Escape}')
  expect(await measured()).toBe(1800)
})

test("a style's bottomSheet spring times the sheet's close, over the dialog key", async () => {
  const open = renderSheet({ version: 1, dialog: { spring: QUICK }, bottomSheet: { spring: SLOW } })
  open.value = true
  await vi.waitFor(() => expect(document.querySelector(PANEL)).not.toBeNull())
  await wait(1000)
  await userEvent.keyboard('{Escape}')
  expect(await measured()).toBeGreaterThan(1500)
})

test("with no bottomSheet key, the dialog key's spring still times the sheet's close", async () => {
  const open = renderSheet({ version: 1, spring: QUICK, dialog: { spring: SLOW } })
  open.value = true
  await vi.waitFor(() => expect(document.querySelector(PANEL)).not.toBeNull())
  await wait(3500)
  await userEvent.keyboard('{Escape}')
  expect(await measured()).toBeGreaterThan(1500)
})

for (const [name, component, props, key] of [
  ['ContextMenu', ContextMenu, { items: [{ label: 'Copy' }] }, 'contextMenu'],
  ['SplitButton', SplitButton, { label: 'Save', items: [{ label: 'Save as' }] }, 'splitButton'],
] as const) {
  test(`a style's ${key} key reaches ${name}'s menu, over the menu key; menu alone still does`, async () => {
    const seen: string[] = []
    const hook = (label: string) => () => void seen.push(label)
    const style = shallowRef<MotionStyle>({
      version: 1,
      menu: { enter: hook('menu') },
      [key]: { enter: hook(key) },
    })
    const open = shallowRef(false)
    render(
      () =>
        h(ConfigProvider, { motion: style.value }, () =>
          h(component as never, {
            ...props,
            open: open.value,
            'onUpdate:open': (v: boolean) => (open.value = v),
          }),
        ),
      STUBS,
    )
    open.value = true
    await vi.waitFor(() => expect(seen).toEqual([key]))
    open.value = false
    await vi.waitFor(() => expect(document.querySelector('.ui-menu-panel')).toBeNull())
    style.value = { version: 1, menu: { enter: hook('menu') } }
    open.value = true
    await vi.waitFor(() => expect(seen).toEqual([key, 'menu']))
  })
}
