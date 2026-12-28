// Scrolling a list to a row. Apart from dom.ts: it loads with the lists that use it.
import { easingFn, prefersReducedMotion, scrollMasked, WEBKIT } from './dom'

/** @internal Virtual lists swap this many rows at a time. Safari's scroll misses a refresh whenever
 * rows change, so one row at a time drops it to about 60 a second. */
export const ROW_BATCH = WEBKIT ? 4 : 1
/** @internal A window of rows, from `start` up to but not including `end`, widened to whole batches. */
export const inBatches = (start: number, end: number, total: number) => ({
  start: Math.floor(start / ROW_BATCH) * ROW_BATCH,
  end: Math.min(total, Math.ceil(end / ROW_BATCH) * ROW_BATCH),
})

/**
 * Scrolls `container` so `el` is in view, honouring its `scroll-padding`. Unlike
 * `el.scrollIntoView()`, nothing outside `container` moves, so opening or arrowing through a
 * list never scrolls the page under it.
 */
export function scrollIntoContainer(
  container: HTMLElement,
  el: HTMLElement,
  align: 'nearest' | 'start' | 'end' | 'center' = 'nearest',
): void {
  container.scrollTop = scrollTopFor(container, el, align)
}
function fadeSize(el: HTMLElement): number {
  // Before its first check adds the class too: a list revealing its row on mount.
  if (!scrollMasked.has(el) && !el.classList.contains('scroll-fade')) return 0
  const h = el.clientHeight
  const rem = parseFloat(getComputedStyle(el.ownerDocument.documentElement).fontSize) || 16
  return Math.max(0.09 * h, Math.min(2 * rem, 0.25 * h))
}

// Where `container` scrolls to so `el` is in view, clear of its edge fades.
function scrollTopFor(
  container: HTMLElement,
  el: HTMLElement,
  align: 'nearest' | 'start' | 'end' | 'center',
): number {
  const style = getComputedStyle(container)
  const fade = fadeSize(container)
  const padStart = (parseFloat(style.scrollPaddingTop) || 0) + fade
  const padEnd = (parseFloat(style.scrollPaddingBottom) || 0) + fade
  const box = container.getBoundingClientRect()
  const rect = el.getBoundingClientRect()
  const top = rect.top - box.top - container.clientTop + container.scrollTop
  const bottom = top + rect.height
  const view = container.clientHeight
  let next = container.scrollTop
  if (align === 'start') next = top - padStart
  else if (align === 'end') next = bottom + padEnd - view
  else if (align === 'center') next = top - (view - rect.height) / 2
  else if (top - padStart < next) next = top - padStart
  else if (bottom + padEnd > next + view) next = bottom + padEnd - view
  return Math.max(0, Math.min(next, container.scrollHeight - container.clientHeight))
}

// When each list was last scrolled by someone, so a reveal never pulls it from under them.
const scrolledAt = new WeakMap<EventTarget, number>()
// Lists a reveal is scrolling, and where to.
const revealing = new WeakMap<EventTarget, number>()
let watchingScrolls = false
function noteScroll(event: Event) {
  if (event.target && !revealing.has(event.target)) scrolledAt.set(event.target, performance.now())
}

// The list scrolling `el`: its nearest scrolling ancestor below the page.
function listScroller(el: HTMLElement): HTMLElement | null {
  for (let node = el.parentElement; node && node !== document.body; node = node.parentElement) {
    if (node.scrollHeight <= node.clientHeight) continue
    const overflow = getComputedStyle(node).overflowY
    if (overflow === 'auto' || overflow === 'scroll') return node
  }
  return null
}

/** @internal How far a reveal has yet to scroll `el`'s list: where `el` will rest is that much higher. */
export function revealShift(el: HTMLElement): number {
  const list = listScroller(el)
  const to = list ? revealing.get(list) : undefined
  return list && to !== undefined ? to - list.scrollTop : 0
}

/**
 * @internal Brings a list's current row into view when the current page changes, as its highlight
 * glides there: only as far as needed, and only the list, never the page. Nothing moves while the
 * pointer is over the list or it was scrolled in the last second, or for a row that isn't shown.
 * `'mount'` jumps there whatever the pointer does: nobody is using the list yet.
 */
export function revealRow(
  row: HTMLElement | null | undefined,
  how: 'mount' | 'glide' | 'jump',
  highlight?: { el: HTMLElement | null | undefined; from: DOMRect | null | undefined },
): void {
  if (typeof window === 'undefined') return
  if (!watchingScrolls) {
    watchingScrolls = true
    addEventListener('scroll', noteScroll, { capture: true, passive: true })
  }
  if (!row?.isConnected || !row.getClientRects().length) return
  const list = listScroller(row)
  if (!list || revealing.has(list)) return
  const busy =
    list.matches(':hover') || performance.now() - (scrolledAt.get(list) ?? -Infinity) < 1000
  if (how !== 'mount' && busy) return
  const from = list.scrollTop
  const to = scrollTopFor(list, row, 'nearest')
  if (Math.abs(to - from) < 1) return
  revealing.set(list, to)
  // Its last scroll event comes with the next frame: not one of yours.
  const done = () =>
    requestAnimationFrame(() => requestAnimationFrame(() => revealing.delete(list)))
  if (how !== 'glide' || prefersReducedMotion() || document.hidden) {
    list.scrollTop = to
    done()
    return
  }
  // Where a box sits in the list's content, whatever the scroll.
  const top = list.getBoundingClientRect().top
  const inList = (box: DOMRect) => box.top - top + list.scrollTop
  const el = highlight?.el
  const start = highlight?.from ? inList(highlight.from) : undefined
  const end = inList(row.getBoundingClientRect())
  // Without a glide to follow (a highlight flying in from another list): the glide's length and
  // curve, so the two land together.
  const style = getComputedStyle(row)
  const raw = style.getPropertyValue('--ui-duration-indicator-wide').trim()
  const ms = (Number.parseFloat(raw) || 200) * (raw.endsWith('s') && !raw.endsWith('ms') ? 1000 : 1)
  const ease = easingFn(style.getPropertyValue('--ui-ease-indicator').trim() || 'ease-out')
  const began = performance.now()
  let wrote = from
  // The glide can start a frame or two late (held until a fresh frame).
  let frames = 0
  let glideStart: number | undefined
  let driven: Animation[] = []
  // Hands the glide back to the browser, at its end or at once.
  const release = () => {
    for (const anim of driven) anim.finish()
    driven = []
  }
  const step = (now: number) => {
    frames++
    // Scrolled by someone mid-way: theirs wins.
    if (Math.abs(list.scrollTop - wrote) > 1) {
      release()
      return void revealing.delete(list)
    }
    let p: number
    let moving: boolean
    if (el?.isConnected && start !== undefined && Math.abs(end - start) > 1) {
      // The glide is played from here, frame by frame, with the scroll: on the compositor it runs
      // a frame ahead of what the page reads, and the highlight would slip past the list's edge.
      const anims = el.getAnimations().filter((anim) => {
        const timing = anim.effect?.getComputedTiming()
        return timing && Number(timing.endTime) <= 1000
      })
      if (anims.length) {
        glideStart ??= now
        driven = anims
      }
      const elapsed = glideStart === undefined ? 0 : now - glideStart
      let ends = 0
      for (const anim of driven) {
        anim.pause()
        anim.currentTime = elapsed
        ends = Math.max(ends, Number(anim.effect?.getComputedTiming().endTime))
      }
      // As far through the scroll as the highlight is through its glide: on screen it moves straight
      // to its row, whatever its curve.
      p = (inList(el.getBoundingClientRect()) - start) / (end - start)
      moving = driven.length ? elapsed < ends : glideStart === undefined && frames < 3
    } else {
      p = ease(Math.min(1, (now - began) / ms))
      moving = now - began < ms
    }
    list.scrollTop = from + (to - from) * (moving ? p : 1)
    wrote = list.scrollTop
    if (moving) return void requestAnimationFrame(step)
    release()
    done()
  }
  // The first frame now: a glide just started would otherwise show a frame on its own.
  step(performance.now())
}
