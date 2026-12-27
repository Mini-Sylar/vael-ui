// The element an open context menu is for. It carries `data-context-open` to style by, and hover
// highlights read it: the row it's in keeps its highlight while the pointer is on the menu.
import { underPointer } from './pointerWatch'

const ATTR = 'data-context-open'
type Told = (target: Element | null, under: Element | null) => void
const told = new Set<Told>()
let current: Element | null = null

/** What the open context menu is for; null when none is open. */
export const contextTarget = (): Element | null => current

/**
 * Has `run` hear of a context menu opening for an element, or closing (null, with what the pointer
 * is on by then); returns the stop.
 */
export function onContextTarget(run: Told): () => void {
  told.add(run)
  return () => told.delete(run)
}

/** A context menu opened for `target`, or closed (null). */
export function setContextTarget(target: Element | null): void {
  if (target === current) return
  current?.removeAttribute(ATTR)
  current = target
  target?.setAttribute(ATTR, '')
  // Read once, before a list lets go of the pointer.
  const under = target ? null : underPointer()
  for (const run of Array.from(told)) run(target, under)
}
