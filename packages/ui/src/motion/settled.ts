import { whenIdle } from './timing'
import { isLoading, whenLoaded } from './styleKey'

/**
 * Resolves once nothing vael-ui started is animating: in tests, open, `await settled()`, assert.
 * Given an element, it waits only for what's animating on it and inside it, such as a field's
 * invalid shake before you clear it: `await settled(otp.value?.el)`. Nothing playing there (reduced
 * motion, `motion="false"`, or no element) resolves at once; endless loops aren't waited for.
 */
export function settled(scope?: Element | null): Promise<void> {
  // oxlint-disable-next-line prefer-rest-params
  return arguments.length ? settledOn(scope) : settledAll()
}

// Motion code still loading (a first animate()) starts its work once in: wait for it, then for that.
async function settledAll(): Promise<void> {
  await whenIdle()
  while (isLoading()) {
    await whenLoaded()
    await whenIdle()
  }
  // What the CSS engine plays (an opening, an entrance) isn't tracked: it marks the element instead.
  if (typeof document === 'undefined') return
  const running = [...document.querySelectorAll('[data-ui-m]')].flatMap((el) =>
    el.getAnimations().filter((animation) => animation.playState === 'running' && ends(animation)),
  )
  if (!running.length) return
  await Promise.allSettled(running.map((animation) => animation.finished))
  return settledAll()
}

// One held at a point (`progress`) or riding the scroll never finishes.
const ends = (animation: Animation) =>
  animation.playState !== 'paused' &&
  animation.effect?.getComputedTiming().iterations !== Infinity &&
  !(animation.timeline && !(animation.timeline instanceof DocumentTimeline))

const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))
// A frame first: it runs after Vue's flush, so a change the caller just made has started, or its
// motion code has started loading; then that code, and a frame for what it plays to start.
async function settledOn(scope: Element | null | undefined): Promise<void> {
  if (!scope) return
  await frame()
  await whenLoaded()
  await frame()
  const running = scope.getAnimations({ subtree: true }).filter(ends)
  await Promise.allSettled(running.map((animation) => animation.finished))
}
