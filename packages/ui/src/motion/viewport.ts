// In view, by your `viewport`: in which box, how much of it must show, the margin around the box,
// and once.
import { toValue, watch } from 'vue'
import type { Viewport } from './types'

/** Calls `seen` with whether `el` is in view, each time that changes; returns the stop. */
export function watchViewport(
  el: Element,
  viewport: () => Viewport | undefined,
  margin: string,
  seen: (inView: boolean) => void,
): () => void {
  if (typeof IntersectionObserver === 'undefined') {
    seen(true)
    return () => {}
  }
  let done = false
  let observer: IntersectionObserver | undefined
  // A `root` can come after it, or change: it's watched in the new one.
  const unwatch = watch(
    // Its own document's viewport: inside an iframe (Storybook, a test), not the top page's.
    () => toValue(viewport()?.root) ?? document,
    (root) => {
      observer?.disconnect()
      if (done) return
      const now = viewport()
      const amount = now?.amount
      const threshold = amount === 'all' ? 1 : typeof amount === 'number' ? amount : 0
      observer = new IntersectionObserver(
        ([entry]) => {
          const inView = !!entry?.isIntersecting && entry.intersectionRatio >= threshold * 0.99
          done = inView && !!now?.once
          if (done) observer!.disconnect()
          seen(inView)
        },
        { root, rootMargin: now?.margin ?? margin, threshold },
      )
      observer.observe(el)
    },
    { immediate: true },
  )
  return () => {
    unwatch()
    observer?.disconnect()
  }
}
