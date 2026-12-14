import { computed, watch } from 'vue'
import type { ComputedRef, Ref, TransitionProps } from 'vue'
import { useComponentMotion } from '../motion/useComponentMotion'
import { loadFloatingUi } from './useFloatingPosition'
import type { MotionStyle } from '../motion/types'
import type { Later } from '../motion/later'

interface SelectPanelMotionOptions {
  name: string
  key: keyof MotionStyle
  motion: () => unknown
  positioner: () => HTMLElement | null | undefined
  panel: () => HTMLElement | null | undefined
  trigger: () => Element | null | undefined
  /** Placed where it opens: hooks measure it there. */
  placed: () => boolean
  /** Holds the motion's watchers until `later` starts (the panel's first load). */
  later?: Later
}

/** The positioner's style, hidden until placed by `clip` rather than `visibility`, which every row
 *  inherits: showing a long list would restyle each one. `clip-path` is the motion's own to set. */
export function clipUntilPlaced(style: Ref<Record<string, string>>) {
  return computed(() => {
    const { visibility, ...rest } = style.value
    return visibility === 'hidden' ? { ...rest, clip: 'rect(0 0 0 0)' } : rest
  })
}

/** Resolves once floating-ui has placed it, or 150 ms after its code has loaded if it never is. */
export function whenPlaced(placed: () => boolean): Promise<void> {
  if (placed()) return Promise.resolve()
  return loadFloatingUi().then(whenPlacedNow.bind(null, placed))
}
function whenPlacedNow(placed: () => boolean): Promise<void> {
  return new Promise((resolve) => {
    if (placed()) return resolve()
    const timer = setTimeout(done, 150)
    const stop = watch(placed, (value) => value && done(), { flush: 'post' })
    function done() {
      clearTimeout(timer)
      stop()
      resolve()
    }
  })
}
/**
 * A select-style panel on the motion system, like Menu's: it opens from a touch further than it
 * closes to, scaling from the trigger via the panel's own transform-origin.
 */
export function useSelectPanelMotion(
  options: SelectPanelMotionOptions,
): ComputedRef<TransitionProps> {
  const motion = useComponentMotion({
    name: options.name,
    role: 'overlay',
    key: options.key,
    mainPart: 'panel',
    parts: () => ({ positioner: options.positioner(), panel: options.panel() }),
    root: () => options.panel(),
    motion: options.motion,
    defaults: () => ({ panel: { opacity: 0, scale: '0.97' } }),
    exitDefaults: () => ({ panel: { opacity: 0, scale: '0.99' } }),
    timing: () => ({ duration: 'var(--ui-duration-enter)', easing: 'var(--ui-ease-out)' }),
    owns: () => true,
    trigger: options.trigger,
    ready: () => whenPlaced(options.placed),
    later: options.later,
  })
  const { phase } = motion
  return computed(() => {
    const transition = motion.transition.value
    return {
      ...transition,
      css: transition.css !== false,
      onBeforeEnter: (el: Element) => {
        transition.onBeforeEnter?.(el)
        phase.value = 'entering'
      },
      onAfterEnter: () => (phase.value = 'entered'),
      onBeforeLeave: () => (phase.value = 'leaving'),
      onAfterLeave: () => (phase.value = 'left'),
    }
  })
}
