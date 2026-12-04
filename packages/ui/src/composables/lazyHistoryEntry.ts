import { toValue } from 'vue'
import type { MaybeRefOrGetter } from 'vue'

type HistoryModule = typeof import('./useHistoryEntry')
type HistoryEntry = ReturnType<HistoryModule['useHistoryEntry']>

let loaded: HistoryModule | undefined
let request: Promise<unknown> | undefined
// Pushes asked for before the module arrived, replayed in the order asked.
let queued: Array<() => void> = []
const load = () =>
  (request ??= import('./useHistoryEntry').then((module) => {
    loaded = module
    const pushes = queued
    queued = []
    for (const push of pushes) push()
  }))

/** @internal `useHistoryEntry`, fetched only once a panel turns it on; an early push waits for it. */
export function useLazyHistoryEntry(
  enabled: MaybeRefOrGetter<boolean | undefined>,
  onBack: () => void,
): HistoryEntry {
  let real: HistoryEntry | undefined
  let waiting: (() => void) | undefined
  const entry = () => (real ??= loaded!.useHistoryEntry(enabled, onBack))
  // On at setup: fetched now, so it is there by the first open.
  if (typeof window !== 'undefined' && toValue(enabled)) void load()
  return {
    push() {
      if (loaded) return entry().push()
      if (!toValue(enabled) || typeof history === 'undefined') return
      const push = (waiting = () => {
        waiting = undefined
        entry().push()
      })
      queued.push(push)
      void load()
    },
    pop(closedItself) {
      // Never pushed: nothing to take back.
      if (waiting) {
        queued = queued.filter((push) => push !== waiting)
        waiting = undefined
        return
      }
      real?.pop(closedItself)
    },
  }
}
