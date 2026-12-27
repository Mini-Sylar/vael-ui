// v-animate's `animate`: a look the element holds, moving from what's on screen to each new one as
// it changes (a spring by default). Keyframe arrays play once per change; `repeat` loops them; with
// `progress` they're held at that point instead (scrubbed by a swipe or a scroll).
import { createStatePlayer, lookOf } from './states'
import { scrubPseudo } from './pseudoHold'
import { createSpring } from './useSpringValue'
import { prefersReducedMotion } from '../composables/dom'
import type { ScrollSource } from './scrollSource'
import { motionOffAt } from './styleHolder'
import { easingOf } from './timing'
import type { MotionTiming, MotionValues, PseudoValues, Spring } from './types'
import { cssName, groupValues, toKeyframes } from './values'

const ON = 'animate'

// A scrubbed sequence's length: only its share matters, since it never plays.
const SCRUB_MS = 1000
// A scroll drawn by the browser runs ahead of script: keyframes moved from here show a frame late.
const canRide = typeof ScrollTimeline !== 'undefined'
// Reduced motion or `motion: false` scrubs only these: no movement, the fade and colour stay.
const MOVES = /^([xyz]|translate.*|scale.*|rotate.*|skew.*|perspective|transform|offset.*)$/
const still = (values: MotionValues) =>
  Object.fromEntries(Object.entries(values).filter(([key]) => !MOVES.test(key))) as MotionValues

// `'::before'` and `'::after'` hold a pseudo-element's own values.
function byPseudo(values: MotionValues): [string | undefined, MotionValues][] {
  const { '::before': before, '::after': after, ...own } = values as MotionValues & PseudoValues
  const out: [string | undefined, MotionValues][] = [[undefined, own]]
  if (before) out.push(['::before', before])
  if (after) out.push(['::after', after])
  return out
}

export function holdTarget(el: HTMLElement) {
  let player = createStatePlayer()
  let first = true
  // Holding a look (`update`) since the last scrub: a scrub lets it go first.
  let holding = false
  let scrubbed: Animation[] | undefined
  let stands: ReturnType<typeof scrubPseudo>[] = []
  let chase: ReturnType<typeof createSpring> | undefined
  let chaseKey = ''
  let changes = 0
  let calm = false
  // The scrubbed keyframes, and the scroll they ride on the browser's own timeline.
  let frames: { steps: Keyframe[]; composite?: CompositeOperation }[] = []
  let riding: ScrollSource | undefined
  let unride: (() => void) | undefined

  const edges = ({ from, to }: { from: number; to: number }) => ({
    rangeStart: `${from}px`,
    rangeEnd: `${to}px`,
  })
  /** The keyframes on `source`'s scroll where the browser can, else paused for `seek` to move. */
  function run(source?: ScrollSource) {
    const old = scrubbed
    const place = source?.range()
    unride?.()
    unride = undefined
    riding = place && source
    const timeline =
      place &&
      new ScrollTimeline({ source: place.scroller, axis: place.axis } as ScrollTimelineOptions)
    scrubbed = frames.map(({ steps, composite }) => {
      const made = el.animate(steps, {
        fill: 'both',
        easing: 'linear',
        composite,
        ...(place ? { timeline, ...edges(place) } : { duration: SCRUB_MS }),
      } as KeyframeAnimationOptions)
      if (!place) made.pause()
      return made
    })
    for (const before of old ?? []) before.cancel()
    if (!place) return
    unride = source!.onRange(() => {
      const now = source!.range()
      if (now?.scroller === place.scroller)
        for (const each of scrubbed ?? []) Object.assign(each, edges(now))
      else {
        run()
        seek(source!.value())
      }
    })
  }
  const seek = (at: number) => {
    if (!riding) for (const each of scrubbed ?? []) each.currentTime = at * SCRUB_MS
    for (const stand of stands) stand.seek(at)
  }
  return {
    /** The look to hold now; `changed`: it differs from the last one, so its keyframes play again. */
    /** `instant`: shown at once (motion off), as on the first update. `moved`: once it's there. */
    update(
      values: MotionValues,
      timing: MotionTiming,
      spring: Spring | undefined,
      changed = true,
      instant = false,
      moved?: () => void,
    ) {
      const opening = first && !changed
      // A loop has no resting look to show at once: it starts as the element mounts.
      const loops = groupValues(values).some(
        (group) => !!((group.timing ?? timing) as { repeat?: number }).repeat,
      )
      const report = player.update({
        flags: { [ON]: true },
        spec: { [ON]: { target: values } },
        parts: { target: el },
        timing,
        spring,
        lands: !(timing as { repeat?: number }).repeat,
        // Its first look shows at once, unless it's coming back after none (`changed`).
        instant: (opening && !loops) || instant,
        again: changed && !first ? [ON] : undefined,
      })
      first = false
      holding = true
      // From a scrub to a held look: the hold above started from what the scrub showed, so the
      // scrub can go now without a jump.
      if (scrubbed) {
        for (const run of scrubbed) run.cancel()
        scrubbed = undefined
        unride?.()
        for (const stand of stands) stand.stop()
        stands = []
        chase?.destroy()
        chase = undefined
      }
      // Its first look isn't a move; a change is, once it has played (never an endless loop).
      if (!moved || opening) return
      const change = ++changes
      const runs = report.entered.get(ON)
      if (runs === null) return
      void Promise.allSettled((runs ?? []).map((run) => run.finished)).then(() => {
        if (change === changes) moved()
      })
    },
    /** `progress`: the keyframes held at this point, 0 to 1; `rebuild` when they changed. */
    /** `scroll`: the scroll progress it was read from. */
    scrub(
      values: MotionValues,
      progress: number,
      timing: MotionTiming,
      rebuild: boolean,
      scroll?: ScrollSource,
    ) {
      // From a held look to a scrub: let the held look go, or it stays under the keyframes.
      if (holding) {
        player.dispose()
        player = createStatePlayer()
        first = true
        holding = false
        rebuild = true
      }
      const quiet = prefersReducedMotion() || motionOffAt(el)
      if (quiet !== calm) rebuild = true
      calm = quiet
      // With a spring, the keyframes follow `progress` on it (a beat behind a swipe); else at once.
      const spring = quiet ? undefined : (timing as { spring?: Spring }).spring
      const target = Math.min(1, Math.max(0, progress))
      if (rebuild || !scrubbed) {
        for (const stand of stands) stand.stop()
        stands = []
        const rtl = getComputedStyle(el).direction === 'rtl'
        // The element's keyframes, then each pseudo-element's on a stand-in (pseudoHold.ts).
        frames = byPseudo(values).flatMap(([pseudo, mine]) => {
          const stand = pseudo ? scrubPseudo(el, pseudo) : undefined
          if (stand) stands.push(stand)
          // x and y with `times` of their own share `translate`: the second adds onto the first.
          let moved = false
          return groupValues(quiet ? still(mine) : mine).flatMap((group) => {
            const own = (group.timing ?? timing) as MotionTiming & { times?: number[] }
            const made = toKeyframes(group.values, rtl, {
              easing: easingOf(el, own.easing) ?? 'linear',
              times: own.times,
            })
            if (!made) return []
            const moves = 'x' in group.values || 'y' in group.values
            const composite = moves && moved ? 'add' : undefined
            moved ||= moves
            if (!stand) return [{ steps: made, composite }]
            stand.add(made, composite)
            return []
          })
        })
      }
      // The scroll's own value, not one made from it: the browser moves the keyframes with the
      // scroll. Only a share between the ends tells them apart.
      const same = !spring && canRide && scroll?.range() && progress === scroll.value()
      const on = same && (riding === scroll || (progress > 0 && progress < 1)) ? scroll : undefined
      if (rebuild || !scrubbed || riding !== on) run(on)
      if (!spring) {
        chase?.jump(target)
        return seek(target)
      }
      // A new spring takes over where the last one is, at its speed.
      const key = JSON.stringify(spring)
      if (!chase || chaseKey !== key) {
        const from = chase ? { value: chase.value, velocity: chase.velocity } : undefined
        chase?.destroy()
        chase = createSpring(from?.value ?? target, { ...spring, epsilon: 0.0005 }, seek)
        chaseKey = key
        if (from) chase.set(target, { velocity: from.velocity })
      }
      if (rebuild) seek(chase.value)
      chase.set(target)
    },
    stop: (gone = false) => {
      // Its scrubbed look too, read before anything lets go.
      const looks = gone ? (scrubbed ?? []).map(lookOf) : []
      player.dispose(gone)
      chase?.destroy()
      unride?.()
      for (const run of scrubbed ?? []) run.cancel()
      for (const stand of stands) stand.stop()
      for (const [at, look] of looks)
        for (const key in look) at?.style.setProperty(cssName(key), look[key]!)
    },
  }
}
