// A spring as CSS that plays with no script of ours: first paints, and ConfigProvider's tokens.
import { springEasing, springOf } from './springEasing'
import type { SpringName } from './springEasing'
import type { Spring as IndicatorSpring } from './types'

// Springs with no bounce to speak of, by damping: a plain curve within 1.5% all the way, and its
// length in ms per second of `response`, which keeps the shape the same at any speed.
const CALM: Record<number, [easing: string, length: number]> = {
  1: ['cubic-bezier(0.22, 0.22, 0.11, 1.07)', 1288],
  0.9: ['cubic-bezier(0.22, 0.11, 0.21, 1.05)', 953],
}
/**
 * @internal For motion that plays before any script (a server-rendered entrance): Safari holds a
 * `linear()` still while the page hydrates, and a plain curve moves on. A bouncy one stays exact.
 */
export function firstPaintEasing(named: IndicatorSpring | SpringName): {
  easing: string
  duration: number
} {
  const spring = springOf(named)
  const calm = CALM[spring.damping ?? 1]
  return calm
    ? { easing: calm[0], duration: Math.round(calm[1] * (spring.response ?? 0.32)) }
    : springEasing(spring)
}

/** @internal The motion tokens that put drawers, toasts and numbers on one spring. Crossfades keep their own timing. */
export function springTokens(spring: IndicatorSpring): Record<`--ui-${string}`, string> {
  const compiled = springEasing(spring)
  const tokens: Record<`--ui-${string}`, string> = {}
  // Each easing, then its duration; `pop` keeps its own duration.
  for (const name of ['drawer', 'toast', 'pop', 'number', 'spring']) {
    const { easing, duration } = name === 'spring' ? firstPaintEasing(spring) : compiled
    tokens[`--ui-ease-${name}`] = easing
    if (name !== 'pop') tokens[`--ui-duration-${name}`] = `${duration}ms`
  }
  return tokens
}
