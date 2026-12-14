import { onBeforeUnmount, onMounted, shallowRef } from 'vue'
import type { Ref } from 'vue'

/**
 * Reveals a section once as it scrolls into view. It only arms (hides) when it starts below the
 * fold, so server HTML, no-JS visitors and a section already on screen never see it hidden.
 */
export function useReveal(el: Ref<HTMLElement | null>) {
  const reveal = shallowRef<'none' | 'armed' | 'shown'>('none')
  let observer: IntersectionObserver | undefined
  onMounted(() => {
    const node = el.value
    if (!node || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    if (node.getBoundingClientRect().top < window.innerHeight) return
    reveal.value = 'armed'
    observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return
        reveal.value = 'shown'
        observer?.disconnect()
      },
      { threshold: 0.12 },
    )
    observer.observe(node)
  })
  onBeforeUnmount(() => observer?.disconnect())
  return reveal
}
