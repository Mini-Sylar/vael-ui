import { effectScope, getCurrentScope, onScopeDispose, watch } from 'vue'
import type { WatchSource } from 'vue'

// One watcher per shared source (a provider's settings), however many components follow it.
const followers = new WeakMap<object, Set<() => void>>()

/** @internal Runs `run` whenever `source` changes, through one detached watcher per source. */
export function followShared(source: WatchSource<unknown> & object, run: () => void): void {
  let runs = followers.get(source)
  if (!runs) {
    const all = new Set<() => void>()
    followers.set(source, (runs = all))
    // Detached: it lives as long as the source, not the first component that read it.
    effectScope(true).run(() => watch(source, () => all.forEach((each) => each())))
  }
  const own = runs
  own.add(run)
  if (getCurrentScope()) onScopeDispose(() => own.delete(run))
}
