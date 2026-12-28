// Dev-only inspection, loaded by warn.ts in development only: a part fighting the motion with its
// own CSS transition, and what moved and why on the DevTools timeline.
import type { MotionStyle } from './types'
import { motionWarn } from './warn'
const checked = new WeakSet<Element>()

/**
 * A part with its own CSS transition on what the motion animates: the two fight, and its snap-back
 * transitions too. Read before the motion writes its own (an element mid-motion carries ours).
 */
export function warnOwnTransition(el: Element, animated: string[]): void {
  if (checked.has(el) || el.hasAttribute('data-ui-m')) return
  checked.add(el)
  const style = getComputedStyle(el)
  const durations = style.transitionDuration.split(',').map((d) => Number.parseFloat(d) || 0)
  const clash = style.transitionProperty
    .split(',')
    .map((p) => p.trim())
    .filter((p, i) => (p === 'all' || animated.includes(p)) && durations[i % durations.length]! > 0)
  if (clash.length)
    motionWarn(
      `<${el.tagName.toLowerCase()} class="${el.getAttribute('class') ?? ''}"> has its own CSS transition on ${clash.join(', ')}, which motion animates too: they fight. Take it out of your CSS, or set it through the motion's values.`,
    )
}

const playing = (el: Element) => el.getAnimations?.().some((a) => a.playState === 'running')
/** The parts with nothing playing on them. */
export const resting = (parts: Element[]): Element[] => parts.filter((el) => !playing(el))

/** A hook that returned nothing while its parts still move: it isn't waited on, so say how. */
export function warnUnreturned(name: string, phase: string, parts: Element[]): void {
  const warn = () =>
    motionWarn(
      `${name} ${phase}: something was still animating when the hook returned. Return the animation so ${name} waits: \`${phase}: (parts) => gsap.to(...)\`.`,
    )
  if (parts.some(playing)) warn()
  // A library that writes styles each frame (GSAP) shows no animation: its parts' inline styles
  // changing two frames running give it away. A start value written once isn't it, nor is one
  // playing by then: a list's own hook, moving its rows.
  else if (typeof requestAnimationFrame !== 'undefined') {
    const styles = () => parts.map((el) => (el as HTMLElement).style?.cssText)
    const first = styles()
    requestAnimationFrame(() => {
      const second = styles()
      requestAnimationFrame(() => {
        const third = styles()
        if (parts.some((el, i) => first[i] !== second[i] && second[i] !== third[i] && !playing(el)))
          warn()
      })
    })
  }
}

/**
 * What moved and why, readable in DevTools. The component carries `data-motion` (which layers set
 * its motion), and each open or close is a measure on the Performance panel's Timings track.
 */
export function traceMotion(
  o: { name: string; role: keyof MotionStyle; key: keyof MotionStyle; motion: () => unknown },
  style: { value: MotionStyle | undefined } | undefined,
  host: { root: () => Element | null | undefined; phase: { value: string } },
  engine: { value: string },
): (now: string) => void {
  let start = 0
  const layers = () => {
    const own = o.motion()
    const shared = style?.value
    return [
      'built-in',
      shared?.[o.role] && `style ${String(o.role)}`,
      shared?.[o.key] && o.key !== o.role && `style ${String(o.key)}`,
      typeof own === 'object' && own && `yours: ${Object.keys(own).join(', ')}`,
      own === false && 'off',
    ]
      .filter(Boolean)
      .join(', ')
  }
  return (now) => {
    host.root()?.setAttribute('data-motion', `${o.name} · ${layers()}`)
    if (now === 'entering' || now === 'leaving') {
      start = performance.now()
      return
    }
    if (!start) return
    const label = `vael-ui · ${o.name} ${now === 'entered' ? 'open' : 'close'}`
    // The latest only: kept, they pile up over a session (a recording still sees every one).
    performance.clearMeasures(label)
    performance.measure(label, {
      start,
      end: performance.now(),
      detail: { layers: layers(), engine: engine.value, phase: host.phase.value },
    })
    start = 0
  }
}
