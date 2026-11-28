import { watch } from 'vue'
import type { WatchSource } from 'vue'

/** @internal A ResizeObserver on `target`, created only while it holds an element. */
export function watchResize(
  target: WatchSource<Element | null | undefined | false>,
  callback: ResizeObserverCallback,
  options?: ResizeObserverOptions,
): void {
  watch(
    target,
    (el, _, onCleanup) => {
      if (!el || typeof ResizeObserver === 'undefined') return
      const observer = new ResizeObserver(callback)
      observer.observe(el, options)
      onCleanup(() => observer.disconnect())
    },
    { immediate: true, flush: 'post' },
  )
}
