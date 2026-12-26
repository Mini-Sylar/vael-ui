// Inside an open overlay: `swap` (one view leaves, the next comes in) and `resize` (the panel eases
// to its content's new height). Web Animations from what's on screen; loaded on first use.
import { smooth } from './smooth'
import { onScopeDispose, watch } from 'vue'
import type { ComputedRef, ShallowRef } from 'vue'
import { getFocusable, pageHidden, prefersReducedMotion } from '../composables/dom'
import { springOf } from './springNames'
import type { ResolvedMotion } from './context'
import { isTimed, ownTiming, valuesAt } from './playable'
import { presenceFor } from './presence'
import { resolveTiming, track } from './timing'
import type { MotionPhase, MotionTiming, MotionValues, Spring, TargetMotion } from './types'
import { appear } from './useComponentMotion'
import { followSize } from './size'
import type { FollowSize } from './size'
import { groupValues, reducePresence, toKeyframe } from './values'

// A view with no look of its own: a quiet cross-fade, softened (transitions-polish: swap, 2px blur).
const QUIET: MotionValues = { opacity: 0, blur: 2 }
const WAIT_EXIT = 150

/** @internal What a swap needs from the component. */
export interface SwapHost {
  resolved: ComputedRef<ResolvedMotion>
  /** Where the views' `v-animate` registrations live. */
  root: () => Element | null | undefined
  /** The views are this part of the component: its values give their look. */
  part?: string
  /** This swap's own mode (a label waits while its grid cross-fades). */
  swap?: 'sync' | 'wait'
  /** The view that left with the focus in it. */
  focused?: Element
}

/** The look an element asked for under `v-animate`, or the quiet default. */
function look(el: Element, host: SwapHost, field: 'initial' | 'exit') {
  const root = host.root()
  const entry = root
    ? presenceFor(root)
        .entries()
        .find((e) => e.el === el)
    : undefined
  const motion = typeof entry?.motion === 'object' ? (entry.motion as TargetMotion) : undefined
  const m = host.resolved.value
  const part = host.part
  const values =
    valuesAt(motion?.[field] ?? (part ? m[field][part] : undefined), {
      direction: m.direction,
      index: 0,
      count: 1,
    }) ?? QUIET
  return {
    values: prefersReducedMotion() ? reducePresence(values) : values,
    timing: ownTiming(motion)
      ? (motion as MotionTiming)
      : ((part ? m.partTiming[part] : undefined) ?? m.timing),
    spring: m.spring,
  }
}

/** Focus that left with the old view would land on the page. The new view's `[autofocus]` takes it,
 * else the panel, else (a panel that can't) the view's first control. */
function passFocus(el: Element, host: SwapHost): void {
  const { focused } = host
  host.focused = undefined
  const now = document.activeElement
  // Your own code may have placed it already.
  if (!focused || (now !== document.body && !focused.contains(now))) return
  const panel = el.closest<HTMLElement>('[tabindex]')
  const next =
    el.querySelector<HTMLElement>('[autofocus]') ??
    (host.root()?.contains(panel) ? panel : getFocusable(el as HTMLElement)[0])
  next?.focus({ preventScroll: true })
}

/**
 * The new view comes in from its `initial`, as any late arrival does: whichever of the two starts
 * it first plays it, the other finds it already shown.
 */
export function swapIn(el: Element, done: () => void, host: SwapHost): void {
  passFocus(el, host)
  if (host.resolved.value.off || !(el instanceof HTMLElement || el instanceof SVGElement))
    return done()
  const { values, timing, spring } = look(el, host, 'initial')
  void appear(el as HTMLElement, values, timing, spring).then(done, done)
}

/** The old view leaves to its `exit` (cross-fading, it has already stepped out of the flow). */
export function swapOut(el: Element, done: () => void, host: SwapHost): void {
  // A part of a component (a calendar's grid) looks after its own.
  if (!host.part && el.contains(document.activeElement)) host.focused = el
  if (host.resolved.value.off || pageHidden()) return done()
  const { values, timing, spring } = look(el, host, 'exit')
  const rtl = getComputedStyle(el).direction === 'rtl'
  // One after the other, the old view holds up the new: it gets out of the way (a text swap's 150ms).
  const cap = (host.swap ?? host.resolved.value.swap) === 'wait' ? WAIT_EXIT : Infinity
  // A value with its own timing leaves on it, and holds its end until the last one is done.
  let moved = false
  const runs = groupValues(values).map((group) => {
    const moves = 'x' in group.values || 'y' in group.values
    const frame = toKeyframe(group.values, rtl, moves && moved ? 'transform' : 'translate')
    moved ||= moves
    const { duration, easing } = resolveTiming(el, group.timing ?? timing, spring)
    const delay = Math.min(group.delay * 1000, cap)
    return smooth(
      el.animate([{ ...frame, offset: 1 }], {
        duration: Object.keys(frame).length ? Math.min(duration, cap - delay) : 0,
        easing,
        delay,
        fill: 'forwards',
      }),
    )
  })
  const over = () => {
    done()
    // Gone now. One that's only hidden (`v-show`) comes back as itself, not faded.
    for (const run of runs) run.cancel()
  }
  void track(Promise.all(runs.map((run) => run.finished)).then(over, over))
}

/**
 * @internal Run in the component's scope: while it's open, the panel eases to its content's new
 * height (`followSize`, as `v-animate.size` does), on the main part's timing.
 */
export function attachResize(
  host: SwapHost,
  panel: () => HTMLElement | null | undefined,
  phase: ShallowRef<MotionPhase>,
): void {
  let follow: FollowSize | undefined
  let followed: HTMLElement | undefined
  let frame = 0
  const stop = () => {
    cancelAnimationFrame(frame)
    follow?.stop()
    follow = followed = undefined
  }
  // From the start of its entrance (content can arrive mid-open), one follower per panel: each
  // opening may bring a new one (a `v-if` overlay renders it afresh).
  watch(
    phase,
    (now) => {
      const el = panel()
      const m = host.resolved.value
      const open = now === 'entered' || (now === 'entering' && !sizesItself(m))
      if (open && el && el === followed) return
      stop()
      if (open && el && !m.off) {
        followed = el
        // From its first frame: nothing before it has a size to ease from.
        frame = requestAnimationFrame(() => {
          if (followed === el) follow = followSize(el, () => calm(mainTiming(m)))
        })
      }
    },
    { immediate: true, flush: 'post' },
  )
  onScopeDispose(stop)
}

/** Its entrance moves its own size: the follower waits for it to end, or the two would fight. */
const sizesItself = (m: ResolvedMotion) =>
  Object.keys(m.initial.panel ?? {}).some((key) => /height|width|size/i.test(key))

/** A height change isn't an entrance: the same spring, without the bounce. */
const calm = (t: MotionTiming): MotionTiming =>
  t.spring ? { spring: { damping: 1, response: springOf(t.spring as Spring).response } } : t

/** The main part's timing: its own if your values set one, else the component's. */
function mainTiming(m: ResolvedMotion): MotionTiming {
  for (const raw of Object.values(m.initial.panel ?? {}))
    if (isTimed(raw) && ownTiming(raw as MotionTiming)) return raw as MotionTiming
  return m.timing
}
