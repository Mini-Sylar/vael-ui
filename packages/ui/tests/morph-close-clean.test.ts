// Closing a morph: nothing in the panel slides out over its edge, what the button and the panel
// share is never seen twice, and a held `animate` look stays put as the panel fades.
import '../src/style.css'
import { afterEach, expect, test } from 'vitest'
import { render } from 'vitest-browser-vue'
import { h, nextTick, shallowRef, withDirectives } from 'vue'
import Popover from '../src/components/Popover/Popover.vue'
import { holdTarget } from '../src/motion/animateTarget'
import { vAnimate } from '../src/motion/vAnimate'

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
const get = (selector: string) => document.querySelector<HTMLElement>(selector)
afterEach(() => {
  document.body.innerHTML = ''
  document.documentElement.dir = ''
})

async function opened({ size = 40, trade = false } = {}) {
  const open = shallowRef(false)
  const swapped = shallowRef(false)
  const face = (cls: string, px = 40, id = 'close-face') =>
    withDirectives(
      h('i', {
        key: `${cls} ${id}`,
        class: cls,
        style: `display: block; width: ${px}px; height: ${px}px; background: teal`,
      }),
      [[vAnimate, { layoutId: id }]],
    )
  render(
    () =>
      h('div', { style: 'position: fixed; inset-inline-start: 180px; top: 60px' }, [
        h(
          Popover as never,
          {
            open: open.value,
            'onUpdate:open': (now: boolean) => (open.value = now),
            openOnTriggerClick: true,
            align: 'start',
            motion: { morph: 'trigger' },
            ui: { panel: { style: { width: '260px', height: '320px' } } },
          },
          {
            trigger: () =>
              h(
                'button',
                { id: 'from', style: 'width: 52px; height: 52px; padding: 6px; border: 0' },
                [
                  h('i', {
                    class: 'mine',
                    style: 'display: block; width: 40px; height: 40px',
                    'data-layout-id': swapped.value ? 'close-other' : 'close-face',
                  }),
                ],
              ),
            default: () => [
              face('theirs', size, swapped.value ? 'close-other' : 'close-face'),
              h('b', { class: 'name', style: 'display: block' }, 'Alex Morgan'),
              trade && face('other', 28, swapped.value ? 'close-face' : 'close-other'),
            ],
          },
        ),
      ]),
    { global: { stubs: { transition: false } } },
  )
  const panel = () => get('.ui-popover-panel')
  get('#from')!.click()
  while (!panel()?.hasAttribute('data-ui-m')) await frame()
  const first = panel()!.getBoundingClientRect()
  const clip = getComputedStyle(panel()!).clipPath
  while (panel()!.hasAttribute('data-ui-m')) await frame()
  return { open, panel, first, clip, swapped }
}
/** The clip's inset on one side, 0 once it's past the box. */
const cut = (el: Element, side: 0 | 1) => {
  const [top = 0, right = top] = (/^inset\(([^r)]+)/.exec(getComputedStyle(el).clipPath)?.[1] ?? '')
    .split(' ')
    .map((n) => Number.parseFloat(n) || 0)
  return Math.max(0, side ? right : top)
}

test.each(['ltr', 'rtl'])(
  'closing keeps the content in its corner of the box (%s)',
  async (dir) => {
    document.documentElement.dir = dir
    const { open, panel } = await opened()
    const place = () => {
      const box = panel()!.getBoundingClientRect()
      const name = get('.name')!.getBoundingClientRect()
      return {
        top: name.top - box.top - cut(panel()!, 0),
        start: (dir === 'rtl' ? box.right - name.right : name.left - box.left) - cut(panel()!, 1),
      }
    }
    const rest = place()
    open.value = false
    let least = { top: Infinity, start: Infinity }
    let shrunk = 0
    while (panel()) {
      const now = place()
      least = { top: Math.min(least.top, now.top), start: Math.min(least.start, now.start) }
      shrunk = Math.max(shrunk, cut(panel()!, 0))
      await frame()
    }
    expect(shrunk).toBeGreaterThan(80)
    expect(least.top).toBeGreaterThan(rest.top - 4)
    expect(least.start).toBeGreaterThan(rest.start - 4)
  },
)

test.each(['ltr', 'rtl'])('a morph closes onto its button (%s)', async (dir) => {
  document.documentElement.dir = dir
  const { open, panel } = await opened()
  open.value = false
  let last = 0
  while (panel()) {
    const { left, width } = panel()!.getBoundingClientRect()
    last = left + width / 2
    await frame()
  }
  const { left, width } = get('#from')!.getBoundingClientRect()
  expect(Math.abs(last - left - width / 2)).toBeLessThan(6)
})

test('what the button and the panel share is seen once as they meet', async () => {
  const { open, panel } = await opened()
  open.value = false
  let apart = 0
  let met = 0
  for (; panel(); await frame()) {
    if (Number(getComputedStyle(get('#from')!).opacity) > 0) {
      met++
      // Faded out whole: where its copy sits in that frame shows nowhere.
      if (getComputedStyle(panel()!).opacity === '0') continue
      const a = get('.mine')!.getBoundingClientRect()
      const b = get('.theirs')!.getBoundingClientRect()
      apart = Math.max(apart, Math.hypot(a.left - b.left, a.top - b.top))
    }
  }
  expect(met).toBeGreaterThan(2)
  expect(apart).toBeLessThan(1.5)
  expect(getComputedStyle(get('.mine')!).translate).toBe('none')
})

test('a shared element of another size shrinks into its match, whole', async () => {
  const { open, panel } = await opened({ size: 80 })
  open.value = false
  let near = Infinity
  let sliced = 0
  while (panel()) {
    const a = get('.mine')!.getBoundingClientRect()
    const b = get('.theirs')!.getBoundingClientRect()
    const box = panel()!.getBoundingClientRect()
    if (Number(getComputedStyle(panel()!).opacity) > 0.2)
      sliced = Math.max(
        sliced,
        b.right - (box.right - cut(panel()!, 1)),
        box.top + cut(panel()!, 0) - b.top,
      )
    near = Math.min(near, Math.hypot(b.left - a.left, b.top - a.top, b.width - a.width))
    await frame()
  }
  expect(near).toBeLessThan(2)
  expect(sliced).toBeLessThan(1)
})

test('closed while two faces change places, the one in use goes home', async () => {
  const { open, panel, swapped } = await opened({ size: 80, trade: true })
  swapped.value = true
  await nextTick()
  for (let i = 0; i < 6; i++) await frame()
  const caught = get('.theirs')!.getBoundingClientRect()
  open.value = false
  await nextTick()
  let first: DOMRect | undefined
  let near = Infinity
  let above = 0
  while (panel()) {
    const a = get('.mine')!.getBoundingClientRect()
    const b = get('.theirs')!.getBoundingClientRect()
    if (panel()!.hasAttribute('data-ui-m')) first ??= b
    above = Math.max(above, panel()!.getBoundingClientRect().top + cut(panel()!, 0) - b.top)
    near = Math.min(near, Math.hypot(b.left - a.left, b.top - a.top, b.width - a.width))
    await frame()
  }
  // No jump as it's caught.
  expect(Math.hypot(first!.left - caught.left, first!.top - caught.top)).toBeLessThan(40)
  expect(near).toBeLessThan(2)
  expect(above).toBeLessThan(1)
})

// Vapor lets a directive go before its panel starts to leave: the look has to outlive it.
test.each([
  ['held', (at: ReturnType<typeof holdTarget>) => at.update({ x: '-100%' }, {}, undefined, false)],
  [
    'scrubbed',
    (at: ReturnType<typeof holdTarget>) => at.scrub({ x: ['0%', '-100%'] }, 1, {}, true),
  ],
])('a %s look stays on an element that goes with its panel', async (_, show) => {
  const el = document.body.appendChild(document.createElement('div'))
  // Its own from before, as an entrance leaves it.
  el.style.translate = '0%'
  const target = holdTarget(el)
  show(target)
  await frame()
  await frame()
  expect(getComputedStyle(el).translate).toBe('-100%')
  target.stop(true)
  expect(getComputedStyle(el).translate).toBe('-100%')
})
