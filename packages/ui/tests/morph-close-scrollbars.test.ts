// A closing morph moves its content through its box: where scrollbars take up room, none may show.
import '../src/style.css'
import { expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, nextTick, shallowRef, withDirectives } from 'vue'
import Popover from '../src/components/Popover/Popover.vue'
import { vAnimate } from '../src/motion/vAnimate'

const frame = () => new Promise(requestAnimationFrame)
const get = (selector: string) => document.querySelector<HTMLElement>(selector)

// Scrollbars as Windows draws them, before the first morph looks.
const classic = document.createElement('style')
classic.textContent = '::-webkit-scrollbar { width: 15px; height: 15px }'
document.head.append(classic)

// Headless Chromium draws none, whatever the style says.
const probe = document.createElement('div')
probe.style.cssText = 'width: 50px; height: 50px; overflow: scroll'
document.body.append(probe)
const drawn = probe.offsetWidth > probe.clientWidth
probe.remove()

async function opened() {
  const open = shallowRef(false)
  const face = (layoutId: string) =>
    withDirectives(h('i', { style: 'display: block; width: 40px; height: 40px' }), [
      [vAnimate, { layoutId }],
    ])
  await render(
    () =>
      h('div', { style: 'position: fixed; left: 180px; top: 60px' }, [
        h(
          Popover as never,
          {
            open: open.value,
            'onUpdate:open': (now: boolean) => (open.value = now),
            openOnTriggerClick: true,
            align: 'start',
            motion: { morph: 'trigger' },
            ui: { panel: { style: { width: '260px' } } },
          },
          {
            trigger: () =>
              h('button', { id: 'from', style: 'width: 52px; height: 52px' }, [
                h('i', {
                  style: 'display: block; width: 40px; height: 40px',
                  'data-layout-id': 'bars-face',
                }),
              ]),
            default: () => [face('bars-face'), h('div', { style: 'height: 240px' }, 'Alex Morgan')],
          },
        ),
      ]),
    { global: { stubs: { transition: false } } },
  )
  const panel = () => get('.ui-popover-panel')
  get('#from')!.click()
  while (!panel()?.hasAttribute('data-ui-m')) await frame()
  while (panel()!.hasAttribute('data-ui-m')) await frame()
  return { open, panel }
}

test.skipIf(!drawn).each([false, true])(
  'a panel whose content fits shows no scrollbars as it closes (caught mid-way: %s)',
  async (caught) => {
    const { open, panel } = await opened()
    const body = () => getComputedStyle(get('.ui-popover-body')!).overflowY
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect(body()).toBe('auto')
    if (caught)
      for (const next of [false, true]) {
        open.value = next
        for (let i = 0; i < 6; i++) await frame()
      }
    open.value = false
    const shown: number[] = []
    const seen = new Set<string>()
    await nextTick()
    await frame()
    while (panel()) {
      seen.add(body())
      const box = get('.ui-popover-body')!
      shown.push(box.offsetWidth - box.clientWidth)
      await frame()
    }
    expect([...seen]).toEqual(['hidden'])
    expect(Math.max(...shown)).toBe(0)
  },
)
