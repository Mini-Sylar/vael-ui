// A floating panel whose anchor element changes while it shows travels there instead of jumping:
// Popover's, and so Tour's callout between steps.
import { smooth } from '../motion/smooth'
import { onScopeDispose, watch } from 'vue'
import { prefersReducedMotion, restingRect } from './dom'
import { glideOf, timingOf } from './tourGlide'
import type { AnchorGlideContext } from './anchorGlideKey'
import { SNAP_ATTR } from '../motion/ids'

const GLIDE_ID = 'ui-anchor-glide'

/** @internal */
export function useAnchorGlide(options: {
  /** Tour's, when the panel is its callout. */
  context: AnchorGlideContext | null
  positioner: () => HTMLElement | null | undefined
  anchor: () => Element | null | undefined
  open: () => boolean
  /** `motion: false`, the instance's or a provider's. */
  off: () => boolean
  /** The instance's `motion`: its spring or duration; unset, the time follows how far it goes. */
  motion: () => unknown
  bounds: () => Element | null | undefined
  /** The content swaps inside the panel (`motion.swap`), so its size travels with it. */
  swaps?: () => boolean
}): void {
  const { context } = options
  let observer: MutationObserver | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  function stop() {
    observer?.disconnect()
    observer = undefined
    clearTimeout(timer)
  }
  // Only once placed while open: reopened on a new anchor, it starts there, not from where the
  // positioner sat unplaced.
  let placed = false
  let placeFrame: number | undefined
  watch(
    [options.open, options.anchor],
    ([isOpen, el]) => {
      if (!isOpen) {
        placed = false
        stop()
        if (placeFrame !== undefined) cancelAnimationFrame(placeFrame)
        placeFrame = undefined
        return
      }
      if (!el || placed || placeFrame !== undefined) return
      placeFrame = requestAnimationFrame(() => {
        placeFrame = undefined
        if (options.open()) placed = true
      })
    },
    { flush: 'post', immediate: true },
  )

  watch(options.anchor, (next, previous) => {
    const el = options.positioner()
    if (!el || !next || !previous || !options.open() || !placed) return
    if (options.off() || prefersReducedMotion()) return
    stop()
    // The new content's size lands at once, as a new card's would; only the place travels.
    if (!options.swaps?.())
      el.querySelector('[data-ui-size]')?.setAttribute(SNAP_ATTR, String(performance.now() + 150))
    const a = previous.getBoundingClientRect()
    const b = restingRect(next)
    const box = options.bounds()?.getBoundingClientRect()
    const { duration: ms, easing } = glideOf(
      el,
      // Tour's, on its spotlight's time; a Popover's own, else a snappy spring, as a hover card's.
      context ? context.timing.value : (timingOf(options.motion()) ?? { spring: 'snappy' }),
      Math.hypot(b.x + b.width / 2 - a.x - a.width / 2, b.y + b.height / 2 - a.y - a.height / 2),
      box ? Math.hypot(box.width, box.height) : Math.hypot(innerWidth, innerHeight),
    )
    // Where it shows now, a glide on its way included: this glide starts there.
    const start = el.getBoundingClientRect()
    let startedAt: number | null = null
    // Before the paint that would show the new spot. Placement writes again as the panel settles
    // to new content: the same glide re-aims from the same origin, on the same clock.
    observer = new MutationObserver(() => {
      const elapsed = startedAt === null ? 0 : performance.now() - startedAt
      if (elapsed >= ms) return stop()
      for (const running of el.getAnimations()) if (running.id === GLIDE_ID) running.cancel()
      startedAt ??= performance.now()
      const layout = el.getBoundingClientRect()
      const dx = start.x - layout.x
      const dy = start.y - layout.y
      if (context?.still.value || (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5)) return
      const glide = smooth(
        el.animate([{ translate: `${dx}px ${dy}px` }, { translate: '0px 0px' }], {
          duration: ms,
          easing,
        }),
      )
      glide.id = GLIDE_ID
      glide.currentTime = elapsed
    })
    observer.observe(el, { attributes: true, attributeFilter: ['style'] })
    timer = setTimeout(stop, ms + 100)
  })
  onScopeDispose(() => {
    stop()
    if (placeFrame !== undefined) cancelAnimationFrame(placeFrame)
  })
}
