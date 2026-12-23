// A shared element's flight that nothing clips. An element flying in place is cut off by every
// ancestor with `overflow` (a card, a scroller, a dialog's panel). Where that would happen, a copy
// flies in the top layer instead, over everything, and homes in on the real one's box every frame,
// so a target that is still moving (a drawer sliding in) is landed on, not where it was.
const ghosts = new WeakMap<Element, HTMLElement>()
// What an element's own opacity and pointer-events were before a flight hid it.
const hidden = new WeakMap<HTMLElement, (readonly [string, string, string])[]>()

/** Where it shows now, if a copy is flying for it. */
export const flightBox = (el: Element): DOMRect | undefined =>
  ghosts.get(el)?.getBoundingClientRect()

// What a copy can't carry: its pixels live in the real element.
const OPAQUE = 'canvas, video, iframe, object, embed'
// What the popover's own styles would change, held to what it had.
const KEEP = [
  'color',
  'background-color',
  'box-sizing',
  'overflow-x',
  'overflow-y',
  ...['top', 'right', 'bottom', 'left'].flatMap((side) => [
    `border-${side}-width`,
    `border-${side}-style`,
    `border-${side}-color`,
    `padding-${side}`,
  ]),
]

/** How far `el` is turned, in degrees: its `rotate` and the turn in its `transform`. */
function angleOf(el: Element): number {
  const style = getComputedStyle(el)
  let deg = 0
  const turn = /^(-?[\d.]+)(deg|rad|turn|grad)$/.exec(style.rotate.trim().split(' ').pop() ?? '')
  if (turn) {
    const n = Number(turn[1])
    deg +=
      turn[2] === 'rad'
        ? (n * 180) / Math.PI
        : turn[2] === 'turn'
          ? n * 360
          : turn[2] === 'grad'
            ? n * 0.9
            : n
  }
  if (style.transform !== 'none') {
    const m = new DOMMatrix(style.transform)
    deg += (Math.atan2(m.b, m.a) * 180) / Math.PI
  }
  return deg
}

/** A turned element's angle and its own size (its box on screen is the bounds of the turned one). */
export interface Turn {
  angle: number
  width: number
  height: number
}
export function turnOf(el: Element): Turn | undefined {
  if (!(el instanceof HTMLElement)) return undefined
  const angle = angleOf(el)
  return Math.abs(angle) < 0.1
    ? undefined
    : { angle, width: el.offsetWidth, height: el.offsetHeight }
}

/**
 * Would an ancestor cut the trip between `a` and `b` short, or is either end turned (a stretched
 * bounding box would show)? And can a copy fly instead?
 */
export function needsFlight(
  el: Element,
  a: DOMRect,
  b: DOMRect,
  turned = false,
  /** Where it left from: an ancestor holding that too clips both ends, so it clips the trip. */
  near?: Element | null,
): el is HTMLElement {
  if (!(el instanceof HTMLElement) || typeof el.showPopover !== 'function') return false
  if (el.matches(OPAQUE) || el.querySelector(OPAQUE)) return false
  if (getComputedStyle(el).position === 'fixed') return false
  // Behind a modal (its page is inert while it's open): it lands out of sight, so it mustn't fly over.
  if (el.closest('[inert]')) return false
  if (turned) return true
  const left = Math.min(a.left, b.left) - 1
  const top = Math.min(a.top, b.top) - 1
  const right = Math.max(a.right, b.right) + 1
  const bottom = Math.max(a.bottom, b.bottom) + 1
  for (let up = el.parentElement; up && up !== document.body; up = up.parentElement) {
    if (!clips(up) || holds(up, near)) continue
    const r = up.getBoundingClientRect()
    if (left < r.left || top < r.top || right > r.right || bottom > r.bottom) return true
  }
  return false
}

const clips = (el: Element) => {
  const style = getComputedStyle(el)
  return (
    style.overflowX !== 'visible' ||
    style.overflowY !== 'visible' ||
    /paint|content|strict/.test(style.contain) ||
    style.clipPath !== 'none'
  )
}
const holds = (up: Element, near: Element | null | undefined) => !!near && up.contains(near)

/** The ancestors that clip both ends: what they show is all the trip may show. */
function sharedClips(el: Element, near: Element | null | undefined): Element[] {
  const found: Element[] = []
  for (let up = el.parentElement; up && up !== document.body; up = up.parentElement)
    if (holds(up, near) && clips(up)) found.push(up)
  return found
}

/** The boxes clipping only one end: from `from` up, those that don't hold `other`. */
function ownClips(from: Element | null | undefined, other: Element | null | undefined): Element[] {
  const found: Element[] = []
  for (let up = from ?? null; up && up !== document.body; up = up.parentElement)
    if (clips(up) && !(other && up.contains(other))) found.push(up)
  return found
}

interface Cut {
  top: number
  right: number
  bottom: number
  left: number
}
const NO_CUT: Cut = { top: 0, right: 0, bottom: 0, left: 0 }

/** How much of `box` the `boxes` hide on each side, as fractions of its size. */
function cutOf(
  box: DOMRect | { left: number; top: number; width: number; height: number },
  boxes: Element[],
): Cut {
  if (!boxes.length || !box.width || !box.height) return NO_CUT
  const shown = showing(boxes)
  const part = (n: number, of: number) => Math.min(1, Math.max(0, n / of))
  return {
    top: part(shown.top - box.top, box.height),
    right: part(box.left + box.width - shown.right, box.width),
    bottom: part(box.top + box.height - shown.bottom, box.height),
    left: part(shown.left - box.left, box.width),
  }
}

/** The part of the viewport every one of `boxes` shows: inside their borders. */
function showing(boxes: Element[]) {
  let top = -Infinity
  let left = -Infinity
  let right = Infinity
  let bottom = Infinity
  for (const box of boxes) {
    const r = box.getBoundingClientRect()
    const x = r.left + box.clientLeft
    const y = r.top + box.clientTop
    top = Math.max(top, y)
    left = Math.max(left, x)
    right = Math.min(right, x + (box.clientWidth || r.width))
    bottom = Math.min(bottom, y + (box.clientHeight || r.height))
  }
  return { top, left, right, bottom }
}

export interface Flight {
  duration: number
  easing: string
  delay?: number
  /** `false`: it keeps its own size and only travels (`layout: 'position'`). */
  resize: boolean
}

/**
 * Flies a copy of `el` from `from` to where `el` sits, in the top layer. The returned animation is
 * the flight's clock: it finishes when the copy lands and the real element shows again.
 */
export function fly(
  el: HTMLElement,
  from: DOMRect,
  plan: Flight,
  /** How it was turned where it left from. */
  turn?: Turn,
  /** Where it left from: the ancestors holding both ends still clip the copy. */
  near?: Element | null,
): Animation | undefined {
  const style = getComputedStyle(el)
  const within = sharedClips(el, near)
  // Each end's own clips (a chat scroller under a composer): the copy leaves cut as the one that
  // left was and lands cut as this one will be, so neither end pops.
  const leaving = ownClips(near, el)
  const landing = ownClips(el.parentElement, near)
  const leftCut = cutOf(from, leaving)
  const ghost = el.cloneNode(true) as HTMLElement
  ghost.removeAttribute('id')
  const unique = (root: Element) => {
    for (const each of root.querySelectorAll('[id]')) each.removeAttribute('id')
  }
  unique(ghost)
  ghost.setAttribute('aria-hidden', 'true')
  ghost.inert = true
  ghost.setAttribute('popover', 'manual')
  for (const prop of KEEP) ghost.style.setProperty(prop, style.getPropertyValue(prop))
  // A flight already under way left the real one faded: the copy shows what it had before.
  const own = hidden.get(el)?.find(([prop]) => prop === 'opacity')
  if (own) ghost.style.setProperty('opacity', own[1], own[2])
  Object.assign(ghost.style, {
    position: 'fixed',
    inset: '0 auto auto 0',
    margin: '0',
    // Sized by the flight: the element's own min and max (a card capped at 26rem) can't clamp it.
    minWidth: '0',
    minHeight: '0',
    maxWidth: 'none',
    maxHeight: 'none',
    transition: 'none',
    animation: 'none',
    pointerEvents: 'none',
    visibility: 'visible',
    // Placed and turned by the flight, not by what the real one carries (that's in its box).
    transform: 'none',
    scale: 'none',
    transformOrigin: '50% 50%',
  })
  // Beside it, so the rules that style it (and what it inherits) still reach it.
  el.after(ghost)
  try {
    ghost.showPopover()
  } catch {
    ghost.remove()
    return undefined
  }
  // Faded, not visibility: hidden, so focus can land in it mid-flight (a lightbox closing).
  // Important, so its own animations can't show it under the ghost.
  const held =
    hidden.get(el) ??
    ['opacity', 'pointer-events'].map(
      (prop) =>
        [prop, el.style.getPropertyValue(prop), el.style.getPropertyPriority(prop)] as const,
    )
  hidden.set(el, held)
  el.style.setProperty('opacity', '0', 'important')
  el.style.setProperty('pointer-events', 'none', 'important')

  // As see-through as the element itself (a disabled button), not as an entrance of its own holds it.
  if (!own && el.hasAttribute('data-ui-m')) ghost.style.removeProperty('opacity')
  const { opacity } = getComputedStyle(ghost)
  const run = ghost.animate([{ opacity }, { opacity }], {
    duration: plan.duration,
    easing: plan.easing,
    delay: plan.delay ?? 0,
    fill: 'both',
  })
  ghosts.set(el, ghost)

  // Where it flies from: the middle of its box, its own size and its turn.
  const start = {
    x: from.left + from.width / 2,
    y: from.top + from.height / 2,
    width: turn?.width ?? from.width,
    height: turn?.height ?? from.height,
    angle: turn?.angle ?? 0,
  }
  const frame = () => {
    if (!el.isConnected) return run.cancel()
    const p = run.effect?.getComputedTiming().progress ?? 1
    const box = el.getBoundingClientRect()
    const angle = angleOf(el)
    const turned = Math.abs(angle) >= 0.1
    const end = {
      x: box.left + box.width / 2,
      y: box.top + box.height / 2,
      width: turned ? el.offsetWidth : box.width,
      height: turned ? el.offsetHeight : box.height,
      angle,
    }
    const mix = (a: number, b: number) => a + (b - a) * p
    const width = plan.resize ? mix(start.width, end.width) : end.width
    const height = plan.resize ? mix(start.height, end.height) : end.height
    ghost.style.width = `${width}px`
    ghost.style.height = `${height}px`
    const x = mix(start.x, end.x) - width / 2
    const y = mix(start.y, end.y) - height / 2
    ghost.style.translate = `${x}px ${y}px`
    ghost.style.rotate = `${mix(start.angle, end.angle)}deg`
    // Each side: what the shared clips hide now, or the two ends' cuts morphing into each other.
    const shown = within.length ? showing(within) : undefined
    const landCut = cutOf(box, landing)
    const side = (key: keyof Cut, size: number, shared = 0) =>
      Math.max(0, shared, mix(leftCut[key], landCut[key]) * size)
    const cut = [
      side('top', height, shown && shown.top - y),
      side('right', width, shown && x + width - shown.right),
      side('bottom', height, shown && y + height - shown.bottom),
      side('left', width, shown && shown.left - x),
    ]
    // Uncut, it isn't clipped at all: an inset of 0 would still cut its shadow.
    ghost.style.clipPath =
      shown || cut.some(Boolean) ? `inset(${cut.map((n) => `${n}px`).join(' ')})` : ''
    if (run.playState === 'running' || run.playState === 'paused') requestAnimationFrame(frame)
  }
  frame()
  // The copy follows the real one's content all the way: data rendering in, a scroll fade turning on.
  const follow = new MutationObserver((records) => {
    // Its own box is the flight's (faded, raised): only what's inside is copied.
    if (records.every((r) => r.type === 'attributes' && r.target === el)) return
    if (!ghost.isConnected || !el.isConnected) return
    const fresh = el.cloneNode(true) as HTMLElement
    unique(fresh)
    ghost.replaceChildren(...fresh.childNodes)
  })
  follow.observe(el, { childList: true, subtree: true, characterData: true, attributes: true })

  const land = () => {
    follow.disconnect()
    ghost.remove()
    // A later flight of the same element shows it when that one lands.
    if (ghosts.get(el) !== ghost) return
    ghosts.delete(el)
    hidden.delete(el)
    if (!el.isConnected) return
    for (const [prop, value, priority] of held)
      if (value) el.style.setProperty(prop, value, priority)
      else el.style.removeProperty(prop)
  }
  run.finished.then(land, land)
  return run
}
