// Who to tell when a `layout` slide moves something, apart from the engine so a list can listen
// without loading it.
type Listener = (parent: Element) => void
const listeners = new Set<Listener>()

/** Calls `fn` with the parent whose children just moved; returns the stop. */
export function onLayoutMove(fn: Listener): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/** `parent`'s children just moved to new places. */
export function layoutMoved(parent: Element): void {
  for (const fn of listeners) fn(parent)
}
