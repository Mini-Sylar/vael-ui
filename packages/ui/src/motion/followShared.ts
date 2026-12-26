import { effectScope, getCurrentScope, onScopeDispose, watch } from 'vue'
import type { WatchSource } from 'vue'

// One watcher per shared source (a provider's settings), however many components follow it.
const followers = new WeakMap<object, { all: Set<() => void>; stop: () => void }>()

// Detached: it outlives the component that asked first.
function follow(source: WatchSource<unknown> & object) {
  const all = new Set<() => void>()
  const scope = effectScope(true)
  scope.run(() => watch(source, () => all.forEach((each) => each())))
  const runs = { all, stop: () => scope.stop() }
  followers.set(source, runs)
  return runs
}

/** @internal Runs `run` whenever `source` changes, through one detached watcher per source. */
export function followShared(source: WatchSource<unknown> & object, run: () => void): void {
  const runs = followers.get(source) ?? follow(source)
  runs.all.add(run)
  if (!getCurrentScope()) return
  onScopeDispose(() => {
    runs.all.delete(run)
    // The last one gone: a nested provider's settings follow its parent's, so a watcher left
    // running would keep the provider and its page alive.
    if (runs.all.size) return
    runs.stop()
    followers.delete(source)
  })
}
