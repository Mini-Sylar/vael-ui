// Setup a component holds back until it's needed (a closed panel's watchers): composables add their
// part, and `start()` runs it all in the scope each was added from. Added after the start, it runs
// at once.
import { getCurrentScope } from 'vue'

/** @internal */
export interface Later {
  add: (run: () => void) => void
  start: () => void
}

/** @internal Collects setup to run on `start()`. */
export function createLater(): Later {
  let queue: (() => void)[] | undefined = []
  return {
    add(run) {
      const scope = getCurrentScope()
      const inScope = () => (scope ? scope.run(run) : run())
      if (queue) queue.push(inScope)
      else inScope()
    },
    start() {
      const runs = queue
      queue = undefined
      runs?.forEach((run) => run())
    },
  }
}

/** Runs `run` now, or on `later`'s start. */
export const runOrLater = (later: Later | undefined, run: () => void): void =>
  later ? later.add(run) : run()
