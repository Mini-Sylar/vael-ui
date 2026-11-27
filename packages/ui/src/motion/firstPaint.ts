// v-animate on the server: an element's first appearance as CSS, so it plays with the first paint
// and no script (plan 008 §15). The same on server and client: no measuring, no randomness.
import { springEasing } from './springEasing'
import { DEFAULT_SPRING } from './springNames'
import type { Spring, TargetMotion } from './types'
import { cssDuration, cssEasing } from './ease'

const px = (v: unknown) => (typeof v === 'number' ? `${v}px` : String(v))
const plain = (raw: unknown): unknown =>
  raw && typeof raw === 'object' && 'value' in raw ? (raw as { value: unknown }).value : raw
// A value timed on its own: CSS has one timing for the whole first paint, so it can't say this.
const timedOwn = (raw: unknown) =>
  !!raw &&
  typeof raw === 'object' &&
  'value' in raw &&
  ['spring', 'duration', 'easing', 'delay'].some((key) => key in raw)

/**
 * The attributes that play `motion.initial` from CSS, or nothing when CSS can't say it (values
 * of their own timing, keyframes, steps, `when: 'visible'`, a `layoutId`): then it just shows.
 */
export function firstPaint(motion: TargetMotion): Record<string, unknown> | undefined {
  if (motion.when === 'visible' || motion.layoutId || motion.steps || motion.after) return undefined
  const initial =
    typeof motion.initial === 'function'
      ? motion.initial({ direction: 0, index: 0, count: 1 })
      : motion.initial
  if (!initial) return undefined
  const vars: Record<string, string> = {}
  for (const [key, raw] of Object.entries(initial)) {
    const value = plain(raw)
    if (Array.isArray(value) || value === undefined || timedOwn(raw)) return undefined
    if (key === 'opacity') vars['--ui-appear-opacity'] = String(value)
    else if (key === 'scale') vars['--ui-appear-scale'] = String(value)
    else if (key === 'blur') vars['--ui-appear-filter'] = `blur(${px(value)})`
    else if (key === 'filter') vars['--ui-appear-filter'] = String(value)
    else if (key !== 'x' && key !== 'y') return undefined
  }
  if ('x' in initial || 'y' in initial) {
    const x = plain(initial.x) ?? 0
    const y = px(plain(initial.y) ?? 0)
    vars['--ui-appear-translate'] = `${px(x)} ${y}`
    // Right to left, a number on x runs the other way, as it does in the browser.
    if (typeof x === 'number' && x) vars['--ui-appear-translate-rtl'] = `${px(-x)} ${y}`
  }
  const timed = motion.duration !== undefined || motion.easing !== undefined
  const { duration, easing } = timed
    ? {
        duration:
          typeof motion.duration === 'number'
            ? `${motion.duration}ms`
            : cssDuration(motion.duration ?? 'enter'),
        easing: cssEasing(motion.easing ?? 'out'),
      }
    : motion.spring
      ? (({ duration, easing }) => ({ duration: `${Math.round(duration)}ms`, easing }))(
          springEasing(motion.spring as Spring),
        )
      : // The app's spring: ConfigProvider sets these tokens from its own, in its scope.
        (({ duration, easing }) => ({
          duration: `var(--ui-duration-spring, ${Math.round(duration)}ms)`,
          easing: `var(--ui-ease-spring, ${easing})`,
        }))(springEasing(DEFAULT_SPRING))
  // A stagger by number reads the element's own `--i` (set it with v-for's index).
  const stagger =
    typeof motion.stagger === 'number'
      ? ` + var(--i, 0) * ${motion.stagger}s`
      : motion.stagger === true
        ? ' + var(--i, 0) * var(--ui-duration-stagger, 40ms)'
        : ''
  const delay = `calc(${motion.delay ?? 0}s${stagger})`
  return {
    'data-ui-appear': '',
    // Its starting look is in its style: hydration must not call that a mismatch.
    'data-allow-mismatch': 'style',
    style: { ...vars, animation: `ui-appear ${duration} ${easing} ${delay} both` },
  }
}

/** On the server, for an entrance CSS can't play (or a named one): it shows as it is, and the
 * client doesn't play it again once hydrated. */
export const SHOWN_ON_SERVER = { 'data-ui-ssr': '' }

/** On the client, once hydrated: it lets the first-paint animation finish, then drops it. */
export function handOver(el: HTMLElement): boolean {
  if (el.hasAttribute('data-ui-ssr')) {
    el.removeAttribute('data-ui-ssr')
    return true
  }
  if (!el.hasAttribute('data-ui-appear')) return false
  const done = () => {
    el.removeAttribute('data-ui-appear')
    el.removeAttribute('data-allow-mismatch')
    for (const name of Array.from(el.style))
      if (name.startsWith('--ui-appear-') || name.startsWith('animation'))
        el.style.removeProperty(name)
  }
  const running = el
    .getAnimations()
    .filter((a) => (a as CSSAnimation).animationName?.startsWith('ui-appear'))
  if (!running.length) done()
  else void Promise.allSettled(running.map((a) => a.finished)).then(done)
  return true
}
