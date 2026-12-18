// A translate-positioned indicator's glide, run as its own animation with its CSS transition's
// timing. Each move starts from where it shows on this frame, on that frame's clock: a restarted
// transition starts when Safari's main thread gets to it, behind where it is at 60fps.

// Stands in for `translate` in the transition list while a glide moves it: a custom property never
// transitions, and every other slot keeps its timing.
const GLIDING = '--ui-gliding'
const seconds = (time: string) => Number.parseFloat(time) / (time.endsWith('ms') ? 1000 : 1)

/** @internal */
export interface IndicatorGlide {
  /** A move to `target`: its start when it glides (`smooth`), else it stops where it is. */
  to: (el: HTMLElement, target: string, smooth: boolean) => (() => void) | undefined
  stop: () => void
}

/** @internal */
export function createGlide(): IndicatorGlide {
  let run: Animation | undefined
  let on: HTMLElement | undefined
  let property: string | undefined
  function stop() {
    run?.cancel()
    run = undefined
    if (on && on.style.transitionProperty === property) on.style.transitionProperty = ''
    on = undefined
  }
  /** Reads where it shows now; the returned start goes with the move's own writes. */
  function prepare(el: HTMLElement, target: string): (() => void) | undefined {
    if (typeof el.animate !== 'function') return
    const css = getComputedStyle(el)
    const properties = css.transitionProperty.split(',').map((name) => name.trim())
    let slot = properties.indexOf('translate')
    if (slot < 0 && el === on) slot = properties.indexOf(GLIDING)
    if (slot < 0) return
    // Where it shows on this frame, the glide under way included.
    const from = css.translate
    properties[slot] = GLIDING
    const list = properties.join(', ')
    return () => {
      if (on && on !== el) stop()
      run?.cancel()
      // Its translate stops transitioning before the new one lands, so this animation moves it.
      el.style.transitionProperty = list
      on = el
      property = list
      // Read with this move's own writes in: an earlier `0ms` (an appearance) is gone by now.
      const at = (values: string) => {
        const each = values.split(/,(?![^(]*\))/).map((value) => value.trim())
        return each[slot % each.length]!
      }
      const duration = seconds(at(css.transitionDuration)) * 1000
      if (!(duration > 0)) return stop()
      const next = el.animate(
        { translate: [from, target] },
        {
          duration,
          delay: seconds(at(css.transitionDelay)) * 1000,
          easing: at(css.transitionTimingFunction),
        },
      )
      next.startTime = document.timeline.currentTime
      run = next
      next.finished.then(
        () => run === next && stop(),
        () => {},
      )
    }
  }
  return {
    to: (el, target, smooth) => (smooth && prepare(el, target)) || void stop(),
    stop,
  }
}
