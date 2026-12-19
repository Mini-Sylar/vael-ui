// Drag across checkboxes to tick or untick them, as a mail list does: press one box and drag over
// others with the same `name`, and each takes the state the first one is switching to. Going back
// undoes the ones left behind. Loaded by the first press on a named box (lazyParts' armCheckDrag).
// A mouse or pen only: on touch a swipe scrolls. Each box changes by a click on its input, so its
// v-model, change events and screen readers see an ordinary toggle.

import { nextTick } from 'vue'

let listening = false
interface Drag {
  first: HTMLInputElement
  group: HTMLInputElement[]
  from: number
  to: number
  want: boolean
  // Each box's state before the drag reached it, to put back if it falls out of the range.
  before: Map<HTMLInputElement, boolean>
  active: boolean
  pointerId: number
}
let drag: Drag | null = null
let applying = false
let swallow = false

const boxOf = (target: EventTarget | null): HTMLInputElement | null =>
  target instanceof HTMLInputElement &&
  target.type === 'checkbox' &&
  !!target.name &&
  !target.disabled &&
  !!target.closest('.ui-checkbox')
    ? target
    : null

/** Same name, same form: the boxes HTML submits together, in page order. */
function groupOf(first: HTMLInputElement): HTMLInputElement[] {
  const scope = first.form ?? first.ownerDocument
  return [
    ...scope.querySelectorAll<HTMLInputElement>(
      `.ui-checkbox input[type="checkbox"][name="${CSS.escape(first.name)}"]`,
    ),
  ].filter((box) => box.form === first.form && !box.disabled)
}

// One box at a time, each after Vue has applied the last: boxes bound to one array would each
// build their new array from the same old one, and only the last would stick.
let queue: Promise<unknown> = Promise.resolve()
function set(box: HTMLInputElement, checked: boolean) {
  queue = queue.then(() => {
    if (box.checked === checked || !box.isConnected) return
    applying = true
    try {
      box.click()
    } finally {
      applying = false
    }
    return nextTick()
  })
}

function reach(d: Drag, index: number) {
  const lo = Math.min(d.from, index)
  const hi = Math.max(d.from, index)
  d.group.forEach((box, i) => {
    if (i >= lo && i <= hi) {
      if (!d.before.has(box)) d.before.set(box, box.checked)
      set(box, d.want)
    } else if (d.before.has(box)) {
      set(box, d.before.get(box)!)
      d.before.delete(box)
    }
  })
  d.to = index
}

/** @internal Starts following a press on a checkbox: a drag if it reaches another box. */
export function start(event: PointerEvent) {
  if (!listening) {
    listening = true
    document.addEventListener('click', onClick, true)
  }
  if (drag || event.button !== 0 || event.pointerType === 'touch') return
  const first = boxOf(event.target)
  if (!first) return
  const group = groupOf(first)
  if (group.length < 2) return
  const from = group.indexOf(first)
  // A pen holds the box it pressed: let go, so each move lands on what's under it.
  if (first.hasPointerCapture(event.pointerId)) first.releasePointerCapture(event.pointerId)
  drag = {
    first,
    group,
    from,
    to: from,
    want: first.indeterminate || !first.checked,
    before: new Map(),
    active: false,
    pointerId: event.pointerId,
  }
  addEventListener('pointermove', onMove, true)
  addEventListener('pointerup', onEnd, true)
  addEventListener('pointercancel', onEnd, true)
}

function onMove(event: PointerEvent) {
  const d = drag
  if (!d || event.pointerId !== d.pointerId) return
  // The element under the pointer, already found by the browser: no hit test of our own.
  const box = boxOf(event.target)
  const index = box ? d.group.indexOf(box) : -1
  if (index < 0 || index === d.to) return
  if (!d.active) {
    d.active = true
    // A drag now, not a press: no text selected on the way.
    getSelection()?.removeAllRanges()
    document.documentElement.style.setProperty('user-select', 'none')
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
  // The click the browser sends as the press ends would toggle a box a second time.
  if (event.type === 'pointerup') {
    swallow = true
    setTimeout(() => (swallow = false))
  }
}

function onClick(event: MouseEvent) {
  if (!swallow || applying) return
  swallow = false
  event.preventDefault()
  event.stopPropagation()
}
