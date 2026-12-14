// A truncated label (`overflow: hidden`) still shows its descenders and accents, and the room
// that keeps them costs no layout.
import '../src/style.css'
import { beforeAll, expect, onTestFinished, test, vi } from 'vitest'
import { page } from 'vitest/browser'
import { render } from 'vitest-browser-vue'
import { h } from 'vue'
import { settled } from '../src/motion'
import type { VNode } from 'vue'
import Badge from '../src/components/Badge/Badge.vue'
import Breadcrumb from '../src/components/Breadcrumb/Breadcrumb.vue'
import Button from '../src/components/Button/Button.vue'
import Chip from '../src/components/Chip/Chip.vue'
import Input from '../src/components/Input/Input.vue'
import MenuList from '../src/components/MenuList/MenuList.vue'
import Select from '../src/components/Select/Select.vue'
import Tag from '../src/components/Tag/Tag.vue'

const TEXT = 'Backlog grouping Éclair Ågp'
const trunc = 'trunc'

beforeAll(() => {
  const style = document.createElement('style')
  style.textContent = `body { font-family: system-ui, sans-serif }
    .${trunc}, .trunc-all .ui-menu-list-item-label { overflow: hidden; text-overflow: ellipsis;
      white-space: nowrap; min-inline-size: 0 }`
  document.head.appendChild(style)
})

// How far the glyphs' ink pokes out of the element's clip box, in px: [above, below].
function inkClipped(el: HTMLElement) {
  const textNode = [...el.querySelectorAll('*'), el]
    .flatMap((n) => [...n.childNodes])
    .find((n) => n.nodeType === 3 && n.textContent!.trim())!
  const range = document.createRange()
  range.selectNodeContents(textNode)
  const ctx = document.createElement('canvas').getContext('2d')!
  ctx.font = getComputedStyle(textNode.parentElement!).font
  const ink = ctx.measureText(textNode.textContent!.trim())
  // The text's rect is its font's content area: the baseline sits the font's ascent below its top.
  const baseline = range.getBoundingClientRect().top + ink.fontBoundingBoxAscent
  const box = el.getBoundingClientRect()
  return [
    box.top - (baseline - ink.actualBoundingBoxAscent),
    baseline + ink.actualBoundingBoxDescent - box.bottom,
  ]
}

const cases: [string, () => VNode, string][] = [
  [
    'Button',
    () =>
      h(Button, { ui: { label: { class: trunc, style: { maxInlineSize: '6rem' } } } }, () => TEXT),
    '.ui-button-label',
  ],
  [
    'Button sm',
    () =>
      h(
        Button,
        { size: 'sm', ui: { label: { class: trunc, style: { maxInlineSize: '6rem' } } } },
        () => TEXT,
      ),
    '.ui-button-label',
  ],
  [
    'Button truncated on its root',
    () => h(Button, { class: trunc, style: 'max-inline-size: 6rem' }, () => TEXT),
    '.ui-button-label',
  ],
  [
    'Button row, one line tall, truncated on its root',
    () =>
      h(
        Button,
        {
          class: trunc,
          variant: 'ghost',
          style: 'max-inline-size: 6rem; block-size: auto; padding-block: 0.375rem',
        },
        () => TEXT,
      ),
    '.ui-button-label',
  ],
  [
    'Tag',
    () => h(Tag, { style: 'max-inline-size: 6rem', ui: { label: trunc } }, () => TEXT),
    '.ui-tag-label',
  ],
  [
    'Badge',
    () => h(Badge, { style: 'max-inline-size: 3rem', ui: { root: trunc } }, () => TEXT),
    '.ui-badge',
  ],
  ['Chip', () => h(Chip, { label: TEXT, style: 'max-inline-size: 6rem' }), '.ui-chip-label'],
  [
    'Select value',
    () =>
      h(Select as never, {
        modelValue: 'a',
        items: [{ label: TEXT, value: 'a' }],
        'aria-label': 'S',
        style: 'inline-size: 8rem',
      }),
    '.ui-select-value, .ui-animated-text-value',
  ],
  [
    'Input display',
    () =>
      h(Input as never, { modelValue: TEXT, style: 'inline-size: 8rem' }, { display: () => TEXT }),
    '.ui-input-display',
  ],
  [
    'MenuList row',
    () =>
      h('div', { class: 'trunc-all', style: 'inline-size: 8rem' }, [
        h(MenuList as never, { items: [{ label: TEXT, href: '#' }] }),
      ]),
    '.ui-menu-list-item-label',
  ],
  [
    'Breadcrumb trail',
    () =>
      h('div', { class: 'trunc-all', style: 'inline-size: 8rem' }, [
        h(Breadcrumb as never, { items: [{ label: 'Home', href: '#' }, { label: TEXT }] }),
      ]),
    '.ui-breadcrumb-list',
  ],
]

// Every element that clips text and is cut short by it.
function clippers(root: Element) {
  return [root, ...root.querySelectorAll<HTMLElement>('*')].filter((el): el is HTMLElement => {
    const cs = getComputedStyle(el)
    return cs.overflowX !== 'visible' && el.scrollWidth > el.clientWidth && !!el.textContent?.trim()
  })
}

test.each(cases)(
  '%s: a truncated label keeps its ink inside its clip box',
  async (_, view, sel) => {
    const screen = await render(view)
    let found: HTMLElement[] = []
    await vi.waitFor(() => {
      found = clippers(screen.container)
      expect(
        found.some((el) => el.matches(sel)),
        'truncates',
      ).toBe(true)
    })
    // The truncating element, and every part around it that clips too: a part that cuts the
    // ink off above or below needn't overflow sideways itself.
    const clipping = new Set<HTMLElement>(found)
    for (const el of found) {
      for (let up = el.parentElement; up && up !== screen.container; up = up.parentElement) {
        const cs = getComputedStyle(up)
        if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') clipping.add(up)
      }
    }
    for (const el of clipping) {
      const [above, below] = inkClipped(el)
      expect(above, `${el.className} clipped above`).toBeLessThanOrEqual(0.5)
      expect(below, `${el.className} clipped below`).toBeLessThanOrEqual(0.5)
    }
  },
)

// The room costs nothing: a label that fits sits where it did, in a button of the same size.
test.each([
  ['Button', () => h(Button, null, () => 'Backlog'), '.ui-button', '.ui-button-label'],
  ['icon Button', () => h(Button, { icon: true }, () => 'g'), '.ui-button', '.ui-button-label'],
  ['Tag', () => h(Tag, null, () => 'Backlog'), '.ui-tag', '.ui-tag-label'],
] as const)(
  '%s: the room leaves layout and centring as they were',
  async (_, view, rootSel, sel) => {
    await render(view)
    const root = document.querySelector<HTMLElement>(rootSel)!
    const label = document.querySelector<HTMLElement>(sel)!
    const measure = () => {
      const range = document.createRange()
      range.selectNodeContents(label)
      const text = range.getBoundingClientRect()
      const box = root.getBoundingClientRect()
      return [box.width, box.height, text.top - box.top, text.left - box.left]
    }
    const withRoom = measure()
    label.style.padding = '0'
    label.style.margin = '0'
    expect(withRoom).toEqual(measure())
  },
)

// The pixels: a clipped label paints exactly what the same label unclipped does.
// Shot once motion and fonts have settled and a frame has painted, so only the clip can differ.
const shoot = async (el: HTMLElement) => {
  await settled()
  await document.fonts.ready
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
  // A busy run can paint noise into one shot: take shots until two in a row agree.
  const one = async () =>
    (await page.screenshot({ element: el, base64: true, save: false })) as unknown as string
  let last = await one()
  for (let i = 0; i < 6; i++) {
    const next = await one()
    if (next === last) return next
    last = next
  }
  return last
}
test.each([
  [
    'Button',
    'system-ui, sans-serif',
    () => h(Button, { ui: { label: trunc } }, () => 'Everyday Backlog'),
  ],
  [
    'Button serif',
    'Georgia, serif',
    () => h(Button, { ui: { label: trunc } }, () => 'Everyday Backlog'),
  ],
  [
    'Button sm',
    'system-ui, sans-serif',
    () => h(Button, { size: 'sm', ui: { label: trunc } }, () => 'Éclair gypsy'),
  ],
  ['Tag', 'system-ui, sans-serif', () => h(Tag, { ui: { label: trunc } }, () => 'Backlog gypsy')],
] as const)('%s: clipping a label hides no pixels', async (_, font, view) => {
  const screen = await render(() =>
    h('div', { style: `font-family: ${font}; padding: 8px; display: inline-block` }, [view()]),
  )
  const root = screen.container.firstElementChild as HTMLElement
  const label = root.querySelector<HTMLElement>('.trunc')!
  // Shot over the label's own columns, full height: what the clip room is for. A last glyph's
  // sideways overhang and the root's anti-aliased corners vary by font and rasteriser.
  const box = document.body.appendChild(document.createElement('div'))
  const [l, r] = [label.getBoundingClientRect(), root.getBoundingClientRect()]
  Object.assign(box.style, {
    position: 'fixed',
    left: `${l.left + 2}px`,
    top: `${r.top}px`,
    width: `${l.width - 4}px`,
    height: `${r.height}px`,
    pointerEvents: 'none',
  })
  onTestFinished(() => box.remove())
  const clipped = await shoot(box)
  label.style.setProperty('overflow', 'visible', 'important')
  const shown = await shoot(box)
  expect(clipped === shown, 'clipped pixels').toBe(true)
  // And the check bites: with no room, the tails go.
  label.style.removeProperty('overflow')
  label.style.paddingBlock = '0'
  label.style.marginBlock = '0'
  expect((await shoot(box)) === shown, 'room matters').toBe(false)
})
