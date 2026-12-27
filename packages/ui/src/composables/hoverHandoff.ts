import { toValue } from 'vue'
import { prefersReducedMotion } from './dom'
import { revealShift } from './listScroll'
import { onFreshFrame } from '../motion/freshFrame'
import type { UseHoverIndicatorOptions } from './useHoverIndicator'
import { onPointerCheck, pointer, watchPointer } from './pointerWatch'

// The hover highlight of lists in a group (MenuList, Tree): loaded only by lists that set `group`.
// The group has one highlight, and one way of moving it between lists. Inside a list it is the
// list's own indicator. On its way to another list it is a copy that chases the row it is going
// to, from wherever it shows, and lands when it reaches that list's indicator at rest: a pointer
// crossing several lists moves one highlight, never cut short. The highlight changes list when the
// pointer enters a row, or passes the middle of the gap towards a neighbour; resting anywhere, it
// is on a row. Leaving any other way, it stays a moment, then fades.
type Provided = { motion?: unknown; indicator?: unknown } | undefined
const HANDOFF_MS = 250
// How long the highlight waits after the pointer leaves every list: a slip out and back keeps it.
const LEAVE_HOLD_MS = 60
// How far past a gap's middle the pointer goes before the highlight changes list: a hand's drift
// at the middle can't flip it back and forth.
const BAND_PX = 4

/** A list in a group, as the handoff sees it. */
export interface HoverList {
  group: () => string | false | undefined
  list: () => HTMLElement | null
  indicator: () => HTMLElement | null
  /** The rows it can highlight; none while it's off or a drag is on. */
  rows: () => HTMLElement[]
  /** Highlights a row. */
  mark: (row: HTMLElement) => void
  /** The row it highlights. */
  marked: () => HTMLElement | null
  /** The pointer is in the list. */
  inside: () => boolean
  /** Its highlight may glide (motion on, indicators not instant). */
  moves: () => boolean
  /** Hides the highlight unless the pointer is in the list. */
  letGo: () => void
}
const hoverLists = new Set<HoverList>()
// Highlights the list's first or last row a scroll area shows (its middle inside `within`), for a
// pointer crossing towards it; false when there's none.
function take(to: HoverList, edge: 'first' | 'last', within: DOMRect) {
  const rows = to.rows().filter((row) => {
    const r = row.getBoundingClientRect()
    const middle = r.top + r.height / 2
    return middle >= within.top && middle <= within.bottom
  })
  const row = edge === 'first' ? rows[0] : rows.at(-1)
  if (row) to.mark(row)
  return !!row
}
// The list holding the group's highlight while the pointer is in none, or a copy is on its way.
let owner: HoverList | null = null
let fading: ReturnType<typeof setTimeout> | undefined
let watching: (() => void) | undefined
interface Flight {
  group: string
  readonly to: HoverList
  /** Sends it to `next`'s row; the list it was going to lets go. */
  aim: (next: HoverList) => void
  /** The highlight goes away: the copy fades where it is. */
  fade: () => void
}
let flight: Flight | null = null

/** Registers a list of a group; returns the unregister. */
export function hoverJoin(entry: HoverList): () => void {
  hoverLists.add(entry)
  return () => {
    hoverLists.delete(entry)
    if (flight?.to === entry) flight.fade()
    if (owner !== entry) return
    watching?.()
    clearTimeout(fading)
    owner = null
    flight?.fade()
  }
}

/** The part of `el` its scrolling or clipping ancestors show. */
export function shownRect(el: HTMLElement): DOMRect {
  const r = el.getBoundingClientRect()
  let { top, bottom, left, right } = r
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const style = getComputedStyle(p)
    if (style.overflowX === 'visible' && style.overflowY === 'visible') continue
    const c = p.getBoundingClientRect()
    top = Math.max(top, c.top)
    bottom = Math.min(bottom, c.bottom)
    left = Math.max(left, c.left)
    right = Math.min(right, c.right)
  }
  return new DOMRect(left, top, Math.max(0, right - left), Math.max(0, bottom - top))
}

/** Whether a highlight with these options glides. */
export const moves = (options: UseHoverIndicatorOptions, provided: Provided) =>
  !prefersReducedMotion() &&
  (toValue(options.motion) ?? provided?.motion) !== false &&
  (toValue(options.indicator) ?? provided?.indicator) !== 'instant'

// The group's lists that show, top to bottom.
function stack(group: string) {
  return [...hoverLists]
    .filter((entry) => entry.group() === group && entry.list()?.isConnected)
    .map((entry) => ({ entry, box: shownRect(entry.list()!) }))
    .filter(({ box }) => box.height > 0)
    .sort((x, y) => x.box.top - y.box.top)
}
const beside = (upper: DOMRect, lower: DOMRect, row: number) =>
  Math.min(upper.right, lower.right) > Math.max(upper.left, lower.left) &&
  lower.top - upper.bottom >= -1 &&
  lower.top - upper.bottom <= row * 3

// The list straight above or below, under 3 rows away.
function neighbour(self: HoverList, down: boolean, row: number) {
  const lists = stack(self.group() as string)
  const i = lists.findIndex(({ entry }) => entry === self)
  const next = lists[down ? i + 1 : i - 1]
  if (i < 0 || !next) return
  const [upper, lower] = down ? [lists[i]!, next] : [next, lists[i]!]
  return beside(upper.box, lower.box, row) ? next.entry : undefined
}

// One run of lists, each under 3 rows from the next: a highlight never glides between two separate
// lists that happen to share a group (two demos on one page).
function joined(a: HoverList, b: HoverList, row: number) {
  const lists = stack(a.group() as string)
  const i = lists.findIndex(({ entry }) => entry === a)
  const j = lists.findIndex(({ entry }) => entry === b)
  if (i < 0 || j < 0) return false
  for (let k = Math.min(i, j); k < Math.max(i, j); k++)
    if (!beside(lists[k]!.box, lists[k + 1]!.box, row)) return false
  return true
}

type Box = { left: number; top: number; width: number; height: number }
const SIDES = ['left', 'top', 'width', 'height'] as const
const boxOf = ({ left, top, width, height }: Box): Box => ({ left, top, width, height })
const mix = (a: Box, b: Box, p: number): Box => ({
  left: a.left + (b.left - a.left) * p,
  top: a.top + (b.top - a.top) * p,
  width: a.width + (b.width - a.width) * p,
  height: a.height + (b.height - a.height) * p,
})
const near = (a: Box, b: Box) => SIDES.every((k) => Math.abs(a[k] - b[k]) < 0.5)

// A list's own indicator out of sight while the copy shows for it; `ms` for one left behind, past
// its own fade. By visibility: its opacity stays its own, to read.
const cover = (el: HTMLElement, ms = 1e9) =>
  el.animate([{ visibility: 'hidden' }, { visibility: 'hidden' }], {
    id: 'ui-indicator-cover',
    duration: ms,
  })
const uncover = (el: HTMLElement) => {
  for (const a of el.getAnimations()) if (a.id === 'ui-indicator-cover') a.cancel()
}

// The copy of the highlight, from `from`'s indicator: it chases the row of the list it is aimed
// at, eased as a row-to-row glide. No faster than one for a slow hand; as fast as a quick hand.
function takeOff(from: HoverList, el: HTMLElement): Flight {
  const group = from.group() as string
  const lists = stack(group).map(({ entry }) => entry.list()!)
  let host = lists[0]!.parentElement!
  while (!lists.every((list) => host.contains(list))) host = host.parentElement!
  const isolated = !held.has(host) && getComputedStyle(host).isolation === 'isolate'
  const drop = isolated ? () => {} : isolation(host, 'isolate')
  const { flight: copy, at } = copyOf(el, host)
  const start = el.getBoundingClientRect()
  let cur = boxOf(start)
  const lag = timing(el, '--ui-duration-indicator').ms / 4
  const step = (start.height * (1 - Math.exp(-16.7 / lag))) / 16.7
  // As it showed, a fade-in under way carried on.
  const opacity = Number(getComputedStyle(el).opacity)
  if (opacity < 1) copy.animate([{ opacity }, { opacity: 1 }], { duration: 120, easing: 'ease' })
  let to = from
  let toEl = el
  let floor = 0
  let frame = 0
  let last: number | undefined
  let was: { box: Box; opacity: string } | undefined
  let done = false
  // The pointer's speed, px per ms, while it moves.
  let seen: { x: number; y: number; t: number } | undefined
  let speed = 0
  const track = (event: PointerEvent) => {
    const now = { x: event.clientX, y: event.clientY, t: event.timeStamp }
    // Smoothed, and over 8 ms at least: two events a hair apart aren't a sprint.
    if (seen && now.t > seen.t)
      speed = (speed + Math.hypot(now.x - seen.x, now.y - seen.y) / Math.max(now.t - seen.t, 8)) / 2
    seen = now
  }
  addEventListener('pointermove', track, { passive: true, capture: true })
  const place = () => Object.assign(copy.style, at(cur))
  const end = () => {
    done = true
    cancelAnimationFrame(frame)
    removeEventListener('pointermove', track, true)
    if (flight === self) flight = null
  }
  const remove = () => {
    copy.remove()
    drop()
  }
  // Reached the list's own indicator, at rest: that one shows, the copy goes.
  const land = (shown: boolean) => {
    end()
    uncover(toEl)
    if (owner === to && to.inside()) owner = null
    if (shown) return remove()
    // Its own is hidden there (the current page's row): the copy fades as it would.
    copy.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, easing: 'ease' }).onfinish =
      remove
  }
  const tick = (now: number) => {
    frame = 0
    const dt = Math.min(last === undefined ? 16.7 : now - last, 50)
    last = now
    const mark = to.marked()
    // Nothing to go to (the list let go, or left the page): it fades where it is.
    if (!mark?.isConnected || !toEl.isConnected) return self.fade()
    const real = boxOf(toEl.getBoundingClientRect())
    const look = getComputedStyle(toEl).opacity
    const rests = !!was && real.width > 0 && near(real, was.box) && look === was.opacity
    was = { box: real, opacity: look }
    // A list's highlight rests on its row, edge to edge: the row is where it is going, whatever
    // the indicator it left was doing as it took off.
    const target = rests ? real : boxOf(mark.getBoundingClientRect())
    const way = Math.hypot(target.left - cur.left, target.top - cur.top)
    const hand = seen && now - seen.t < 60 ? speed : 0
    const most = Math.max(step, floor, hand * 1.5) * dt
    cur = mix(cur, target, way ? Math.min(way * (1 - Math.exp(-dt / lag)), most) / way : 1)
    place()
    if (rests && near(cur, real)) return land(Number(look) >= 0.99)
    frame = requestAnimationFrame(tick)
  }
  const self: Flight = {
    group,
    get to() {
      return to
    },
    aim(next) {
      const nextEl = next.indicator()
      if (!nextEl) return
      if (next !== to || nextEl !== toEl) {
        uncover(toEl)
        cover(toEl, 300)
        to.letGo()
      }
      to = next
      toEl = nextEl
      uncover(toEl)
      cover(toEl)
      was = undefined
      const mark = next.marked()?.getBoundingClientRect()
      // A long way is covered in a glide's time, not at a row's pace.
      floor = mark ? Math.hypot(mark.left - cur.left, mark.top - cur.top) / 160 : 0
      if (!frame && !done) frame = requestAnimationFrame(tick)
    },
    fade() {
      if (done) return
      end()
      uncover(toEl)
      cover(toEl, 300)
      copy.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, easing: 'ease' }).onfinish =
        remove
    },
  }
  place()
  return self
}

// The highlight moves from `from` to `to`, whose row is marked.
function hand(from: HoverList, to: HoverList) {
  if (flight && flight.group !== to.group()) flight.fade()
  if (!flight) {
    const el = from.indicator()
    // Nothing shows to fly from: the next list's own fades in.
    if (!el || !from.marked() || !el.getBoundingClientRect().height) return from.letGo()
    flight = takeOff(from, el)
  } else if (flight.to !== from) from.letGo()
  flight.aim(to)
}

// After a moment outside every list, the highlight fades.
function expire() {
  clearTimeout(fading)
  fading = setTimeout(() => {
    const last = owner
    owner = null
    last?.letGo()
    flight?.fade()
  }, LEAVE_HOLD_MS)
}

/** The pointer is on a row of `self`, which has marked it. */
export function enter(self: HoverList) {
  watching?.()
  clearTimeout(fading)
  const from = owner
  if (from && from !== self) {
    const row = self.marked()?.getBoundingClientRect().height ?? 0
    if (from.group() === self.group() && self.moves() && joined(from, self, row)) hand(from, self)
    else {
      from.letGo()
      flight?.fade()
    }
  }
  // Its own indicator shows it from here, unless the copy is still on its way.
  owner = flight ? self : null
}

/**
 * The pointer left `self`, which shows the highlight. Towards a neighbour, the highlight changes
 * list past the gap's middle; any other way, it stays a moment, then fades.
 */
export function leave(self: HoverList, at: { clientX: number; clientY: number }) {
  watching?.()
  owner = self
  const list = self.list()
  const box = list && shownRect(list)
  const down = !!box && at.clientY >= box.bottom - 1
  const row = self.marked()?.getBoundingClientRect().height ?? 0
  const next =
    box && self.moves() && (down || at.clientY <= box.top + 1)
      ? neighbour(self, down, row)
      : undefined
  if (!next) return expire()
  const move = ({ clientX: x, clientY: y }: { clientX: number; clientY: number }) => {
    const aList = self.list()
    const bList = next.list()
    if (!aList?.isConnected || !bList?.isConnected) return away()
    // Measured as it moves: a scroll under the pointer moves the gap.
    const a = shownRect(aList)
    const b = shownRect(bList)
    // Off to the side, or past either list without entering it: it lets go.
    if (
      x < Math.max(a.left, b.left) ||
      x > Math.min(a.right, b.right) ||
      y < Math.min(a.top, b.top) ||
      y > Math.max(a.bottom, b.bottom)
    )
      return away()
    const middle = down ? (a.bottom + b.top) / 2 : (a.top + b.bottom) / 2
    const past = (y - middle) * (down ? 1 : -1)
    // Past the middle, by the band, towards the list it isn't on: it changes list.
    const want = owner === next ? (past <= -BAND_PX ? self : next) : past >= BAND_PX ? next : self
    if (want === owner || !owner) return
    // Towards `next` it lands on the row facing the gap; back, on the row it left.
    const facing = (want === next) === down ? 'first' : 'last'
    const wantList = want === next ? b : a
    if (!take(want, facing, wantList)) return
    hand(owner, want)
    owner = want
  }
  const away = () => {
    stop()
    expire()
  }
  // Out of the window mid-crossing.
  const out = (event: PointerEvent) => !event.relatedTarget && away()
  const stop = () => {
    removeEventListener('pointermove', move)
    removeEventListener('pointerout', out)
    release()
    forget()
    if (watching === stop) watching = undefined
  }
  // Resting in the gap, lists that move under the pointer are measured again.
  const release = watchPointer(at)
  const forget = onPointerCheck(() => move(pointer))
  addEventListener('pointermove', move, { passive: true })
  addEventListener('pointerout', out, { passive: true })
  watching = stop
  clearTimeout(fading)
  // Where the pointer is already: a quick move can be past the middle by the time it leaves.
  move(at)
}

// An element's isolation set for the length of a flight. Counted, so overlapping flights put it
// back once, as it was.
const held = new Map<HTMLElement, { n: number; inline: string }>()
function isolation(el: HTMLElement, value: 'isolate' | 'auto') {
  const hold = held.get(el) ?? { n: 0, inline: el.style.isolation }
  if (!hold.n) el.style.isolation = value
  hold.n++
  held.set(el, hold)
  return () => {
    if (--hold.n) return
    el.style.isolation = hold.inline
    held.delete(el)
  }
}

// The nearest element holding both lists, isolated while something flies under its content.
function lift(a: HTMLElement, b: HTMLElement) {
  let host = a.parentElement!
  while (!host.contains(b)) host = host.parentElement!
  const isolated = !held.has(host) && getComputedStyle(host).isolation === 'isolate'
  return { host, drop: isolated ? () => {} : isolation(host, 'isolate') }
}

const timing = (el: HTMLElement, name = '--ui-duration-indicator-wide') => {
  const style = getComputedStyle(el)
  const raw = style.getPropertyValue(name).trim()
  const n = Number.parseFloat(raw)
  // `200ms` or `0.2s`; unset, 200 ms.
  const ms = Number.isNaN(n) ? 200 : n * (raw.endsWith('ms') ? 1 : 1000)
  return { ms, easing: style.getPropertyValue('--ui-ease-indicator').trim() || 'ease-out', style }
}

// A copy of the highlight `el` at the bottom of `host`, placed by `at(box)`.
function copyOf(el: HTMLElement, host: HTMLElement) {
  const style = getComputedStyle(el)
  const flight = document.createElement('div')
  flight.className = 'ui-indicator-flight'
  flight.setAttribute('aria-hidden', 'true')
  Object.assign(flight.style, {
    position: 'fixed',
    left: '0',
    top: '0',
    zIndex: '-1',
    margin: '0',
    boxSizing: 'border-box',
    pointerEvents: 'none',
    background: style.background,
    border: style.border,
    borderRadius: style.borderRadius,
    boxShadow: style.boxShadow,
  })
  host.append(flight)
  // Fixed is placed on the viewport unless an ancestor transforms: measured, not assumed.
  const origin = flight.getBoundingClientRect()
  const at = (r: Box) => ({
    transform: `translate(${r.left - origin.left}px, ${r.top - origin.top}px)`,
    width: `${r.width}px`,
    height: `${r.height}px`,
  })
  return { flight, at }
}

/**
 * The current page's highlight: a copy of `el` stands at `from`, then flies to where `el` rests (a
 * page's row doesn't move mid-flight, unlike the pointer); `el` and `old` stay hidden meanwhile. The
 * copy sits in the nearest element holding both lists, under its content: it passes beneath a
 * heading between them, as the highlight passes beneath a row's text. Returns its take-off.
 */
function glide(
  from: DOMRect,
  fromList: HTMLElement,
  list: HTMLElement,
  look: HTMLElement,
  indicatorOf: () => HTMLElement | null,
  old?: HTMLElement | null,
  hold?: Animation,
) {
  // A layer of its own for the flight to sit at the bottom of, only until it lands.
  const { host, drop } = lift(list, fromList)
  const { flight, at } = copyOf(look, host)
  Object.assign(flight.style, at(from))
  const oldHold = old?.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 1000 })
  const land = () => {
    flight.remove()
    drop()
  }
  return () => {
    const el = indicatorOf()
    const now = el?.getBoundingClientRect()
    if (!el || !now?.width || !now.height || !fromList.isConnected) {
      hold?.cancel()
      oldHold?.cancel()
      return land()
    }
    // Its list scrolling the row into view: the copy flies to where the row will rest.
    const to = new DOMRect(now.x, now.y - revealShift(el), now.width, now.height)
    const { ms, easing } = timing(el)
    const flying = flight.animate([at(from), at(to)], {
      id: 'ui-indicator-handoff',
      duration: ms,
      easing,
    })
    // One highlight: the real ones show again as the copy lands.
    el.animate([{ opacity: 0 }, { opacity: 0 }], { duration: ms })
    old?.animate([{ opacity: 0 }, { opacity: 0 }], { duration: ms })
    hold?.cancel()
    oldHold?.cancel()
    flying.onfinish = land
    flying.oncancel = land
  }
}

// The current page's highlight, handed the same way when the page moves to a neighbouring list.
// Either list can hear first: a clicked Tree row selects before the route changes, a route change
// reaches every list in one update. So an arriving highlight takes the one that just left, else
// the one a neighbouring list in its group still shows.
export interface PageList {
  group: () => string | undefined
  list: () => HTMLElement | null | undefined
  highlight: () => HTMLElement | null
}
const pageLists = new Set<PageList>()
let pageLeft: { group: string; list: HTMLElement; rect: DOMRect; at: number } | null = null
// Lists whose highlight was already handed on before they heard of the change.
const handed = new WeakSet<HTMLElement>()

/** Registers a list whose current-page highlight can be handed on; returns the unregister. */
export function pageJoin(entry: PageList): () => void {
  pageLists.add(entry)
  return () => pageLists.delete(entry)
}

const shown = (el: HTMLElement | null | undefined): DOMRect | undefined => {
  const rect = el?.getBoundingClientRect()
  return rect?.width && rect.height && getComputedStyle(el!).opacity !== '0' ? rect : undefined
}

// Neighbours: stacked lists of the group, each less than 3 rows from the next, so a highlight never
// glides between two separate lists that happen to share a group (two demos on one page).
function neighbours(group: string, a: HTMLElement, b: HTMLElement, row: number): boolean {
  const boxes = [...pageLists]
    .filter((other) => other.group() === group)
    .map((other) => other.list())
    .filter((el): el is HTMLElement => !!el?.isConnected)
    .map((el) => ({ el, box: el.getBoundingClientRect() }))
    .filter(({ box }) => box.height > 0)
    .sort((x, y) => x.box.top - y.box.top)
  const i = boxes.findIndex(({ el }) => el === a)
  const j = boxes.findIndex(({ el }) => el === b)
  if (i < 0 || j < 0) return false
  for (let k = Math.min(i, j); k < Math.max(i, j); k++) {
    const upper = boxes[k]!.box
    const lower = boxes[k + 1]!.box
    const overlap = Math.min(upper.right, lower.right) - Math.max(upper.left, lower.left)
    if (overlap <= 0 || lower.top - upper.bottom > row * 3) return false
  }
  return true
}

/** A list's current-page highlight left it; `rect` is where it showed, read before the DOM changed. */
export function pageLeave(group: string, list: HTMLElement, rect: DOMRect) {
  if (handed.delete(list)) return
  // A hidden list (a closed section) has no highlight to glide from.
  if (!rect.width || !rect.height) return
  const mine = (pageLeft = { group, list, rect, at: performance.now() })
  // Let go after two frames: an arrival reads it in the first; a list leaving the page isn't kept.
  requestAnimationFrame(() => requestAnimationFrame(() => pageLeft === mine && (pageLeft = null)))
}

/** A list's current-page highlight just appeared: it flies in from the one that left, if any. */
export function pageArrive(
  group: string,
  list: HTMLElement,
  indicatorOf: () => HTMLElement | null,
) {
  if (prefersReducedMotion()) return
  // Hidden until it's known whether it flies in, so it never shows in place first. Only when another
  // list could hand it over.
  const others = pageLeft || [...pageLists].some((o) => o.group() === group && o.list() !== list)
  const hold = others
    ? indicatorOf()?.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 1000 })
    : undefined
  // A frame later: the list that lost the page may only hear of it in the same update.
  requestAnimationFrame(() => {
    const left = pageLeft
    pageLeft = null
    const el = indicatorOf()
    const to = el?.getBoundingClientRect()
    if (!list.isConnected || !to?.width || !to.height) return hold?.cancel()
    const near = (other: HTMLElement) => neighbours(group, list, other, to.height)
    let from: { rect: DOMRect; list: HTMLElement; old?: HTMLElement } | undefined
    if (left && left.group === group && left.list !== list && left.list.isConnected)
      if (performance.now() - left.at < HANDOFF_MS * 2 && near(left.list))
        from = { rect: left.rect, list: left.list }
    if (!from)
      for (const other of pageLists) {
        const otherList = other.list()
        const old = other.highlight()
        const rect =
          otherList !== list && otherList?.isConnected && other.group() === group && shown(old)
        if (!rect || !otherList || !old || !near(otherList)) continue
        handed.add(otherList)
        from = { rect, list: otherList, old }
        break
      }
    if (!el || !from) return hold?.cancel()
    const { rect, list: fromList, old } = from
    // It stands where it was until a frame stamped now: a page mounting can't use up its time.
    onFreshFrame(glide(rect, fromList, list, el, indicatorOf, old, hold))
  })
}
