// Whose press it is, when one thing that drags sits inside another: a slider on a card that swipes,
// a row being sorted on a board that pans. The inner one takes the pointer, and what's around it
// leaves it alone. Internal; never exported.

/** What took each pointer last, and with which event. */
const holders = new Map<number, { el: Element; by: PointerEvent }>()

/** `el` has this press: a drag around it leaves the pointer alone until the next one. */
export function takePointer(event: PointerEvent, el: EventTarget | null | undefined) {
  if (!(el instanceof Element)) return
  // Touches get new ids; the first finger down again means the others have gone.
  if (event.type === 'pointerdown' && event.isPrimary) holders.clear()
  holders.set(event.pointerId, { el, by: event })
}

/** Whether something inside `el` has this pointer: a slider, a row being sorted, another drag. */
export function isPointerTaken(event: PointerEvent, el: Element | null | undefined): boolean {
  const holder = holders.get(event.pointerId)?.el
  return !!holder && !!el && holder !== el && el.contains(holder)
}

// A checkbox, a radio or a button only wants the click, so a drag can start on it. A switch drags.
const FIELD =
  'input:not([type="checkbox"], [type="radio"], [type="button"], [type="submit"], [type="reset"], [type="image"], [type="file"]), [role="switch"], textarea, select, [contenteditable]:not([contenteditable="false"])'
/** Whether a press inside `el` is not for dragging it: another drag has it, or it's in a field. */
export function isOwnPress(event: PointerEvent, el: Element | null | undefined): boolean {
  // Taken by an earlier press: that one is over.
  const holder = holders.get(event.pointerId)
  if (holder && holder.by !== event) holders.delete(event.pointerId)
  if (isPointerTaken(event, el)) return true
  const field = (event.target as Element | null)?.closest?.(FIELD)
  return !!field && !!el && field !== el && el.contains(field)
}
