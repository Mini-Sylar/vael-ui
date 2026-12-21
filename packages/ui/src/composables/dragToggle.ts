// Press a toggle and drag across others in its group: each takes the state the first is switching
// to, and going back puts back the ones left behind, as a mail list's checkboxes do. Shared by the
// built-in checkboxes (checkDrag.ts) and useDragToggle. One drag at a time for the page.
// A mouse or pen only: on touch a swipe scrolls.

/** @internal A group of toggles, in the order a drag fills them. */
export interface ToggleGroup {
  items: Element[]
  /** The item `target` is, or is inside; null when it's none of this group's. */
  itemOf: (target: EventTarget | null) => Element | null
  isOn: (item: Element) => boolean
  /** Sets the items listed, in one go. */
  apply: (changes: [item: Element, on: boolean][]) => void
  onActive?: (active: boolean) => void
}

interface Drag {
  group: ToggleGroup
  from: number
  to: number
  want: boolean
  // Each item's state before the drag reached it, to put back if it falls out of the range.
  before: Map<Element, boolean>
  active: boolean
  pointerId: number
}
let drag: Drag | null = null
let swallow = false
let clickListening = false

/** @internal Whether `event` may start a drag: a primary mouse or pen press, none running. */
export const canStart = (event: PointerEvent) =>
  !drag && event.button === 0 && event.pointerType !== 'touch'

/** @internal Follows a press on `first`: a drag once the pointer reaches another item. */
export function startDragToggle(
  event: PointerEvent,
  first: Element,
  group: ToggleGroup,
  want: boolean,
) {
  if (!canStart(event) || group.items.length < 2) return
  const from = group.items.indexOf(first)
  if (from < 0) return
  if (!clickListening) {
    clickListening = true
    document.addEventListener('click', onClick, true)
  }
  // A pen holds what it pressed: let go, so each move lands on what's under it.
  if (first.hasPointerCapture?.(event.pointerId)) first.releasePointerCapture(event.pointerId)
  drag = {
    group,
    from,
    to: from,
    want,
    before: new Map(),
    active: false,
    pointerId: event.pointerId,
  }
  addEventListener('pointermove', onMove, true)
  addEventListener('pointerup', onEnd, true)
  addEventListener('pointercancel', onEnd, true)
}

function reach(d: Drag, index: number) {
  const lo = Math.min(d.from, index)
  const hi = Math.max(d.from, index)
  const changes: [Element, boolean][] = []
  d.group.items.forEach((item, i) => {
    if (i >= lo && i <= hi) {
      if (!d.before.has(item)) d.before.set(item, d.group.isOn(item))
      changes.push([item, d.want])
    } else if (d.before.has(item)) {
      changes.push([item, d.before.get(item)!])
      d.before.delete(item)
    }
  })
  d.to = index
  d.group.apply(changes)
}

function onMove(event: PointerEvent) {
  const d = drag
  if (!d || event.pointerId !== d.pointerId) return
  // Let go where the page couldn't hear it (an alert, another window): the drag is over.
  if (!event.buttons) return onEnd(event)
  // The element under the pointer, already found by the browser: no hit test of our own.
  const item = d.group.itemOf(event.target)
  const index = item ? d.group.items.indexOf(item) : -1
  if (index < 0 || index === d.to) return
  if (!d.active) {
    d.active = true
    // A drag now, not a press: no text selected on the way.
    getSelection()?.removeAllRanges()
    document.documentElement.style.setProperty('user-select', 'none')
    d.group.onActive?.(true)
  }
  reach(d, index)
}

function onEnd(event: PointerEvent) {
  const d = drag
  if (!d || event.pointerId !== d.pointerId) return
  drag = null
  removeEventListener('pointermove', onMove, true)
  removeEventListener('pointerup', onEnd, true)
  removeEventListener('pointercancel', onEnd, true)
  if (!d.active) return
  document.documentElement.style.removeProperty('user-select')
  d.group.onActive?.(false)
  // The click the browser sends as the press ends would toggle an item a second time.
  if (event.type === 'pointerup') {
    swallow = true
    setTimeout(() => (swallow = false))
  }
}

/** @internal Set while a toggle's own click is sent from code, so it isn't swallowed. */
export const sending = { on: false }

function onClick(event: MouseEvent) {
  if (!swallow || sending.on) return
  swallow = false
  event.preventDefault()
  event.stopPropagation()
}
