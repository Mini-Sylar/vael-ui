// A first open plays the same entrance however soon it's clicked: the same transitions, values and
// timing on the same elements as 0.5.8 played, and its after-enter once they've played.
import '../src/style.css'
import { afterEach, expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, nextTick, shallowRef } from 'vue'
import Combobox from '../src/components/Combobox/Combobox.vue'
import Dialog from '../src/components/Dialog/Dialog.vue'
import Drawer from '../src/components/Drawer/Drawer.vue'
import Menu from '../src/components/Menu/Menu.vue'
import Select from '../src/components/Select/Select.vue'

const items = Array.from({ length: 5 }, (_, i) => ({ label: `Item ${i + 1}`, value: String(i) }))
const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const stubs = { global: { stubs: { transition: false } } }
const panel = () => document.querySelector('[class*="-panel"]')
type View = (open: boolean, set: (v: boolean) => void) => unknown

afterEach(() => {
  for (const el of document.querySelectorAll('[class*="-positioner"], .ui-dialog')) el.remove()
})

// Every transition running a frame after the open: on which element, what, from where to where, how.
function entrance() {
  return document
    .getAnimations()
    .filter((a): a is CSSTransition => a instanceof CSSTransition)
    .map((a) => {
      const target = (a.effect as KeyframeEffect).target as Element
      const timing = a.effect!.getTiming()
      const frames = (a.effect as KeyframeEffect).getKeyframes()
      const [from, to] = [frames[0], frames.at(-1)]
      const property = a.transitionProperty
      const key = property.replace(/-(\w)/g, (_, c: string) => c.toUpperCase())
      // A sub-pixel re-measure (the row highlight) moves nothing you can see.
      if (String(from![key]) === String(to![key])) return ''
      // The hover highlight shows when the panel opens under wherever earlier tests left the pointer.
      if (target.classList.contains('ui-indicator')) return ''
      return [
        target.classList[0],
        property,
        // A spring's points end on 0px where the plain transition says none.
        `${String(from![key])} → ${String(to![key]).replace(/^0px$/, 'none')}`,
        `${String(timing.duration)}ms +${timing.delay}ms`,
        // Safari gets a spring's own points as keyframes once it runs (smooth.ts).
        frames.length > 2 ? SPRING : String(timing.easing).slice(0, 40),
      ].join(' | ')
    })
    .filter(Boolean)
    .sort()
}

const EASE = 'cubic-bezier(0.23, 1, 0.32, 1)'
const SPRING = 'linear(0 0%, 0.012 2%, 0.043 4%, 0.087 6'
// The close button's icon (an svg, no class) brightens as focus lands on the button.
const CLOSE_ICON = ' | opacity | 0.6 → 1 | 160ms +0ms | ease'
const dialogLook = [
  CLOSE_ICON,
  `ui-dialog-overlay | opacity | 0 → 1 | 200ms +0ms | ${EASE}`,
  `ui-dialog-panel | opacity | 0 → 1 | 200ms +0ms | ${EASE}`,
  `ui-dialog-panel | scale | 0.96 → none | 200ms +0ms | ${EASE}`,
]
const panelLook = (name: string) => [
  `ui-${name}-chevron | transform | none → rotate(180deg) | 200ms +0ms | ${EASE}`,
  `ui-select-panel | opacity | 0 → 1 | 200ms +0ms | ${EASE}`,
  `ui-select-panel | scale | 0.97 → none | 200ms +0ms | ${EASE}`,
]
// The entrances as 0.5.8 played them, read with this test before the click path changed.
const cases: Record<string, { view: View; look: string[] }> = {
  Dialog: {
    view: (open, set) =>
      h(Dialog as never, { open, 'onUpdate:open': set, title: 'T', description: 'D' }, () => 'B'),
    look: dialogLook,
  },
  'Dialog with a title of its own': {
    view: (open, set) =>
      h(
        Dialog as never,
        {
          open,
          'onUpdate:open': set,
          title: 'T',
          motion: { initial: { title: { opacity: 0, y: 6 } } },
        },
        () => 'B',
      ),
    look: [
      ...dialogLook,
      `ui-dialog-title | opacity | 0 → 1 | 412ms +0ms | ${SPRING}`,
      `ui-dialog-title | translate | 0px 6px → none | 412ms +0ms | ${SPRING}`,
    ],
  },
  Drawer: {
    view: (open, set) => h(Drawer as never, { open, 'onUpdate:open': set, title: 'T' }, () => 'B'),
    look: [
      CLOSE_ICON,
      `ui-dialog-overlay | opacity | 0 → 1 | 500ms +0ms | ${EASE}`,
      'ui-dialog-panel | translate | 100% → none | 500ms +0ms | cubic-bezier(0.32, 0.72, 0, 1)',
    ],
  },
  Select: {
    view: (open, set) =>
      h(Select as never, { items, open, 'onUpdate:open': set, 'aria-label': 'x' }),
    look: panelLook('select'),
  },
  Combobox: {
    view: (open, set) =>
      h(Combobox as never, { items, open, 'onUpdate:open': set, 'aria-label': 'x' }),
    look: panelLook('combobox'),
  },
  Menu: {
    view: (open, set) =>
      h(
        Menu as never,
        { items, open, 'onUpdate:open': set },
        { trigger: () => h('button', { type: 'button' }, 'Open') },
      ),
    look: [
      `ui-menu-panel | opacity | 0 → 1 | 200ms +0ms | ${EASE}`,
      `ui-menu-panel | scale | 0.97 → none | 200ms +0ms | ${EASE}`,
    ],
  },
}

// A spring's first stops, to two decimals: how Safari writes them.
const curveOf = (line: string) =>
  line.replace(/linear\((.*)$/, (_, stops: string) =>
    [
      'linear(',
      ...stops
        .split(',')
        .slice(0, 3)
        .map((stop) => Number(parseFloat(stop).toFixed(2))),
    ].join(' '),
  )

async function firstOpen(view: View, settleFirst: boolean) {
  const open = shallowRef(false)
  const screen = await render(() => view(open.value, (v) => (open.value = v)), stubs)
  if (settleFirst) await wait(100)
  // Drawn once closed: a chevron opened in the frame it mounts has nothing to turn from.
  else document.querySelector('.ui-select-chevron, .ui-combobox-chevron')?.getBoundingClientRect()
  open.value = true
  await nextTick()
  // Opened before its panel's code is in: the entrance starts once it is.
  await vi.waitFor(() => expect(panel()).not.toBeNull())
  await frame()
  await frame()
  const seen = entrance()
  screen.unmount()
  return seen
}

for (const [name, { view, look }] of Object.entries(cases))
  test(`${name}: opened at once or a while after mounting, the same entrance`, async () => {
    expect((await firstOpen(view, true)).map(curveOf)).toEqual(look.map(curveOf))
    expect((await firstOpen(view, false)).map(curveOf)).toEqual(look.map(curveOf))
  })

test('the inner parts a dialog never moves get no transitions of the motion', async () => {
  const open = shallowRef(false)
  await render(() => h(Dialog as never, { open: open.value, title: 'T' }, () => 'Body'), stubs)
  open.value = true
  await vi.waitFor(() => expect(document.querySelector('.ui-dialog-panel')).not.toBeNull())
  await frame()
  const panel = document.querySelector<HTMLElement>('.ui-dialog-panel')!
  expect(panel.style.transition).toContain('opacity')
  for (const part of ['header', 'title', 'body', 'close'])
    expect(document.querySelector<HTMLElement>(`.ui-dialog-${part}`)!.style.transition).toBe('')
})

test('after-enter comes once the entrance has played, not before', async () => {
  const at: number[] = []
  const open = shallowRef(false)
  await render(
    () =>
      h(
        Dialog as never,
        { open: open.value, title: 'T', onAfterEnter: () => at.push(performance.now()) },
        () => 'Body',
      ),
    stubs,
  )
  const start = performance.now()
  open.value = true
  await vi.waitFor(() => expect(at).toHaveLength(1), { timeout: 2000 })
  const panel = document.querySelector('.ui-dialog-panel')!
  const ms = Number.parseFloat(getComputedStyle(panel).getPropertyValue('--ui-duration-enter'))
  expect(at[0]! - start).toBeGreaterThanOrEqual(ms - 20)
  expect(panel.getAnimations()).toHaveLength(0)
})
