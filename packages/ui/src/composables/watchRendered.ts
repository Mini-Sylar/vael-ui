import { getCurrentInstance, onBeforeUpdate, onUpdated, watch } from 'vue'

/**
 * @internal `watch(source, run)` for a source the component's own template reads. A vdom component
 * re-renders on each change of it, so the check runs with that update (before the DOM changes, or
 * after with `flush: 'post'`) and no watcher is kept. Vapor and code outside a component keep the
 * watcher. Never for a source the template doesn't read: its change wouldn't be seen.
 */
export function watchRendered<T>(
  source: () => T,
  run: (now: T, was: T | undefined) => void,
  options: { immediate?: boolean; flush?: 'pre' | 'post' } = {},
): () => void {
  if (!getCurrentInstance()) return watch(source, run, options)
  let last = source()
  let stopped = false
  if (options.immediate) run(last, undefined)
  const check = () => {
    if (stopped) return
    const now = source()
    if (Object.is(now, last)) return
    const was = last
    last = now
    run(now, was)
  }
  if (options.flush === 'post') onUpdated(check)
  else onBeforeUpdate(check)
  return () => (stopped = true)
}
