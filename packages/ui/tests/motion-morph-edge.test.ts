import '../src/style.css'
import { afterEach, expect, test, vi } from 'vitest'
import { server } from 'vitest/browser'
import { render } from 'vitest-browser-vue'
import { h, shallowRef } from 'vue'
import Popover from '../src/components/Popover/Popover.vue'
import type { PopoverMotion } from '../src/motion/types'

/** A frame as it's drawn: after every other callback of it has run. */
const frame = () =>
  new Promise<void>((done) =>
    requestAnimationFrame(() => {
      const last = new ResizeObserver(() => {
        last.disconnect()
        done()
      })
      last.observe(document.documentElement)
    }),
  )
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

// Chrome moves off the main thread and clips on it: apart, a busy page shows the edge lagging. An
// end delay is what keeps the move there.
test.skipIf(server.browser !== 'chromium')(
  'the panel and its clip move on the same clock, both ways',
  async () => {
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
              trigger: () => h('button', { id: 'from', style: 'width: 48px; height: 48px' }, '+'),
              default: () => 'Panel',
            },
          ),
        ]),
      { global: { stubs: { transition: false } } },
    )
    const move = () =>
      panel()
        ?.getAnimations()
        .find((a) => (a as CSSTransition).transitionProperty === 'translate')
    document.querySelector<HTMLElement>('#from')!.click()
    while (!move()) await frame()
    expect(move()!.effect!.getTiming().endDelay).toBe(1)
    while (panel()!.hasAttribute('data-ui-m')) await frame()
    open.value = false
    while (!move()) await frame()
    expect(move()!.effect!.getTiming().endDelay).toBe(1)
  },
)

// Let out by the clip alone, the shadow wiped out of a panel already open, as a hard edge.
test("a morphing panel's shadow fades in as it lands", async () => {
  const open = shallowRef(false)
  render(
    () =>
      h(
        Popover as never,
        {
          open: open.value,
          'onUpdate:open': (now: boolean) => (open.value = now),
          openOnTriggerClick: true,
          motion: { morph: 'trigger' },
          ui: {
            panel: {
              style: {
                width: '260px',
                height: '340px',
                boxShadow: '0 28px 64px rgb(0 0 0 / 0.8), inset 0 1px rgb(255 255 255 / 0.5)',
              },
            },
          },
        },
        {
          trigger: () => h('button', { id: 'from', style: 'width: 48px; height: 48px' }, '+'),
          default: () => 'Panel',
        },
      ),
    { global: { stubs: { transition: false } } },
  )
  const strength = () => {
    const [outer] = getComputedStyle(panel()!).boxShadow.split(/,(?![^(]*\))/)
    return Number(/([\d.]+)\)/.exec(outer!)?.[1] ?? 0)
  }
  document.querySelector<HTMLElement>('#from')!.click()
  while (!panel()?.hasAttribute('data-ui-m')) await frame()
  const seen: { room: number; strength: number }[] = []
  while (panel()!.hasAttribute('data-ui-m')) {
    seen.push({ room: top(panel()!).room, strength: strength() })
    await frame()
  }
  for (const { room, strength } of seen) if (room <= 0) expect(strength).toBeLessThan(0.1)
  expect(seen.some(({ strength }) => strength > 0.1 && strength < 0.7)).toBe(true)
  expect(strength()).toBeCloseTo(0.8, 2)
  // Gone before it had come in, nothing holds the panel up.
  open.value = false
  await vi.waitFor(() => expect(panel()).toBeNull())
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

// Safari plays a move on its compositor, away from the clip on the page: the move goes by the clip.
test.runIf(server.browser === 'webkit')(
  "in Safari the panel's move goes by its clip, caught halfway too, and ends clean",
  async () => {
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
              trigger: () => h('button', { id: 'from', style: 'width: 48px; height: 48px' }, '+'),
              default: () => 'Panel',
            },
          ),
        ]),
      { global: { stubs: { transition: false } } },
    )
    const run = (prop: string) =>
      panel()
        ?.getAnimations()
        .find((a) => (a as CSSTransition).transitionProperty === prop)
    /** Frames where both ran, checking each. */
    const together = async (frames: number) => {
      let seen = 0
      for (let i = 0; i < frames; i++) {
        await frame()
        const [move, clip] = [run('translate'), run('clip-path')]
        if (!move || clip?.playState !== 'running') continue
        expect(move.playState).toBe('paused')
        expect(Math.abs(Number(move.currentTime) - Number(clip.currentTime))).toBeLessThan(1)
        seen++
      }
      return seen
    }
    open.value = true
    expect(await together(12)).toBeGreaterThan(3)
    open.value = false
    expect(await together(6)).toBeGreaterThan(1)
    open.value = true
    await together(10)
    await vi.waitFor(() => expect(panel()!.hasAttribute('data-ui-m')).toBe(false), 3000)
    await frame()
    expect(
      panel()!
        .getAnimations()
        .filter((a) => a.playState === 'paused'),
    ).toHaveLength(0)
    expect(getComputedStyle(panel()!).translate).toBe('none')
    open.value = false
    await vi.waitFor(() => expect(panel()).toBeNull(), 3000)
  },
)
