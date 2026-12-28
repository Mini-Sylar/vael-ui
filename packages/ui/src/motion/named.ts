// Named `v-animate` elements on the page, for `after` and `swap`.
// Every named `v-animate` element, so `after` can wait on one that's already on the page. Held
// weakly: a page that used a name (a view swap, a row) is let go as it unmounts.
const byName = new Map<string, Set<WeakRef<Element>>>()
// Per name, the size it's next looked through at: twice what was left, so rows mounting together
// don't each walk the list.
const sweepAt = new Map<string, number>()
const refs = new WeakMap<Element, WeakRef<Element>>()
export function markNamed(el: Element, name: string): void {
  let set = byName.get(name)
  if (!set) byName.set(name, (set = new Set()))
  // Rows that came and went (filters, pages) don't grow the list for good.
  if (set.size >= (sweepAt.get(name) ?? 64))
    sweepAt.set(name, Math.max(64, namedOnPage(name).length * 2))
  let ref = refs.get(el)
  if (!ref) refs.set(el, (ref = new WeakRef(el)))
  set.add(ref)
}
// Exits still playing, by name: a newcomer with `swap: 'wait'` comes in once they're done.
const leavingByName = new Map<string, Set<Promise<unknown>>>()
export function markLeaving(name: string, done: Promise<unknown>): void {
  let set = leavingByName.get(name)
  if (!set) leavingByName.set(name, (set = new Set()))
  set.add(done)
  void done.finally(() => set.delete(done))
}
/** Once every exit under this name has played; nothing when none is playing. */
export function leavingUnder(name: string): Promise<unknown> | undefined {
  const set = leavingByName.get(name)
  return set?.size ? Promise.allSettled(set) : undefined
}

// A `layoutId` slide playing under a name: `after: 'name'` waits on it as on an entrance.
const slidingByName = new Map<string, Sliding>()
export interface Sliding {
  /** When it started (performance.now()) and how long it runs (ms), for `'name:60%'`. */
  at: number
  span: number
  done: Promise<void>
}
export function markSliding(name: string, span: number, done: Promise<void>): void {
  const entry: Sliding = { at: performance.now(), span, done }
  slidingByName.set(name, entry)
  void done.finally(() => slidingByName.get(name) === entry && slidingByName.delete(name))
}
export const slidingUnder = (name: string): Sliding | undefined => slidingByName.get(name)

/** The elements under this name still on the page. */
export function namedOnPage(name: string): Element[] {
  const set = byName.get(name)
  if (!set) return []
  const shown: Element[] = []
  for (const ref of set) {
    const el = ref.deref()
    if (el?.isConnected) shown.push(el)
    else set.delete(ref)
  }
  return shown
}
