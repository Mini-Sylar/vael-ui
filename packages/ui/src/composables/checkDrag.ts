// The built-in checkboxes and switches as a drag-toggle group (dragToggle.ts): boxes that share a
// `name` (and form), or that sit in one component's group, such as DataTable's selection column.
// Loaded by the first press on such a box (lazyParts' armCheckDrag). Each box changes by a click on
// its input, so its v-model, change events and screen readers see an ordinary toggle.

import { nextTick } from 'vue'
import { sending, startDragToggle } from './dragToggle'
import type { ToggleGroup } from './dragToggle'
import { CHECK_GROUP } from './lazyParts'

// A read-only box is passed over, as a disabled one is.
const BOX =
  '.ui-checkbox input[type="checkbox"]:not([aria-readonly="true"]), .ui-switch input[type="checkbox"]:not([aria-readonly="true"])'

const isBox = (target: EventTarget | null): target is HTMLInputElement =>
  target instanceof HTMLInputElement && !target.disabled && target.matches(BOX)

const groupId = (box: Element) => box.closest(`[${CHECK_GROUP}]`)?.getAttribute(CHECK_GROUP)

/** Same name and form, the boxes HTML submits together; else the same component group. */
function membersOf(first: HTMLInputElement): HTMLInputElement[] {
  if (first.name) {
    const scope = first.form ?? first.ownerDocument
    return [...scope.querySelectorAll<HTMLInputElement>(BOX)].filter(
      (box) => box.name === first.name && box.form === first.form && !box.disabled,
    )
  }
  const id = groupId(first)
  if (!id) return []
  return [
    ...first.ownerDocument.querySelectorAll<HTMLInputElement>(
      `[${CHECK_GROUP}="${CSS.escape(id)}"] input[type="checkbox"]`,
    ),
  ].filter((box) => box.matches(BOX) && !box.name && !box.disabled && groupId(box) === id)
}

// One box at a time, each after Vue has applied the last: boxes bound to one array would each
// build their new array from the same old one, and only the last would stick.
let queue: Promise<unknown> = Promise.resolve()
function set(box: HTMLInputElement, checked: boolean) {
  queue = queue.then(() => {
    if (box.checked === checked || !box.isConnected) return
    sending.on = true
    try {
      box.click()
    } finally {
      sending.on = false
    }
    return nextTick()
  })
}

/** @internal Starts following a press on a built-in checkbox or switch. */
export function start(event: PointerEvent) {
  const first = event.target
  if (!isBox(first)) return
  const items = membersOf(first)
  const group: ToggleGroup = {
    items,
    itemOf: (target) => (isBox(target) && items.includes(target) ? target : null),
    isOn: (box) => (box as HTMLInputElement).checked,
    apply: (changes) => changes.forEach(([box, on]) => set(box as HTMLInputElement, on)),
  }
  startDragToggle(event, first, group, first.indeterminate || !first.checked)
}
