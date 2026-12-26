// Layout motion, a transform from where an element was to where it is now (FLIP: the compositor's).
// `layoutId`: elements sharing one are one element moving between places; the newcomer starts at
// the box of the one that just left. `layout`: the element slides to wherever layout puts it.
import { easedProgress, smooth } from './smooth'
import { onBeforeUpdate } from 'vue'
import type { ComponentInternalInstance } from 'vue'
import { pageHidden, prefersReducedMotion } from '../composables/dom'
import { cssSize, isEasingSize, quietAttribute, sizeTimingOf } from './size'
import { springEasing } from './springEasing'
import { resolveTiming, track } from './timing'
import { speedOf } from './velocity'
import type { ElementHookContext, MotionResult, MotionTiming, MotionValues } from './types'
import { LAYOUT_ID } from './ids'
import { layoutMoved } from './layoutMoved'
import { runHook } from './hook'
import { motionOffAt } from './styleHolder'
import { cssName, groupValues, plain, reducePresence, toKeyframe } from './values'
import { additive, splitAxis, translateOf } from './translate'
import { markNamed, markSliding } from './presence'
import { fly, flightBox, needsFlight, turnOf } from './flight'
import type { Turn } from './flight'

// Just now: the same flush, however long that render takes, or soon after it (a late tick, an
// async part). Timed from the flush's end: a slow render used to run the clock out mid-swap.
const FRESH = 34
// Every box that just left under an id, with where it sat (its parent), so each newcomer can take
// the one nearest it: two copies of a tab row on a page each keep their own underline.
type Left = {
  box: DOMRect
  at: number
  near: Element | null
  el: Element
  turn?: Turn
  /** It gave the id up and is still in the page. */
  stays: boolean
}
const boxes = new Map<string, Left[]>()
const fresh = (left: { at: number }) => performance.now() - left.at <= FRESH
// How deep the nearest element holding both sits: deeper is closer.
function closeness(near: Element | null, el: Element): number {
  for (let at = near; at; at = at.parentElement)
    if (at.contains(el)) {
      let depth = 0
      for (let up: Element | null = at; up; up = up.parentElement) depth++
      return depth
    }
  return 0
}

// Where it shows: a row being dragged waits hidden in its place while a copy floats under the
// pointer, so a trip starting from it starts from the copy (Sortable and v-draggable mark both).
function shownBox(el: Element): DOMRect {
  // On a flight, where its copy is: a trip back starts from there.
  const flying = flightBox(el)
  if (flying) return flying
  const copy = el.hasAttribute('data-sortable-source')
    ? document.querySelector('[data-sortable-preview]')
    : null
  return (copy ?? el).getBoundingClientRect()
}

// Boxes read as the owner starts to re-render: by the time one leaves, the same flush may have
// moved it (a row inserted above). Dropped once the flush is over.
const painted = new WeakMap<Element, DOMRect>()
const watched = new WeakMap<ComponentInternalInstance, Set<Element>>()
// The sets each element is in, so it leaves them as it unmounts: in a slot its owner may never
// re-render to drop it.
const heldIn = new WeakMap<Element, Set<Set<Element>>>()
function hold(set: Set<Element>, el: Element): void {
  set.add(el)
  const held = heldIn.get(el)
  if (held) held.add(set)
  else heldIn.set(el, new Set([set]))
}
/** `el` is unmounted: nothing here keeps it. */
export function unwatchPaintedBox(el: Element): void {
  heldIn.get(el)?.forEach((set) => set.delete(el))
  heldIn.delete(el)
}
/** Notes `el`'s box each time `owner` is about to re-render, for `rememberLayout` and leaving. */
export function watchPaintedBox(el: Element, owner: ComponentInternalInstance | null): void {
  noticeScrolls()
  // A component's root is removed by the parent rendering it: noted as that one updates too.
  for (let at = owner; at; at = at.parent as ComponentInternalInstance | null) {
    watchOwner(el, at)
    if (at.subTree?.el !== el) break
  }
}
function watchOwner(el: Element, owner: ComponentInternalInstance) {
  let els = watched.get(owner)
  if (!els) {
    const set = (els = new Set<Element>())
    watched.set(owner, set)
    onBeforeUpdate(() => {
      for (const each of set)
        if (each.isConnected) painted.set(each, shownBox(each))
        else set.delete(each)
      queueMicrotask(() => set.forEach((each) => painted.delete(each)))
    }, owner)
  }
  hold(els, el)
}

// Elements that can leave, by parent: a sibling patched first in the same render may move them
// before they're removed, and inside a slot their owner doesn't re-render to note them.
const leavers = new WeakMap<Element, Set<Element>>()
const noted = new Set<Element>()
// Parents looked through in this flush: once for all of a list's rows, not once per row.
const notedIn = new Set<Element>()
/** Notes `el`'s box whenever a `v-animate` sibling is about to be patched. */
export function watchLeaving(el: Element): void {
  const parent = el.parentElement
  if (!parent) return
  let set = leavers.get(parent)
  if (!set) leavers.set(parent, (set = new Set()))
  hold(set, el)
}
/** `el` is about to be patched: its siblings that can leave note where they're painted. */
export function notePaintedSiblings(el: Element): void {
  const parent = el.parentElement
  if (!parent || notedIn.has(parent)) return
  const set = leavers.get(parent)
  if (!set) return
  if (!notedIn.size)
    queueMicrotask(() => {
      for (const each of noted) painted.delete(each)
      noted.clear()
      notedIn.clear()
    })
  notedIn.add(parent)
  for (const each of set) {
    if (!each.isConnected) set.delete(each)
    else if (!painted.has(each)) {
      painted.set(each, shownBox(each))
      noted.add(each)
    }
  }
}

interface Read {
  box: DOMRect
  turn?: ReturnType<typeof turnOf>
  place?: LeavingRead
}
// What rows still to go looked like, for this flush, and how often each parent's were read.
const ahead = new Map<Element, Read>()
const reads = new Map<Element, number>()
/**
 * `el` is about to be removed. When others went before it in this flush, the next ones are read
 * with it, twice as many each time: read one by one between removals, each is a layout of its own.
 */
export function readLeaving(el: Element): void {
  const parent = el.parentElement
  if (!parent || ahead.has(el)) return
  if (!reads.size)
    queueMicrotask(() => {
      ahead.clear()
      reads.clear()
    })
  const before = reads.get(parent) ?? 0
  reads.set(parent, before + 1)
  // The first is read as it goes, alone.
  if (!before) return
  const set = leavers.get(parent)
  let at: Element | null = el
  for (let left = 2 ** before; at && left > 0; at = at.nextElementSibling, left--) {
    const id = (at as HTMLElement).dataset?.layoutId
    if (!ahead.has(at) && (id || set?.has(at)))
      ahead.set(at, {
        box: painted.get(at) ?? shownBox(at),
        turn: id ? turnOf(at) : undefined,
        place: set?.has(at) && placeable(at) ? leavingRead(at) : undefined,
      })
  }
}

/** Leaving, or `stays` and only gave the id up: where it was, for whoever arrives next under it. */
export function rememberLayout(el: Element, id: string, stays = false): void {
  const read = ahead.get(el)
  const box = painted.get(el) ?? read?.box ?? shownBox(el)
  if (!box.width && !box.height) return
  // Still in its flush until the microtasks after it.
  const left: Left = {
    box,
    at: Infinity,
    near: el.parentElement,
    el,
    turn: read ? read.turn : turnOf(el),
    stays,
  }
  boxes.set(id, [...(boxes.get(id) ?? []), left])
  queueMicrotask(() => (left.at = performance.now()))
  // Not taken by then, it's let go, with the parent it left from: one id per item can't grow this.
  setTimeout(() => {
    const list = boxes.get(id)?.filter((each) => each !== left)
    if (list?.length) boxes.set(id, list)
    else if (list) boxes.delete(id)
  }, FRESH * 4)
}

/**
 * Arriving: slides from where the last one under `id` was, if it left just now. Read after the
 * flush, so it works whichever of the two comes first in the page. Calls `otherwise` if nothing
 * left (a first arrival appears as usual).
 */
export function arriveLayout(
  el: Element,
  id: string,
  timing: MotionTiming,
  otherwise: () => void,
  /** It has slid into place (or would have, with motion off). */
  moved?: () => void,
  /** Its `v-animate` name: `after` can wait on the slide, as on an entrance. */
  name?: string,
): void {
  queueMicrotask(() => {
    // The nearest of those that just left; the latest of equally near ones.
    const list = (boxes.get(id) ?? []).filter(fresh)
    let before: Left | undefined
    for (const left of list)
      if (!before || closeness(left.near, el) >= closeness(before.near, el)) before = left
    const rest = list.filter((left) => left !== before)
    if (rest.length) boxes.set(id, rest)
    else boxes.delete(id)
    if (!before) return otherwise()
    // Its twin is flying in from where it was: a node a Transition still holds (a closing dialog's
    // panel) would show a second copy under it, so it goes at once.
    if (!before.stays && before.el.isConnected && before.el instanceof HTMLElement)
      before.el.style.visibility = 'hidden'
    if (prefersReducedMotion() || pageHidden() || motionOffAt(el)) return moved?.()
    const now = el.getBoundingClientRect()
    // Clipped on its way by an ancestor: a copy flies in the top layer, to wherever it ends up.
    const turned = !!before.turn || !!turnOf(el)
    const run = needsFlight(el, before.box, now, turned, before.near)
      ? flyOf(el, before.box, now, timing, before.turn, before.near)
      : slide(el, before.box, now, timing)
    if (!run) return moved?.()
    if (!flightBox(el)) raiseWhile(el, run)
    const done = run.finished.then(moved, () => {})
    if (name) {
      markNamed(el, name)
      markSliding(name, Number(run.effect?.getComputedTiming().endTime ?? 0), done)
    }
  })
}

function flyOf(
  el: HTMLElement,
  from: DOMRect,
  to: DOMRect,
  timing: MotionTiming,
  turn?: Turn,
  near?: Element | null,
) {
  const far = Math.max(
    Math.abs(from.left - to.left),
    Math.abs(from.top - to.top),
    Math.abs(from.width - to.width),
  )
  const { duration, easing } = resolveTiming(el, timing, undefined, far)
  const run = fly(
    el,
    from,
    {
      duration,
      easing,
      delay: ((timing as { delay?: number }).delay ?? 0) * 1000,
      resize: (timing as { layout?: unknown }).layout !== 'position',
    },
    turn,
    near,
  )
  if (run) void track(run.finished.catch(() => {}))
  return run
}

// On its way it passes over what's around it (cards with their own stacking, later in the page),
// not behind; landed, it's back in its own stacking.
function raiseWhile(el: Element, run: Animation) {
  if (!(el instanceof HTMLElement) || el.style.zIndex) return
  const position = el.style.position
  if (getComputedStyle(el).position === 'static') el.style.position = 'relative'
  el.style.zIndex = '1'
  const lower = () => {
    el.style.zIndex = ''
    el.style.position = position
  }
  run.finished.then(lower, lower)
}

/** From `from` to where it is (`to`), as a transform that ends at none. */
// Its `delay` (seconds), held where it was until then.
const delayOf = (timing: MotionTiming) => {
  const delay = (timing as { delay?: number }).delay
  return delay ? { delay: delay * 1000, fill: 'backwards' as const } : {}
}

function slide(
  el: Element,
  from: DOMRect,
  to: DOMRect,
  timing: MotionTiming,
): Animation | undefined {
  // A scaled ancestor scales the translate too: the gap on screen, in its own pixels.
  // offsetWidth rounds, so only a real scale (over 2%) counts.
  const scaleOf = (shown: number, own: number) =>
    own && shown && Math.abs(shown / own - 1) > 0.02 ? shown / own : 1
  const html = el instanceof HTMLElement
  const kx = html ? scaleOf(to.width, el.offsetWidth) : 1
  const ky = html ? scaleOf(to.height, el.offsetHeight) : 1
  const dx = (from.left - to.left) / kx
  const dy = (from.top - to.top) / ky
  // `layout: 'position'`: it travels at its own size, so text in it never stretches.
  const resize = (timing as { layout?: unknown }).layout !== 'position'
  const sx = resize && to.width ? from.width / to.width : 1
  const sy = resize && to.height ? from.height / to.height : 1
  if (
    Math.abs(dx) < 0.5 &&
    Math.abs(dy) < 0.5 &&
    Math.abs(sx - 1) < 0.01 &&
    Math.abs(sy - 1) < 0.01
  )
    return undefined
  const far = Math.max(Math.abs(dx), Math.abs(dy), Math.abs(from.width - to.width))
  const { duration, easing } = resolveTiming(el, timing, undefined, far)
  const sized = html && (Math.abs(sx - 1) >= 0.01 || Math.abs(sy - 1) >= 0.01)
  // Its real size, as Vue Starport moves a component: what's in it reflows on the way instead of
  // being stretched. Clipped to it meanwhile. An SVG has no size to set: it scales.
  // Its slot keeps its final size meanwhile: the size it travels at is taken back off its end
  // margins, so a grid column or a flex row sized by its content doesn't grow and shift.
  const own = sized ? getComputedStyle(el) : undefined
  const slot = (edge: 'marginRight' | 'marginLeft' | 'marginBottom', size: number, final: number) =>
    `${(Number.parseFloat(own![edge]) || 0) + final - size}px`
  // The inline end: right, or left right to left.
  const end = own?.direction === 'rtl' ? 'marginLeft' : 'marginRight'
  const frames: Keyframe[] = sized
    ? [
        {
          translate: `${dx}px ${dy}px`,
          // In its own pixels: a scaled container scales what it's given.
          width: cssSize(el, from.width / kx, 'width'),
          height: cssSize(el, from.height / ky, 'height'),
          [end]: slot(end, from.width / kx, to.width / kx),
          marginBottom: slot('marginBottom', from.height / ky, to.height / ky),
          overflow: 'clip',
        },
        {
          translate: '0px 0px',
          width: cssSize(el, to.width / kx, 'width'),
          height: cssSize(el, to.height / ky, 'height'),
          [end]: slot(end, 0, 0),
          marginBottom: slot('marginBottom', 0, 0),
          overflow: 'clip',
        },
      ]
    : [
        { transformOrigin: '0 0', transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})` },
        { transformOrigin: '0 0', transform: 'none' },
      ]
  const run = smooth(el.animate(frames, { id: LAYOUT_ID, duration, easing, ...delayOf(timing) }))
  void track(run.finished.catch(() => {}))
  return run
}

// `layout`: each element's last place in its parent, and per parent, the elements watched under it.
type Point = { x: number; y: number }
// With what it was measured against: an ancestor is the offsetParent only while it's transformed
// (an entrance under way), so a reading from another box isn't a move.
// And the boxes its offsets were read through: each offset rounds, so a reading through others
// (an entrance's transform made a row one of them) differs by a pixel or so without a move.
type Place = Point & { via?: Element | null; through?: readonly Element[] }
const placeOf = new WeakMap<Element, Place | undefined>()
const timingOf = new WeakMap<Element, () => MotionTiming>()
// `onAfterMove`: run once its slide has played, or at once when it moves without one.
const movedOf = new WeakMap<Element, () => void>()
const groups = new WeakMap<
  Element,
  { observer: MutationObserver; resize: ResizeObserver; members: Set<Element> }
>()
// A running slide's starting offset, so an interruption carries on from where it shows.
const offsets = new WeakMap<Animation, Point>()
// Each one's resting offset of its own (a stacked card's `translate: 0 10px`), at its last place.
const ownOf = new WeakMap<Element, Point | undefined>()

/**
 * Its own resting offset, from its style: what our glides add left out. A transition on it still
 * reads its old value as the change lands, so a transitioned offset isn't counted twice. Unknown
 * (anything else animating its translate, a percentage) is undefined.
 */
function ownShift(el: Element, shown: Point = shownBy(glides(el))): Point | undefined {
  const others = el
    .getAnimations()
    .some((run) => run.id !== LAYOUT_ID && !(run as CSSTransition).transitionProperty)
  if (others) return undefined
  const style = getComputedStyle(el)
  if (style.translate.includes('%')) return undefined
  const [tx, ty, matrix] = shiftOf(style)
  return { x: tx + (matrix?.m41 ?? 0) - shown.x, y: ty + (matrix?.m42 ?? 0) - shown.y }
}

/** Its own translate, in px, and its transform as a matrix. */
function shiftOf(style: CSSStyleDeclaration) {
  const [tx = '0', ty = '0'] = style.translate === 'none' ? [] : style.translate.split(' ')
  const matrix = style.transform === 'none' ? undefined : new DOMMatrix(style.transform)
  return [Number.parseFloat(tx) || 0, Number.parseFloat(ty) || 0, matrix] as const
}

const sameBoxes = (a?: readonly Element[], b?: readonly Element[]) =>
  a?.length === b?.length && !!a?.every((box, i) => box === b![i])

/** Its place from the offsets up to the box that holds it all: no transform, scale or scroll counts. */
function laidOut(el: HTMLElement): Place {
  let x = 0
  let y = 0
  let at = el
  const through: HTMLElement[] = []
  for (
    let up = el.offsetParent as HTMLElement | null;
    up;
    up = up.offsetParent as HTMLElement | null
  ) {
    x += at.offsetLeft + up.clientLeft
    y += at.offsetTop + up.clientTop
    through.push(up)
    at = up
  }
  return { x: x + at.offsetLeft, y: y + at.offsetTop, via: at, through }
}

/**
 * Where layout puts it in its parent: transforms anywhere between (its own entrance, a row's
 * entrance around it, a panel scaling open) and scrolling aren't moves.
 */
function placeIn(
  el: Element,
  parent: Element,
  /** The parent's own place, read once for all its members. */
  around = parent instanceof HTMLElement ? laidOut(parent) : undefined,
): Place | undefined {
  // Not rendered (display: none around it): no place, so showing it isn't a move.
  if (el instanceof HTMLElement && !el.offsetParent && !el.getClientRects().length) return undefined
  if (el instanceof HTMLElement && around) {
    const own = laidOut(el)
    if (own.via === around.via)
      return { x: own.x - around.x, y: own.y - around.y, via: own.via, through: own.through }
  }
  const box = el.getBoundingClientRect()
  const at = parent.getBoundingClientRect()
  const [tx, ty, matrix] = shiftOf(getComputedStyle(el))
  // The parent scaled evenly (a panel opening from 0.97): so is the gap to its edge. A box resizing
  // on one axis (a panel easing to new content) isn't scaling what's in it.
  const sx = parent instanceof HTMLElement && parent.offsetWidth ? at.width / parent.offsetWidth : 1
  const sy =
    parent instanceof HTMLElement && parent.offsetHeight ? at.height / parent.offsetHeight : 1
  const scale = sx > 0 && Math.abs(sx - sy) < 0.005 ? sx : 1
  let x = (box.left - at.left) / scale - tx - (matrix?.m41 ?? 0)
  let y = (box.top - at.top) / scale - ty - (matrix?.m42 ?? 0)
  // Scrolled containers in between add back: scrolling isn't a move.
  for (let up = el.parentElement; up; up = up.parentElement) {
    x += up.scrollLeft
    y += up.scrollTop
    if (up === parent) break
  }
  return { x, y }
}

/** Its own glides (a `layoutId` travel is left alone). */
const glides = (el: Element) =>
  el.getAnimations().filter((run) => run.id === LAYOUT_ID && offsets.has(run))

/** What glides add to where it shows now: each one's start offset, eased away. */
function shownBy(runs: Animation[]): Point {
  return runs.reduce(
    (sum, run) => {
      const start = offsets.get(run)
      const progress = easedProgress(run)
      const o = start
        ? { x: start.x * (1 - progress), y: start.y * (1 - progress) }
        : { x: 0, y: 0 }
      return { x: sum.x + o.x, y: sum.y + o.y }
    },
    { x: 0, y: 0 },
  )
}

/** By `offset`, back to its place: added onto its own translate, so its own styles still apply. */
function slideBy(el: Element, offset: Point, timing: MotionTiming) {
  if (pageHidden()) return movedOf.get(el)?.()
  if (Math.abs(offset.x) < 0.5 && Math.abs(offset.y) < 0.5) return
  const { duration, easing } = resolveTiming(el, timing, undefined, Math.hypot(offset.x, offset.y))
  const run = smooth(
    el.animate([{ translate: `${offset.x}px ${offset.y}px` }, { translate: '0px 0px' }], {
      id: LAYOUT_ID,
      duration,
      easing,
      composite: 'add',
      ...delayOf(timing),
    }),
  )
  offsets.set(run, offset)
  void track(run.finished.catch(() => {}))
  // Interrupted by the next move: only the last one counts.
  run.finished.then(
    () => movedOf.get(el)?.(),
    () => {},
  )
}

/** Something under the parent changed: each element that moved slides from where it showed. */
function relayout(parent: Element, members: Set<Element>) {
  for (const el of members) if (!el.isConnected) members.delete(el)
  const list = [...members]
  const reduced = prefersReducedMotion()
  // Its own glides, and where they show it now.
  const runs = list.map(glides)
  const shown = runs.map(shownBy)
  // One layout read for all.
  const around = parent instanceof HTMLElement ? laidOut(parent) : undefined
  const now = list.map((el) => placeIn(el, parent, around))
  const ownNow = list.map((el, i) => ownShift(el, shown[i]))
  let moved = false
  list.forEach((el, i) => {
    const last = placeOf.get(el)
    const place = now[i]
    const ownLast = ownOf.get(el)
    const own = ownNow[i]
    placeOf.set(el, place)
    ownOf.set(el, own)
    // Read through other boxes, each offset rounding its half pixel: closer than that isn't a move.
    const noise =
      !last || sameBoxes(last.through, place?.through)
        ? 0.5
        : ((last.through?.length ?? 0) + (place?.through?.length ?? 0) + 2) / 2
    // Unmoved, measured against another box, or never painted: a glide on its way carries on.
    if (
      !last ||
      !place ||
      last.via !== place.via ||
      (Math.abs(last.x - place.x) < noise && Math.abs(last.y - place.y) < noise)
    )
      return
    moved = true
    for (const run of runs[i]!) run.cancel()
    // A drag list placing its own rows glides them itself: a slide here would move them twice.
    if (
      reduced ||
      motionOffAt(el) ||
      el.closest('[data-sortable-placing], [data-sortable-settling]')
    )
      return movedOf.get(el)?.()
    // From where it showed: its resting offset of its own that went with the move included.
    const jumped = ownLast && own ? { x: ownLast.x - own.x, y: ownLast.y - own.y } : { x: 0, y: 0 }
    const offset = {
      x: last.x + shown[i]!.x - place.x + jumped.x,
      y: last.y + shown[i]!.y - place.y + jumped.y,
    }
    slideBy(el, offset, timingOf.get(el)?.() ?? {})
  })
  if (moved) layoutMoved(parent)
}

/**
 * `layout: true`: the element slides to wherever layout puts it (a sibling growing, a list
 * reordering), watched through its parent's changes (inside a component, its panel's), the way
 * auto-animate does. Position only. Returns the stop.
 */
export function followLayout(
  el: Element,
  timing: () => MotionTiming,
  moved?: () => void,
): () => void {
  // Inside a component's panel, measured against the panel: content in a slot moves with the row
  // around it (a filtered option), not within its own parent.
  let parent = el.parentElement?.closest('[data-ui-presence]') ?? el.parentElement
  // A wrapper with no box (`display: contents`, a ContextMenu trigger) doesn't place it: what
  // holds the wrapper does, and that's where its siblings come and go.
  while (parent?.parentElement && getComputedStyle(parent).display === 'contents')
    parent = parent.parentElement
  if (!parent) return () => {}
  placeOf.set(el, placeIn(el, parent))
  ownOf.set(el, ownShift(el))
  timingOf.set(el, timing)
  if (moved) movedOf.set(el, moved)
  let group = groups.get(parent)
  if (!group) {
    const members = new Set<Element>()
    // A style changing inside a member (something in a row animating) is left to the resize
    // observer below: reading every place on each of its frames was a layout per frame.
    const within = (node: Node) => {
      for (let at = node.parentElement; at && at !== parent; at = at.parentElement)
        if (members.has(at)) return true
      return false
    }
    const isSized = (node: Node) => {
      const box = (node instanceof Element ? node : node.parentElement)?.closest('[data-ui-size]')
      return !!box && box !== parent && parent.contains(box)
    }
    const observer = new MutationObserver((records) => {
      // Assistive-tech state and the motion system's own marks don't move anything.
      if (
        records.every(
          (r) =>
            r.type === 'attributes' &&
            (quietAttribute(r.attributeName) || (r.attributeName === 'style' && within(r.target))),
        )
      )
        return
      // Inside something that eases to its size: that holds its size first, and places are read then.
      if (records.some((r) => isSized(r.target))) queueMicrotask(() => relayout(parent, members))
      else relayout(parent, members)
    })
    observer.observe(parent, {
      childList: true,
      subtree: true,
      attributes: true,
      characterData: true,
    })
    // Resized from outside (the window, a pane: its width changed): places noted again, nothing
    // slides. A member jumping to a size moves its siblings.
    let width = -1
    const resize = new ResizeObserver((entries) => {
      const own = entries.find((entry) => entry.target === parent)
      const outside = !!own && own.contentRect.width !== width
      if (own) width = own.contentRect.width
      const resized = entries.filter((entry) => entry.target !== parent)
      // One easing to its size carries the others along: a slide on top would trail behind it.
      const carried = resized.every((entry) => isEasingSize(entry.target))
      if (!outside && resized.length && !carried) return relayout(parent, members)
      for (const each of members)
        if (each.isConnected) {
          placeOf.set(each, placeIn(each, parent))
          ownOf.set(each, ownShift(each))
        }
    })
    resize.observe(parent)
    group = { observer, resize, members }
    groups.set(parent, group)
  }
  group.members.add(el)
  group.resize.observe(el)
  const own = group
  return () => {
    own.members.delete(el)
    own.resize.unobserve(el)
    if (own.members.size) return
    own.observer.disconnect()
    own.resize.disconnect()
    groups.delete(parent)
  }
}

// ─── Leaving in place ────────────────────────────────────────────────────────

/** @internal Where a leaving element was, read while it's still on the page. */
export interface LeavingPlace {
  parent: Node
  next: Node | null
  /** Where it was painted, its look included. */
  box: DOMRect
  /** Its size without its look. */
  size: { width: number; height: number }
  at: number
  /** Its look as it started leaving: where its exit starts from. */
  look?: Record<string, string>
  /** Out of the flow already (absolute or fixed): it keeps its own place and follows its container. */
  floats?: boolean
  /** In a box that follows its size, what came after it in the flow, and where each was. */
  after?: { el: HTMLElement; was: DOMRect }[]
  /** How fast it was moving as it started leaving (a throw, a live value), per second, by key. */
  speed?: Partial<Record<string, number>>
  /** It and what's inside it that was scrolled: put back, the browser resets them. */
  scrolled?: { el: Element; left: number; top: number }[]
}

// An element that can be lifted out and placed: HTML, or an icon's outermost <svg>.
export const placeable = (el: Element): el is HTMLElement | SVGSVGElement =>
  el instanceof HTMLElement || (el instanceof SVGSVGElement && !el.ownerSVGElement)

type LeavingRead = Pick<LeavingPlace, 'box' | 'size' | 'look' | 'floats' | 'scrolled'>
function leavingRead(el: HTMLElement | SVGSVGElement): LeavingRead {
  // How it looks now, an entrance mid-way included: its animations end when Vue removes it.
  const style = getComputedStyle(el)
  const look: Record<string, string> = {}
  for (const prop of HELD_LOOK) look[prop] = style.getPropertyValue(prop)
  // And whatever else it was playing: a loop along a path leaves from where it had got to.
  for (const run of el.getAnimations())
    for (const key of Object.keys((run.effect as KeyframeEffect | null)?.getKeyframes()[0] ?? {}))
      if (!NOT_LOOK.test(key)) look[cssName(key)] ??= style.getPropertyValue(cssName(key))
  // What its live values had it at (a band's size): clearing them as it goes mustn't change its look.
  Object.assign(
    look,
    (el as HTMLElement & { _uiLiveStyle?: () => Record<string, string> })._uiLiveStyle?.(),
  )
  // Where it was painted: the render removing it may have moved it already (a sibling grew).
  const now = el.getBoundingClientRect()
  const was = painted.get(el) ?? now
  return {
    box: new DOMRect(was.x, was.y, now.width, now.height),
    size: sizeOf(el, style, now),
    look,
    floats: /^(absolute|fixed)$/.test(style.position),
    scrolled: scrolledIn(el),
  }
}

export function placeOnLeave(el: Element): LeavingPlace | undefined {
  if (!placeable(el) || !el.parentNode || !el.isConnected) return undefined
  const read = ahead.get(el)?.place ?? leavingRead(el)
  return {
    ...read,
    parent: el.parentNode,
    next: el.nextSibling,
    at: performance.now(),
    after: read.floats ? undefined : followersIn(el),
    speed: speedOf(el),
  }
}

// What has scrolled, noted as it scrolls. Asking everything inside a leaving element instead lays
// all of it out, even what `content-visibility` skips.
const scrollers = new Set<WeakRef<Element>>()
const noticed = new WeakSet<Element>()
let noticing = false
function noticeScrolls() {
  if (noticing) return
  noticing = true
  // Scroll events don't bubble, but they are captured on the way down.
  document.addEventListener(
    'scroll',
    ({ target }) => {
      if (!(target instanceof Element) || noticed.has(target)) return
      noticed.add(target)
      scrollers.add(new WeakRef(target))
    },
    { capture: true, passive: true },
  )
}

/** It and its descendants that are scrolled away from the start. */
function scrolledIn(el: Element) {
  const scrolled: { el: Element; left: number; top: number }[] = []
  for (const ref of scrollers) {
    const each = ref.deref()
    if (!each) scrollers.delete(ref)
    else if (el.contains(each) && (each.scrollLeft || each.scrollTop))
      scrolled.push({ el: each, left: each.scrollLeft, top: each.scrollTop })
  }
  return scrolled.length ? scrolled : undefined
}

/** Inside a box that follows its size, the siblings after it in the flow that close its gap. */
function followersIn(el: Element) {
  if (!el.parentElement?.closest('[data-ui-size]')) return undefined
  const after: { el: HTMLElement; was: DOMRect }[] = []
  for (let next = el.nextElementSibling; next; next = next.nextElementSibling) {
    // Its own layout glide moves it already.
    if (!(next instanceof HTMLElement) || timingOf.has(next)) continue
    const style = getComputedStyle(next)
    if (style.display === 'none' || /^(absolute|fixed)$/.test(style.position)) continue
    after.push({ el: next, was: next.getBoundingClientRect() })
  }
  return after
}

/**
 * Lifted out, it leaves a gap the box closes as it shrinks: what came after it slides up with the
 * box's edge, on its timing, instead of jumping into the gap while the box is still easing.
 */
function closeGap(place: LeavingPlace, box: HTMLElement | null) {
  if (!box || !place.after?.length || prefersReducedMotion() || motionOffAt(box)) return
  const timing = sizeTimingOf(box)
  if (!timing) return
  for (const { el, was } of place.after) {
    if (el.parentNode !== place.parent) continue
    const now = el.getBoundingClientRect()
    const x = was.left - now.left
    const y = was.top - now.top
    if (Math.abs(x) < 0.5 && Math.abs(y) < 0.5) continue
    const run = smooth(
      el.animate([{ translate: `${x}px ${y}px` }, { translate: '0px 0px' }], {
        ...timing,
        composite: 'add',
      }),
    )
    void track(run.finished.catch(() => {}))
  }
}
const HELD_LOOK = ['translate', 'scale', 'rotate', 'transform', 'opacity', 'filter', 'clip-path']
// A keyframe's own fields, and what placing it out of the flow writes.
const NOT_LOOK = /^(offset|computedOffset|easing|composite|width|height|margin.*|top|left)$/

/** Its size without its look: caught mid-animation (a strike half drawn), it keeps that look. */
function sizeOf(el: Element, style: CSSStyleDeclaration, { width, height }: DOMRect) {
  const m = shiftOf(style)[2]
  // Neither scaled nor turned, the box is exact; offsetWidth rounds to whole pixels.
  const flat =
    /^(none|1)$/.test(style.scale) &&
    style.rotate === 'none' &&
    (!m || (m.a === 1 && m.d === 1 && !m.b && !m.c))
  if (flat || !(el instanceof HTMLElement)) return { width, height }
  return { width: el.offsetWidth || width, height: el.offsetHeight || height }
}

// Removed in the flush it started leaving in. Later, a Transition held it and played its own leave.
const HELD = 50

// Halfway to `rest`, in the value's own unit: `'50%'` is `'25%'`.
const half = (raw: unknown, rest: number) => {
  const value = plain(raw)
  const [, number, unit = ''] =
    /^\s*(-?[\d.]+(?:e[-+]?\d+)?)([a-z%]*)\s*$/i.exec(String(value)) ?? []
  const n = Number(number)
  if (!Number.isFinite(n)) return undefined
  const back = rest + (n - rest) / 2
  return typeof value === 'number' || !unit ? back : `${back}${unit}`
}

/**
 * No `exit` given: it leaves back the way it came, quieter (transitions-polish: the exit drops or
 * shrinks the distance and blur), and fades.
 */
export function exitFrom(initial: MotionValues | undefined): MotionValues {
  const out: Record<string, unknown> = { opacity: 0 }
  for (const key of ['x', 'y', 'blur'] as const) {
    const v = initial && key in initial ? half(initial[key], 0) : undefined
    if (v !== undefined) out[key] = v
  }
  const scale = initial?.scale !== undefined ? exitScale(initial.scale) : undefined
  if (scale !== undefined) out.scale = scale
  return out as MotionValues
}

/**
 * Each axis halfway back, or all the way when it grew from far smaller (a line drawn in): it never
 * stops half drawn as it fades, nor grows on the way out when it's caught before it began.
 */
function exitScale(raw: unknown): string | undefined {
  const axes = String(plain(raw)).trim().split(/\s+/).map(Number)
  if (!axes.length || axes.some((n) => !Number.isFinite(n))) return undefined
  return axes.map((n) => (n < 0.5 ? n : 1 + (n - 1) / 2)).join(' ')
}

// Per box, how many are leaving inside it and its own styles, put back when the last is gone.
const clipping = new WeakMap<HTMLElement, { count: number; overflow: string; position: string }>()
function clipWhileLeaving(box: HTMLElement): () => void {
  const entry = clipping.get(box) ?? {
    count: 0,
    overflow: box.style.overflow,
    position: box.style.position,
  }
  if (!entry.count) {
    box.style.overflow = 'clip'
    // Overflow clips an out-of-flow child only when the box holds it: positioned.
    if (getComputedStyle(box).position === 'static') box.style.position = 'relative'
  }
  entry.count++
  clipping.set(box, entry)
  return () => {
    if (--entry.count) return
    box.style.overflow = entry.overflow
    box.style.position = entry.position
    clipping.delete(box)
  }
}

/**
 * A scroller between it and what holds it, unpositioned, doesn't clip it once it's out of the
 * flow: clipped to what that scroller shows instead. The clip, if it needs one.
 */
function clipToScrollers(el: HTMLElement | SVGSVGElement, place: LeavingPlace): string | undefined {
  const holder = el instanceof HTMLElement ? el.offsetParent : null
  if (!holder || (place.look?.['clip-path'] ?? 'none') !== 'none') return
  let view: { top: number; right: number; bottom: number; left: number } | undefined
  for (let up = el.parentElement; up && up !== holder; up = up.parentElement) {
    if (getComputedStyle(up).overflow === 'visible') continue
    const r = up.getBoundingClientRect()
    view = view
      ? {
          top: Math.max(view.top, r.top),
          right: Math.min(view.right, r.right),
          bottom: Math.min(view.bottom, r.bottom),
          left: Math.max(view.left, r.left),
        }
      : { top: r.top, right: r.right, bottom: r.bottom, left: r.left }
  }
  if (!view) return
  const { top, right, bottom, left } = place.box
  const inset = [view.top - top, right - view.right, bottom - view.bottom, view.left - left]
  if (inset.some((side) => side > 0))
    return `inset(${inset.map((side) => `${Math.max(0, side)}px`).join(' ')})`
}

// What each leaving element does next; a step may return the one after it.
type Step = () => Step | void
let leavingNow: { step: Step | void; gone: () => void }[] = []
function leaveTogether() {
  // In step, each reading only once all have written: a cleared list is laid out once, not once
  // per row.
  let all = leavingNow
  leavingNow = []
  while (all.length)
    all = all.filter((each) => {
      try {
        each.step = each.step?.()
      } catch (error) {
        // One that can't play goes at once, and the others still leave.
        each.step = undefined
        each.gone()
        reportError(error)
      }
      return each.step
    })
}

/**
 * Vue removed it, its parent stays: it goes back where it was, out of the flow, plays its exit and
 * is gone (auto-animate's approach). Nothing holds it already (a Transition keeps its own).
 */
export function leaveInPlace(
  el: HTMLElement | SVGSVGElement,
  place: LeavingPlace,
  values: MotionValues,
  timing: MotionTiming,
  /** Your own `leave`: it plays instead of `values`. */
  hook?: (el: HTMLElement, context: ElementHookContext) => MotionResult,
): Promise<void> {
  let unclip = () => {}
  return new Promise((resolve) => {
    if (!leavingNow.length) queueMicrotask(leaveTogether)
    const gone = () => {
      el.remove()
      unclip()
      resolve()
    }
    leavingNow.push({ step: () => putBack(resolve, gone), gone })
  })
  function putBack(resolve: () => void, gone: () => void): Step | void {
    if (el.isConnected || !place.parent.isConnected || performance.now() - place.at > HELD)
      return resolve()
    if (pageHidden()) return resolve()
    const next = place.next?.parentNode === place.parent ? place.next : null
    // In the flow, it's lifted out where it was, so nothing around it moves. Already out of it,
    // its own CSS places it: it follows its container (a bubble on a shrinking pill's side).
    if (!place.floats)
      Object.assign(el.style, {
        position: 'absolute',
        top: '0px',
        left: '0px',
        width: `${place.size.width}px`,
        height: `${place.size.height}px`,
        boxSizing: 'border-box',
        margin: '0',
      })
    el.style.pointerEvents = 'none'
    // Placed there, not transitioned to it.
    el.style.setProperty('transition', 'none')
    // From the look it had, not its resting one, and on before it's measured: a turn or a scale
    // moves the box's corner.
    // (`none` as a place, not nothing: Safari doubles a move added onto nothing.)
    for (const [prop, value] of Object.entries(place.look ?? {}))
      el.style.setProperty(prop, prop === 'translate' && value === 'none' ? '0px 0px' : value)
    el.setAttribute('data-leaving', '')
    el.setAttribute('aria-hidden', 'true')
    if (el instanceof HTMLElement) el.inert = true
    // In a box that follows its size, it leaves inside it: the box shrinks over it, not past it.
    const box =
      place.parent instanceof Element ? place.parent.closest<HTMLElement>('[data-ui-size]') : null
    if (box) unclip = clipWhileLeaving(box)
    place.parent.insertBefore(el, next)
    for (const s of place.scrolled ?? [])
      s.el.scrollTo({ left: s.left, top: s.top, behavior: 'instant' })
    return () => {
      // Placed at 0,0 of whatever holds it, then moved by what that turned out to be.
      const at = place.floats ? undefined : el.getBoundingClientRect()
      return () => {
        if (at) {
          el.style.top = `${place.box.top - at.top}px`
          el.style.left = `${place.box.left - at.left}px`
        }
        return () => {
          const clip = clipToScrollers(el, place)
          return () => {
            if (clip) el.style.clipPath = clip
            play(box, gone)
          }
        }
      }
    }
  }
  function play(box: HTMLElement | null, gone: () => void) {
    closeGap(place, box)
    if (hook) {
      const signal = new AbortController().signal
      const context = { signal, reducedMotion: prefersReducedMotion(), index: 0 }
      void track(
        runHook('v-animate', 'leave', () => hook(el as HTMLElement, context), signal, [el]),
      ).then(gone, gone)
      return
    }
    const look = prefersReducedMotion() ? reducePresence(values) : values
    const rtl = getComputedStyle(el).direction === 'rtl'
    // A value with its own timing leaves on it; x and y timed apart add onto one `translate`,
    // each moving its own axis only, from where the element is.
    const grouped = groupValues(look)
    const movers = grouped.filter((group) => 'x' in group.values || 'y' in group.values)
    const at = movers.length > 1 && additive ? translateOf(getComputedStyle(el).translate) : null
    let translateTaken = false
    const runs = grouped.map((group) => {
      const moves = 'x' in group.values || 'y' in group.values
      const added = moves && translateTaken && additive
      const frame = toKeyframe(
        group.values,
        rtl,
        moves && translateTaken && !additive ? 'transform' : 'translate',
      )
      if (moves) translateTaken = true
      if (!Object.keys(frame).length) return undefined
      const split = at && frame.translate != null ? splitAxis(frame, group.values, at) : null
      if (split && !added) frame.translate = split.held
      const resolved = resolveTiming(el, group.timing ?? timing)
      // A spring carries on at the speed it was moving: a thrown card keeps going, it doesn't stop.
      const carried = resolved.spring ? carry(group.values, place, rtl) : 0
      const { duration, easing } = carried ? springEasing(resolved.spring!, carried) : resolved
      // A timed group is one value: its axis, onto the first group's.
      const keep = (run: Animation) => {
        // Finished before the rest, neither of the two is dropped for the other.
        if (at) run.persist()
        return run.finished
      }
      if (added)
        return keep(
          smooth(
            el.animate([{ translate: '0px 0px' }, { translate: split!.added }], {
              duration,
              easing,
              delay: group.delay * 1000,
              fill: 'forwards',
              composite: 'add',
            }),
          ),
        )
      return keep(
        smooth(
          el.animate([{ ...frame, offset: 1 }], {
            duration,
            easing,
            delay: group.delay * 1000,
            fill: 'forwards',
          }),
        ),
      )
    })
    void track(Promise.all(runs).then(gone, gone))
  }
}

// The speed an exit's spring starts at, relative to how far it goes (per second): for the one
// moving value in `values` that was moving as it left, from where it was to where it's going.
function carry(values: MotionValues, place: LeavingPlace, rtl: boolean): number {
  const look = place.look ?? {}
  const now: Record<string, number> = {}
  const [tx = '0', ty = '0'] = (look.translate ?? '').split(' ')
  now.x = parseFloat(tx) || 0
  now.y = parseFloat(ty) || 0
  now.rotate = parseFloat(look.rotate ?? '') || 0
  now.scale = parseFloat(look.scale ?? '') || 1
  const keys = (['x', 'y', 'rotate', 'scale'] as const).filter(
    (key) => key in values && place.speed?.[key],
  )
  if (keys.length !== 1) return 0
  const key = keys[0]!
  // As it's drawn: a number for `x` mirrors right to left, text (`'600px'`) is the screen's own.
  const raw = (values as Record<string, unknown>)[key]
  const text = /^(-?[\d.]+)(px|deg)?$/.exec(String(raw))
  const to = text ? Number(text[1]) * (rtl && key === 'x' && typeof raw === 'number' ? -1 : 1) : NaN
  const distance = to - now[key]!
  if (!Number.isFinite(to) || Math.abs(distance) < 0.5) return 0
  return place.speed![key]! / distance
}
