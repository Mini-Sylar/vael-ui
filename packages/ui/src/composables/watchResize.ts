import { getCurrentScope, onScopeDispose } from 'vue'
import type { WatchSource } from 'vue'
import { onElement } from './listen'

/** @internal A ResizeObserver on `target`, created only while it holds an element. */
export function watchResize(
  target: WatchSource<Element | null | undefined | false>,
  callback: ResizeObserverCallback,
  options?: ResizeObserverOptions,
): void {
  let observer: ResizeObserver | undefined
  onElement(target, (el) => {
    observer?.disconnect()
    observer = undefined
    if (!el || typeof ResizeObserver === 'undefined') return
    observer = new ResizeObserver(callback)
    observer.observe(el as Element, options)
  })
  if (getCurrentScope()) onScopeDispose(() => observer?.disconnect())
}
