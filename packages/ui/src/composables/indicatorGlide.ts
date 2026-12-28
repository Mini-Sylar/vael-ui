// A translate-positioned indicator's glide, run as its own animation with its CSS transition's
// timing. Each move starts from where it shows on this frame, on that frame's clock: a restarted
// transition starts when Safari's main thread gets to it, behind where it is at 60fps.

import { nextTick } from 'vue'
import { SHOWN_IN } from '../motion/smooth'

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
  let restore: (() => void) | undefined
  function stop() {
    restore?.()
    run?.cancel()
    run = undefined
    if (on && on.style.transitionProperty === property) on.style.transitionProperty = ''
    on = undefined
  }
  /** Its own translate stays where the move starts for its first frames, after the move's writes:
   * Safari can draw it for one frame before the animation, which showed it at its target. */
  function hold(el: HTMLElement, now: string, target: string) {
    let frames = 3
    // A newer move takes its place, with a target of its own.
    const back = () => {
      restore = undefined
      if (el.style.translate === now) el.style.translate = target
    }
    restore = back
    const wait = () => {
      if (restore !== back) return
      if (frames--) requestAnimationFrame(wait)
      else back()
    }
    void nextTick(() => {
      if (restore !== back) return
      el.style.translate = now
      now = el.style.translate
      wait()
    })
  }
  /** Reads where it shows now; the returned start goes with the move's own writes. */
  function prepare(el: HTMLElement, target: string): (() => void) | undefined {
    if (typeof el.animate !== 'function') return
    const css = getComputedStyle(el)
    const properties = css.transitionProperty.split(',').map((name) => name.trim())
    let slot = properties.indexOf('translate')
    if (slot < 0 && el === on) slot = properties.indexOf(GLIDING)
    if (slot < 0) return
    // Where it shows on this frame, the glide under way included, and where it is by the time this
    // move is on screen (that glide is replaced below).
    const now = css.translate
    if (SHOWN_IN && run && el === on && run.playState === 'running')
      run.currentTime = Number(run.currentTime) + SHOWN_IN
    const from = SHOWN_IN ? css.translate : now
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
      const easing = at(css.transitionTimingFunction)
      const whole = duration + SHOWN_IN
      const next = el.animate(
        [
          ...(SHOWN_IN ? [{ translate: now }] : []),
          { translate: from, easing, offset: SHOWN_IN / whole },
          { translate: target },
        ],
        { duration: whole, delay: seconds(at(css.transitionDelay)) * 1000 },
      )
      next.startTime = document.timeline.currentTime
      hold(el, now, target)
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
