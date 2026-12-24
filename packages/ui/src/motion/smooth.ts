// Safari plays a `linear()` easing (a spring) on the page's thread: 60 frames a second at most, and
// none while the page is busy. Its own keyframes, evenly eased, play on the compositor at 120.
import type * as Kit from './smoothSpring'
import { loading } from './styleKey'

/** @internal Safari's engine, on any device. */
export const WEBKIT = typeof CSS !== 'undefined' && !!CSS.supports?.('font', '-apple-system-body')

let kit: typeof Kit | undefined
let asked: Promise<typeof Kit> | undefined
/** @internal In Safari, springs written as CSS transitions play smoothly from here on. */
export const smoothSprings = (): Promise<typeof Kit> | undefined =>
  WEBKIT ? (asked ??= loading(import('./smoothSpring')).then((k) => (kit = k))) : undefined

/** @internal In Safari: its spring on the compositor, and a move it adds drawn where it should be. */
export function smooth(run: Animation): Animation {
  if (kit) kit.smoothRun(run)
  else
    void smoothSprings()
      ?.then((k) => k.smoothRun(run))
      .catch(() => {})
  return run
}

/** @internal How far along `run` is, eased. */
export const easedProgress = (run: Animation): number => {
  const progress = run.effect?.getComputedTiming().progress ?? 1
  return kit?.eased(run, progress) ?? progress
}

/** @internal Before `els` start over from `values` while they show: Safari's leftover paint goes. */
export const wipe = (els: [el: HTMLElement | SVGElement, values: object][]): void => kit?.wipe(els)
