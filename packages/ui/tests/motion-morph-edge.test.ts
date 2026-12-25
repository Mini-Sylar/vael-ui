import '../src/style.css'
import { afterEach, expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, shallowRef } from 'vue'
import Popover from '../src/components/Popover/Popover.vue'
import type { PopoverMotion } from '../src/motion/types'

const frame = () => new Promise(requestAnimationFrame)
const panel = () => document.querySelector<HTMLElement>('.ui-popover-panel')
afterEach(() => void (document.body.innerHTML = ''))

/** Where the panel's drawn top edge is, and how far its clip leaves room above it. */
function top(el: HTMLElement) {
  const clip = /^inset\((-?[\d.]+)/.exec(getComputedStyle(el).clipPath)
  const inset = clip ? Number(clip[1]) : -100
  return { edge: el.getBoundingClientRect().top + Math.max(0, inset), room: -inset }
}

// Two boxes with the same top: the edge they share has nowhere to go.
test.each<[string, PopoverMotion]>([
  ['on its own curve', { morph: 'trigger' }],
  ['on a spring', { morph: 'trigger', spring: 'smooth' }],
])('morphing %s, an edge the panel shares with its trigger stays put', async (_, motion) => {
  const open = shallowRef(false)
  render(
    () =>
      h('div', { style: 'position: fixed; left: 80px; top: 60px' }, [
        h(
          Popover as never,
          {
            open: open.value,
            'onUpdate:open': (now: boolean) => (open.value = now),
            openOnTriggerClick: true,
            align: 'start',
            sideOffset: -48,
            motion,
            ui: { panel: { style: { width: '260px', height: '340px' } } },
          },
          {
            trigger: () =>
              h('button', { id: 'from', style: 'width: 48px; height: 48px; display: block' }, '+'),
            default: () => 'Panel',
          },
        ),
      ]),
    { global: { stubs: { transition: false } } },
  )
  const at = document.querySelector('#from')!.getBoundingClientRect().top
  document.querySelector<HTMLElement>('#from')!.click()
  while (!panel()?.hasAttribute('data-ui-m')) await frame()
  const opening: ReturnType<typeof top>[] = []
  while (panel()!.hasAttribute('data-ui-m')) {
    opening.push(top(panel()!))
    await frame()
  }
  expect(opening.length).toBeGreaterThan(8)
  for (const { edge } of opening) expect(Math.abs(edge - at)).toBeLessThan(8)
  // Its shadow comes in as it lands, never cut at the end.
  expect(opening.at(-1)!.room).toBeGreaterThan(30)

  open.value = false
  while (!panel()!.hasAttribute('data-ui-m')) await frame()
  while (panel()) {
    expect(Math.abs(top(panel()!).edge - at)).toBeLessThan(8)
    await frame()
  }
})

// Closing takes the old panel away; the reopened one is a new element, and picks up where it was.
test('reopened while it closes, a morph turns back from where it had got to', async () => {
  const open = shallowRef(false)
  render(
    () =>
      h('div', { style: 'position: fixed; left: 80px; top: 60px' }, [
        h(
          Popover as never,
          {
            open: open.value,
            'onUpdate:open': (now: boolean) => (open.value = now),
            openOnTriggerClick: true,
            motion: { morph: 'trigger' },
            ui: { panel: { style: { width: '260px', height: '340px' } } },
          },
          {
            trigger: () =>
              h('button', { id: 'from', style: 'width: 48px; height: 48px; display: block' }, '+'),
            default: () => 'Panel',
          },
        ),
      ]),
    { global: { stubs: { transition: false } } },
  )
  /** How much of the panel shows: its height less what its clip takes. */
  const shown = () => {
    const el = [...document.querySelectorAll<HTMLElement>('.ui-popover-panel')].at(-1)!
    const inset = Number(/^inset\((-?[\d.]+)/.exec(getComputedStyle(el).clipPath)?.[1] ?? 0)
    return el.offsetHeight - 2 * Math.max(0, inset)
  }
  document.querySelector<HTMLElement>('#from')!.click()
  while (!panel()?.hasAttribute('data-ui-m')) await frame()
  while (panel()!.hasAttribute('data-ui-m')) await frame()
  open.value = false
  while (shown() > 200) await frame()
  const seen = [shown()]
  open.value = true
  for (let i = 0; i < 60; i++) {
    await frame()
    seen.push(shown())
  }
  const turned = Math.min(...seen)
  // Not back on the button (48px), and open again.
  expect(turned, seen.map(Math.round).join(' ')).toBeGreaterThan(90)
  expect(seen.at(-1)).toBe(340)
  const after = seen.slice(seen.indexOf(turned))
  for (let i = 1; i < after.length; i++) expect(after[i]! - after[i - 1]!).toBeGreaterThan(-1)
})
