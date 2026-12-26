// Your enter / leave hooks: whatever they return (a Promise, an Animation, a GSAP tween, motion's
// animate()) becomes something to wait for, stopped on interrupt, never waited on forever.
import type { MotionResult } from './types'
import { dev, motionWarn } from './warn'

const HOOK_CAP = 3000

/** @internal Adapts whatever a hook returns to a promise, stops it on interrupt, never waits forever. */
export async function runHook(
  name: string,
  phase: 'enter' | 'leave',
  run: () => MotionResult,
  signal: AbortSignal,
  parts: Element[],
): Promise<void> {
  // What was moving already isn't this hook's: a parent's own hook may be animating the same element.
  const still = dev?.resting(parts)
  let result: MotionResult
  try {
    result = run()
  } catch (error) {
    if (process.env.NODE_ENV !== 'production')
      motionWarn(`${name} ${phase} hook threw, so it finished at once: ${String(error)}`)
    return
  }
  // A leave ends where it went: without fill, the element would snap back for a frame before removal.
  if (phase === 'leave')
    for (const el of parts)
      for (const animation of el.getAnimations?.() ?? [])
        if (!('transitionProperty' in animation) && !('animationName' in animation)) {
          const fill = animation.effect?.getTiming().fill
          if (fill === 'none' || fill === 'auto')
            animation.effect?.updateTiming({ fill: 'forwards' })
        }
  const stoppable = result as
    | { kill?: () => void; stop?: () => void; cancel?: () => void }
    | undefined
  signal.addEventListener(
    'abort',
    () => (stoppable?.kill ?? stoppable?.stop ?? stoppable?.cancel)?.call(stoppable),
    { once: true },
  )
  // An animation's own promise rejects when it's cancelled, which is fine; a hook's says why.
  const wait = (
    typeof Animation !== 'undefined' && result instanceof Animation ? result.finished : result
  ) as { then?: (f: () => void, r: (e: unknown) => void) => unknown } | undefined
  const finished = new Promise<void>((resolve) => {
    if (typeof wait?.then === 'function')
      wait.then(
        () => resolve(),
        (error) => {
          if (process.env.NODE_ENV !== 'production' && wait === result)
            motionWarn(`${name} ${phase}: the hook's promise rejected: ${String(error)}`)
          resolve()
        },
      )
    else {
      if (still) dev?.warnUnreturned(name, phase, still)
      resolve()
    }
  })
  let timer: ReturnType<typeof setTimeout> | undefined
  const cap = new Promise<void>((resolve) => {
    timer = setTimeout(() => {
      if (process.env.NODE_ENV !== 'production')
        motionWarn(
          `${name} ${phase} didn't finish within ${HOOK_CAP / 1000}s, so it was ended. Loops belong in CSS on a child.`,
        )
      resolve()
    }, HOOK_CAP)
  })
  // Interrupted: a stopped GSAP timeline or motion animation never resolves, so stop waiting at once.
  const interrupted = new Promise<void>((resolve) =>
    signal.aborted ? resolve() : signal.addEventListener('abort', () => resolve(), { once: true }),
  )
  await Promise.race([finished, cap, interrupted])
  clearTimeout(timer)
}
