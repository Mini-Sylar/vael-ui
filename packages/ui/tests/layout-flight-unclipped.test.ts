// A shared element that would be clipped on its way (a card with overflow) flies as a copy in the
// top layer, homes in on the real one, and hands over to it when it lands.
import { afterEach, expect, test } from 'vitest'
import { appear } from '../src/motion/css'
import { arriveLayout, rememberLayout } from '../src/motion/layout'

afterEach(() => document.body.replaceChildren())

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function scene(clip: string) {
  const holder = document.createElement('div')
  holder.style.cssText = `position: absolute; left: 400px; top: 300px; width: 200px; height: 120px; ${clip}`
  const big = document.createElement('div')
  big.style.cssText = 'position: fixed; left: 20px; top: 20px; width: 360px; height: 240px'
  const thumb = document.createElement('div')
  thumb.id = 'thumb'
  thumb.style.cssText = 'width: 80px; height: 50px; background: tomato; border: 2px solid navy'
  holder.append(thumb)
  document.body.append(big, holder)
  return { big, thumb }
}

test('inside a clipping card it flies in the top layer, and lands on the real element', async () => {
  const { big, thumb } = scene('overflow: hidden')
  rememberLayout(big, 'photo')
  arriveLayout(thumb, 'photo', { duration: 600, easing: 'linear' }, () => {})
  await wait(30)
  const copy = document.querySelector<HTMLElement>('[popover]')!
  expect(copy).toBeTruthy()
  expect(copy.matches(':popover-open')).toBe(true)
  // Hidden from assistive tech and the pointer, and the real one waits unseen.
  expect(copy.getAttribute('aria-hidden')).toBe('true')
  expect(copy.hasAttribute('id')).toBe(false)
  expect(getComputedStyle(thumb).opacity).toBe('0')
  expect(getComputedStyle(thumb).pointerEvents).toBe('none')
  // Faded, not hidden: focus can land in it mid-flight (a lightbox handing focus back).
  thumb.tabIndex = 0
  thumb.focus()
  expect(document.activeElement).toBe(thumb)
  // It is bigger than the card holding the thumb: nothing clips it.
  expect(copy.getBoundingClientRect().width).toBeGreaterThan(200)
  await wait(700)
  expect(document.querySelector('[popover]')).toBeNull()
  expect(thumb.style.opacity).toBe('')
  expect(thumb.style.pointerEvents).toBe('')
})

test('an entrance that starts mid-flight leaves it showing once both are over', async () => {
  const { big, thumb } = scene('overflow: hidden')
  thumb.style.opacity = '0.8'
  rememberLayout(big, 'entering')
  arriveLayout(thumb, 'entering', { duration: 150 }, () => {})
  await wait(30)
  // A dialog opening around it: it notes the element's own style, and puts it back later.
  const entrance = appear(thumb, { y: 8 }, { duration: 400 })
  await wait(60)
  expect(getComputedStyle(thumb).opacity).toBe('0')
  await expect.poll(() => document.querySelector('[popover]')).toBeNull()
  // At once, as its copy goes: its own transition doesn't fade it in from nothing.
  expect(getComputedStyle(thumb).opacity).toBe('0.8')
  await entrance
  expect(thumb.style.opacity).toBe('0.8')
  expect(thumb.style.pointerEvents).toBe('')
})

test('with nothing to clip it flies in place, with no copy', async () => {
  const { big, thumb } = scene('overflow: visible')
  rememberLayout(big, 'free')
  arriveLayout(thumb, 'free', { duration: 600 }, () => {})
  await wait(120)
  expect(document.querySelector('[popover]')).toBeNull()
  expect(thumb.getAnimations().length).toBeGreaterThan(0)
  thumb.getAnimations().forEach((run) => run.cancel())
})

test('it lands on a target that is still moving', async () => {
  const { big, thumb } = scene('overflow: hidden')
  rememberLayout(big, 'moving')
  arriveLayout(thumb, 'moving', { duration: 400 }, () => {})
  // The holder slides sideways while the copy flies.
  const holder = thumb.parentElement!
  holder.animate([{ translate: '0 0' }, { translate: '300px 0' }], {
    duration: 400,
    fill: 'forwards',
  })
  await wait(120)
  const copy = document.querySelector<HTMLElement>('[popover]')!
  const real = thumb.getBoundingClientRect()
  await wait(500)
  // Where it landed is where the real one ended up, not where it was when the flight began.
  expect(thumb.getBoundingClientRect().left).toBeGreaterThan(real.left + 100)
  expect(document.querySelector('[popover]')).toBeNull()
  expect(copy.isConnected).toBe(false)
})

test('a turned card flies at its own size and turns as it goes', async () => {
  const { big, thumb } = scene('overflow: visible')
  big.style.rotate = '20deg'
  rememberLayout(big, 'turned')
  arriveLayout(thumb, 'turned', { duration: 600, easing: 'linear' }, () => {})
  await wait(60)
  const copy = document.querySelector<HTMLElement>('[popover]')!
  // Not clipped by anything, but turned: a copy flies, so its box isn't the stretched bounds.
  expect(copy).toBeTruthy()
  const angle = Number.parseFloat(copy.style.rotate)
  expect(angle).toBeGreaterThan(10)
  expect(angle).toBeLessThan(20)
  // Its own size (360 by 240) on the way out, not the bounds of the turned box.
  expect(Number.parseFloat(copy.style.width)).toBeLessThan(361)
  await wait(700)
  expect(document.querySelector('[popover]')).toBeNull()
})

test('a target behind a modal (inert page) lands out of sight, with no copy over the modal', async () => {
  const { big, thumb } = scene('overflow: hidden')
  thumb.parentElement!.inert = true
  rememberLayout(big, 'behind')
  arriveLayout(thumb, 'behind', { duration: 600 }, () => {})
  await wait(60)
  expect(document.querySelector('[popover]')).toBeNull()
  thumb.getAnimations().forEach((run) => run.cancel())
})

// A scroller holding both ends: the tile it left from and a panel taller than what it shows.
function scroller() {
  const box = document.createElement('div')
  box.style.cssText =
    'position: absolute; left: 40px; top: 40px; width: 400px; height: 200px; overflow: auto'
  const grid = document.createElement('div')
  grid.style.cssText = 'position: relative; height: 600px'
  const tile = document.createElement('div')
  tile.style.cssText = 'position: absolute; left: 0; top: 150px; width: 200px; height: 80px'
  grid.append(tile)
  box.append(grid)
  document.body.append(box)
  return { box, grid, tile }
}

test('an ancestor holding both ends clips the trip: no copy over the page', async () => {
  const { grid, tile } = scroller()
  rememberLayout(tile, 'news')
  tile.remove()
  const panel = document.createElement('div')
  panel.style.cssText = 'position: absolute; inset: 0'
  grid.append(panel)
  arriveLayout(panel, 'news', { duration: 600 }, () => {})
  await wait(60)
  expect(document.querySelector('[popover]')).toBeNull()
  expect(panel.getAnimations().length).toBeGreaterThan(0)
  panel.getAnimations().forEach((run) => run.cancel())
})

test('a copy that must fly is still clipped to the ancestor holding both ends', async () => {
  const { box, grid, tile } = scroller()
  rememberLayout(tile, 'card')
  tile.remove()
  // The newcomer sits in a clipping card of its own inside the same scroller.
  const card = document.createElement('div')
  card.style.cssText =
    'position: absolute; left: 250px; top: 20px; width: 60px; height: 40px; overflow: hidden'
  const thumb = document.createElement('div')
  thumb.style.cssText = 'width: 40px; height: 30px; background: tomato'
  card.append(thumb)
  grid.append(card)
  arriveLayout(thumb, 'card', { duration: 600, easing: 'linear' }, () => {})
  await wait(60)
  const copy = document.querySelector<HTMLElement>('[popover]')!
  expect(copy).toBeTruthy()
  // Nothing of it shows past the scroller's edges.
  const shown = box.getBoundingClientRect()
  const r = copy.getBoundingClientRect()
  // inset() as CSS shortens it: one to four sides.
  const [top, right = top, bottom = top, left = right] = copy.style.clipPath
    .match(/-?[\d.]+/g)!
    .map(Number)
  expect(r.top + top!).toBeGreaterThanOrEqual(shown.top - 0.5)
  expect(r.bottom - bottom!).toBeLessThanOrEqual(shown.bottom + 0.5)
  expect(r.left + left!).toBeGreaterThanOrEqual(shown.left - 0.5)
  expect(r.right - right!).toBeLessThanOrEqual(shown.right + 0.5)
  await wait(700)
})

test('a second flight before the first lands keeps the copy visible and restores the element once', async () => {
  const { big, thumb } = scene('overflow: hidden')
  thumb.style.opacity = '0.8'
  rememberLayout(big, 'twice')
  arriveLayout(thumb, 'twice', { duration: 300, easing: 'linear' }, () => {})
  await wait(30)
  rememberLayout(big, 'twice')
  arriveLayout(thumb, 'twice', { duration: 600, easing: 'linear' }, () => {})
  await wait(30)
  const copies = [...document.querySelectorAll<HTMLElement>('[popover]')]
  expect(copies.at(-1)!.style.opacity).not.toBe('0')
  // The first landing leaves it to the second.
  await wait(350)
  expect(getComputedStyle(thumb).opacity).toBe('0')
  await wait(400)
  expect(thumb.style.opacity).toBe('0.8')
})

test("the copy grows past the element's own max size, and shows content that renders after mount", async () => {
  const { big, thumb } = scene('overflow: hidden')
  // A card capped in CSS, flying back from a full-screen view.
  const style = document.createElement('style')
  style.textContent = '#thumb { max-height: 50px }'
  document.head.append(style)
  rememberLayout(big, 'capped')
  arriveLayout(thumb, 'capped', { duration: 600, easing: 'linear' }, () => {})
  // Its content arrives a tick later (an async part, its rows).
  thumb.textContent = 'rows'
  await wait(40)
  const copy = document.querySelector<HTMLElement>('[popover]')!
  expect(copy.getBoundingClientRect().height).toBeGreaterThan(150)
  expect(copy.textContent).toBe('rows')
  style.remove()
  await wait(700)
})

test('the copy follows what changes inside the real one on the way (content arriving, a scroll fade)', async () => {
  const { big, thumb } = scene('overflow: hidden')
  const scroller = document.createElement('div')
  thumb.append(scroller)
  rememberLayout(big, 'faded')
  arriveLayout(thumb, 'faded', { duration: 600 }, () => {})
  await wait(60)
  const copy = document.querySelector<HTMLElement>('[popover]')!
  expect(copy.firstElementChild?.classList.contains('scroll-fade')).toBe(false)
  // Its content renders a few frames in, and v-scroll-mask fades it.
  scroller.append(Object.assign(document.createElement('p'), { textContent: 'Loaded' }))
  scroller.classList.add('scroll-fade')
  await Promise.resolve()
  expect(copy.firstElementChild?.classList.contains('scroll-fade')).toBe(true)
  expect(copy.textContent).toBe('Loaded')
  // Only what's inside is copied: the real one's own box changing leaves the copy alone.
  const before = copy.firstElementChild
  thumb.style.outline = '1px solid'
  await Promise.resolve()
  expect(copy.firstElementChild).toBe(before)
})

test('landing partly hidden by a box only that end has, the copy takes on its cut on the way, not after', async () => {
  const { big, thumb } = scene('overflow: hidden')
  // Its bottom 34px sit under the holder's edge, as a card under a chat's composer.
  thumb.style.marginTop = '100px'
  rememberLayout(big, 'under')
  arriveLayout(thumb, 'under', { duration: 600, easing: 'linear' }, () => {})
  const bottomCut = () => {
    const m = /inset\(([\d.]+)px ([\d.]+)px ([\d.]+)px/.exec(
      document.querySelector<HTMLElement>('[popover]')?.style.clipPath ?? '',
    )
    return m ? Number(m[3]) : 0
  }
  await wait(40)
  // Leaving the big view, little of it is hidden yet.
  expect(bottomCut()).toBeLessThan(16)
  await wait(500)
  // Nearly home: cut almost as the real one will be, 34 of its 54px.
  const copy = document.querySelector<HTMLElement>('[popover]')!
  const part = bottomCut() / copy.getBoundingClientRect().height
  expect(part).toBeGreaterThan(0.5)
  expect(part).toBeLessThanOrEqual(34 / 54 + 0.01)
})
