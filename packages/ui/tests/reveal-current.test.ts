// The current page's row comes into view in its list as the page changes (MenuList, Tree).
import '../src/style.css'
import { page, userEvent } from 'vitest/browser'
import { expect, test, vi } from 'vitest'
import { render } from 'vitest-browser-vue'
import { defineComponent, h, nextTick, shallowRef, withDirectives } from 'vue'
import MenuList from '../src/components/MenuList/MenuList.vue'
import Tree from '../src/components/Tree/Tree.vue'
import { vScrollMask } from '../src/directives/vScrollMask'

const frame = () => new Promise(requestAnimationFrame)
const values = Array.from({ length: 30 }, (_, i) => `p${i}`)
const items = values.map((value) => ({ value, label: `Project ${value}` }))

// A sidebar: a short scrolling list, on a page taller than the screen.
function mountList(active = shallowRef('p0'), kind: 'menu' | 'tree' = 'menu', masked = false) {
  const Host = defineComponent({
    setup: () => () =>
      h('div', { style: 'block-size: 200vh' }, [
        withDirectives(
          h(
            'div',
            { class: 'side', style: 'block-size: 160px; overflow-y: auto; inline-size: 240px' },
            [
              kind === 'menu'
                ? h(MenuList as never, { items, active: active.value })
                : h(Tree as never, { items, modelValue: active.value, filterable: false }),
            ],
          ),
          masked ? [[vScrollMask]] : [],
        ),
        h('p', { class: 'away', style: 'margin-top: 400px' }, 'Elsewhere on the page'),
      ]),
  })
  render(Host)
  return { active, side: () => document.querySelector<HTMLElement>('.side')! }
}
const rowOf = (side: HTMLElement, value: string) =>
  [...side.querySelectorAll<HTMLElement>('[aria-current="page"], [aria-selected="true"]')].find(
    (el) => el.textContent?.includes(`Project ${value}`),
  )
const inView = (side: HTMLElement, row: HTMLElement) => {
  const a = side.getBoundingClientRect()
  const b = row.getBoundingClientRect()
  return b.top >= a.top - 0.5 && b.bottom <= a.bottom + 0.5
}
// The pointer away from the list, as after clicking a link elsewhere.
const pointerAway = () => userEvent.hover(page.getByText('Elsewhere on the page'))

for (const kind of ['menu', 'tree'] as const)
  test(`${kind}: opened on a page deep in the list, its row is in view at once`, async () => {
    const { side } = mountList(shallowRef('p25'), kind)
    await vi.waitFor(() => expect(rowOf(side(), 'p25')).toBeTruthy())
    await frame()
    expect(inView(side(), rowOf(side(), 'p25')!)).toBe(true)
  })

test('a page opened from elsewhere scrolls its row in as the highlight glides, and never the page', async () => {
  const { active, side } = mountList()
  await pointerAway()
  await frame()
  const pageTop = scrollY
  active.value = 'p20'
  await nextTick()
  // Mid-way: it moves over a few frames, not in one jump. Safari's scroll offsets are whole pixels.
  let mid = 0
  for (let i = 0; i < 20 && !mid; i++) {
    await frame()
    mid = side().scrollTop
  }
  await vi.waitFor(() => expect(inView(side(), rowOf(side(), 'p20')!)).toBe(true))
  expect(mid).toBeGreaterThan(0)
  expect(mid).toBeLessThan(side().scrollTop)
  expect(scrollY).toBe(pageTop)
  // Only as far as needed: the row sits at the bottom edge, not centred.
  const gap =
    side().getBoundingClientRect().bottom - rowOf(side(), 'p20')!.getBoundingClientRect().bottom
  expect(gap).toBeLessThan(8)
})

for (const opened of ['on mount', 'from elsewhere'] as const)
  test(`in a v-scroll-mask list, ${opened}, the row lands clear of the edge fade`, async () => {
    const { active, side } = mountList(
      shallowRef(opened === 'on mount' ? 'p20' : 'p0'),
      'menu',
      true,
    )
    await pointerAway()
    if (opened === 'from elsewhere') {
      await frame()
      active.value = 'p20'
    }
    await vi.waitFor(() => expect(side().classList.contains('scroll-fade')).toBe(true))
    await vi.waitFor(() => {
      const fade = Math.max(0.09 * 160, Math.min(32, 0.25 * 160))
      const gap =
        side().getBoundingClientRect().bottom - rowOf(side(), 'p20')!.getBoundingClientRect().bottom
      expect(gap).toBeGreaterThanOrEqual(fade - 0.5)
      expect(gap).toBeLessThan(fade + 8)
    })
  })

test('a row already in view moves nothing', async () => {
  const { active, side } = mountList()
  await pointerAway()
  active.value = 'p2'
  await nextTick()
  await new Promise((done) => setTimeout(done, 300))
  expect(side().scrollTop).toBe(0)
})

test('with the pointer over the list, or just after it was scrolled, it stays where it is', async () => {
  const { active, side } = mountList()
  await userEvent.hover(side())
  active.value = 'p20'
  await nextTick()
  await new Promise((done) => setTimeout(done, 300))
  expect(side().scrollTop).toBe(0)

  await pointerAway()
  side().scrollTop = 40
  await frame()
  active.value = 'p25'
  await nextTick()
  await new Promise((done) => setTimeout(done, 300))
  expect(side().scrollTop).toBe(40)
})

test('Tree: a page opened from elsewhere brings its row into view', async () => {
  const { active, side } = mountList(shallowRef('p0'), 'tree')
  await pointerAway()
  await frame()
  active.value = 'p22'
  await vi.waitFor(() => expect(inView(side(), rowOf(side(), 'p22')!)).toBe(true))
})

for (const kind of ['menu', 'tree'] as const)
  test(`${kind}: on screen the highlight goes straight to its row, never past the list's edge`, async () => {
    const { active, side } = mountList(shallowRef('p0'), kind)
    await pointerAway()
    await new Promise((done) => setTimeout(done, 300))
    const highlight = () =>
      side().querySelector<HTMLElement>(
        kind === 'menu' ? '.ui-menu-list-indicator' : '.ui-tree-row-highlight',
      )
    const tops: number[] = []
    let filming = true
    const film = () => {
      const box = highlight()?.getBoundingClientRect()
      if (box) tops.push(box.top - side().getBoundingClientRect().top)
      if (filming) requestAnimationFrame(film)
    }
    active.value = 'p20'
    await nextTick()
    requestAnimationFrame(film)
    await new Promise((done) => setTimeout(done, 400))
    filming = false
    for (let i = 1; i < tops.length; i++) expect(tops[i]!).toBeGreaterThanOrEqual(tops[i - 1]! - 1)
    expect(Math.max(...tops)).toBeLessThanOrEqual(side().clientHeight)
    expect(inView(side(), rowOf(side(), 'p20')!)).toBe(true)
  })

test('a page handed from a MenuList to a Tree row out of view flies to where the row will rest', async () => {
  const current = shallowRef('home')
  const Host = defineComponent({
    setup: () => () =>
      h('div', { style: 'block-size: 200vh' }, [
        h(
          'div',
          { class: 'side', style: 'block-size: 200px; overflow-y: auto; inline-size: 240px' },
          [
            h(MenuList as never, {
              items: [{ value: 'home', label: 'Home' }],
              active: current.value,
              indicatorGroup: 'side',
            }),
            h(Tree as never, {
              items,
              modelValue: current.value === 'home' ? null : current.value,
              filterable: false,
              indicatorGroup: 'side',
            }),
          ],
        ),
        h('p', { class: 'away', style: 'margin-top: 400px' }, 'Elsewhere on the page'),
      ]),
  })
  render(Host)
  const side = document.querySelector<HTMLElement>('.side')!
  await pointerAway()
  await new Promise((done) => setTimeout(done, 300))
  const bottoms: number[] = []
  let flew = false
  let filming = true
  const film = () => {
    const flight = document.querySelector('.ui-indicator-flight')
    if (flight) {
      flew = true
      bottoms.push(flight.getBoundingClientRect().bottom - side.getBoundingClientRect().bottom)
    }
    if (filming) requestAnimationFrame(film)
  }
  requestAnimationFrame(film)
  current.value = 'p20'
  await vi.waitFor(() => expect(flew && !document.querySelector('.ui-indicator-flight')).toBe(true))
  filming = false
  // Never past the list's edge, towards where the row was before the scroll.
  expect(Math.max(...bottoms)).toBeLessThan(1)
  expect(inView(side, rowOf(side, 'p20')!)).toBe(true)
})
