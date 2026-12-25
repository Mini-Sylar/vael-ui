// `v-animate`'s live values: a getter or a ref in `animate`, followed every frame without
// re-rendering the component, exactly or on a spring. How fast each one moves is published on the
// element, so an exit that takes over carries on at that speed.
import { isRef, shallowRef, toValue, watchEffect } from 'vue'
import type { ShallowRef } from 'vue'
import { DEFAULT_SPRING, springOf } from './springNames'
import { motionSpringAt } from './styleHolder'
import { createSpring } from './useSpringValue'
import type { SpringHandle } from './useSpringValue'
import type { MotionValues, Spring, SpringName } from './types'
import { cssName, toKeyframe } from './values'
import { createVelocityTracker, publishSpeed } from './velocity'
import type { VelocityTracker } from './velocity'

interface LiveEntry {
  read: () => unknown
  /** A spring to follow it on; `true` is the app's (the nearest ConfigProvider's, else the default). */
  spring?: Spring | SpringName | true
}

const isLive = (raw: unknown) => typeof raw === 'function' || isRef(raw)

// The CSS property a value is written into, when it shares one with others.
const TURNS = ['perspective', 'rotateX', 'rotateY', 'scaleX', 'scaleY', 'scaleZ', 'skewX', 'skewY']
const shares = (key: string) =>
  key === 'x' || key === 'y' ? 'translate' : TURNS.includes(key) ? 'transform' : undefined

/** A value from `animate` that's live, and how to read it; undefined for a fixed one. */
function liveOf(raw: unknown): LiveEntry | undefined {
  if (isLive(raw)) return { read: () => toValue(raw as () => unknown) }
  if (raw && typeof raw === 'object' && 'value' in raw) {
    const { value, spring } = raw as { value: unknown; spring?: Spring | SpringName | true }
    if (isLive(value)) return { read: () => toValue(value as () => unknown), spring }
  }
  return undefined
}

/** `animate` split into the values it follows and the ones it holds. */
export function splitLive(values: Record<string, unknown> | undefined): {
  live: Record<string, LiveEntry>
  fixed: MotionValues | undefined
} {
  const live: Record<string, LiveEntry> = {}
  const fixed: Record<string, unknown> = {}
  for (const [key, raw] of Object.entries(values ?? {})) {
    const entry = liveOf(raw)
    if (entry) live[key] = entry
    else fixed[key] = raw
  }
  return {
    live,
    fixed: values && Object.keys(fixed).length ? (fixed as MotionValues) : undefined,
  }
}

interface Follower {
  readers: Record<string, LiveEntry>
  shape: string
  bump: ShallowRef<number>
  /** `keep`: its last look stays, for an element that goes with its panel's exit. */
  stop: (keep?: boolean) => void
  /** The CSS its values make now, by property name. */
  style: () => Record<string, string>
}
// A custom property (`--pull`) is only set through setProperty.
// Each element's followers of a pseudo-element's live values, by `::before` / `::after`.
const pseudoFollowers = new WeakMap<Element, Map<string, Follower>>()
const setInline = (el: HTMLElement | SVGElement, prop: string, value: string) =>
  prop.startsWith('--')
    ? el.style.setProperty(prop, value)
    : ((el.style as unknown as Record<string, string>)[prop] = value)

// `_uiLiveStyle`: read by the CSS engine (which doesn't import this) when it puts styles back.
type Following = HTMLElement & { _uiLive?: Follower; _uiLiveStyle?: () => Record<string, string> }

// A number to spring, and the unit it's written back with: `'50%'` springs 50, as `%`.
const numberOf = (value: unknown): [number, string] => {
  const [, n, unit = ''] = /^\s*(-?[\d.]+(?:e[-+]?\d+)?)([a-z%]*)\s*$/i.exec(String(value)) ?? []
  return n === undefined ? [Number.NaN, ''] : [Number(n), unit]
}

// `x` mirrors right to left. Each element's direction is checked after the tick's writes, all of
// them together and before paint: asked between two writes, it's a style pass per element.
let mirrored = new Set<() => (() => void) | undefined>()
function checkMirror(turned: () => (() => void) | undefined) {
  if (!mirrored.size)
    queueMicrotask(() => {
      const all = mirrored
      mirrored = new Set()
      for (const rewrite of [...all].map((check) => check())) rewrite?.()
    })
  mirrored.add(turned)
}

const shapeOf = (live: Record<string, LiveEntry>) =>
  JSON.stringify(Object.entries(live).map(([key, entry]) => [key, entry.spring ?? null]))

/** Vue let go of `el`: nothing is followed now, and it keeps the look it had while it leaves. */
export function leaveLive(el: HTMLElement): void {
  const at = el as Following
  at._uiLive?.stop(true)
  at._uiLive = at._uiLiveStyle = undefined
}

/**
 * Follows `live` on `el`; with none, stops following. `keep` names the keys a held look now
 * covers, which stay as they are for it to take over from. `instant`: no springs (motion off).
 */
export function followLive(
  el: HTMLElement,
  live: Record<string, LiveEntry>,
  keep: readonly string[],
  instant: () => boolean,
  /** A pseudo-element's: it has no inline style, so its values go where this writes them. */
  pseudo?: { name: string; set: (prop: string, value: string) => void },
): void {
  const at = el as Following
  const followers = pseudo ? (pseudoFollowers.get(el) ?? new Map<string, Follower>()) : undefined
  if (followers) pseudoFollowers.set(el, followers)
  const now = pseudo ? followers!.get(pseudo.name) : at._uiLive
  const setStyle = pseudo
    ? (_: unknown, prop: string, value: string) => pseudo.set(prop, value)
    : setInline
  if (now && Object.keys(live).length && now.shape === shapeOf(live)) {
    // Same values, new getters (an inline one each render): swapped without starting over.
    now.readers = live
    now.bump.value++
    return
  }
  now?.stop()
  if (pseudo) followers!.delete(pseudo.name)
  else at._uiLive = at._uiLiveStyle = undefined
  if (!Object.keys(live).length) return

  const direction = () => getComputedStyle(el).direction === 'rtl'
  let rtl = direction()
  // Checked again as values change (not each spring frame), so a later `dir` is mirrored.
  let stopped = false
  const turned = () => {
    if (stopped || direction() === rtl) return
    return () => {
      rtl = !rtl
      changed.add('x')
      write()
    }
  }
  const units = new Map<string, string>()
  const current: Record<string, unknown> = {}
  const springs = new Map<string, SpringHandle>()
  const trackers = new Map<string, VelocityTracker>()
  const written = new Set<string>()
  // Only the CSS that changed is written: something else may own the rest of the element's style
  // (a drag moving it by `translate` while a live value turns it).
  const changed = new Set<string>()
  const write = () => {
    if (!changed.size) return
    const keys = new Set(changed)
    changed.clear()
    // Values that share one property (x and y, the turns) are written together.
    for (const key of Object.keys(current))
      if (keys.has(key) || (shares(key) && [...keys].some((k) => shares(k) === shares(key))))
        keys.add(key)
    const frame = toKeyframe(
      Object.fromEntries([...keys].map((key) => [key, current[key]])) as MotionValues,
      rtl,
    ) as Record<string, unknown>
    for (const [prop, value] of Object.entries(frame)) {
      setStyle(el, prop, String(value))
      written.add(prop)
    }
    // An entrance easing the element doesn't ease these: each one shows as it comes.
    if (!pseudo && el.hasAttribute('data-ui-m'))
      for (const run of el.getAnimations())
        if (
          ((run as CSSTransition).transitionProperty ?? '').replace(/-(\w)/g, (_, c: string) =>
            c.toUpperCase(),
          ) in frame
        )
          run.cancel()
  }
  // Each number's speed, from what it was given (or where its spring put it) over time.
  const begin = (key: string, value: number) => {
    const fresh = createVelocityTracker()
    fresh.reset(value)
    trackers.set(key, fresh)
    return fresh
  }
  const note = (key: string, value: unknown) => {
    if (Object.is(current[key], value) && key in current) return
    current[key] = value
    changed.add(key)
    if (typeof value === 'number') (trackers.get(key) ?? begin(key, value)).add(value)
  }
  // The app's spring tracks a moving input (a drag), so it rings no harder than damping 0.6 there:
  // a very bouncy app spring would otherwise fling it. One you give is used as given.
  const springNow = (spring: Spring | SpringName | true | undefined): Spring => {
    if (spring !== true && spring) return springOf(spring) as Spring
    const app = springOf(motionSpringAt(el) ?? DEFAULT_SPRING) as Spring
    return { ...app, damping: Math.max(app.damping ?? 1, 0.6) }
  }
  const follower: Follower = {
    readers: live,
    shape: shapeOf(live),
    bump: shallowRef(0),
    stop: () => {},
    style: () => {
      const frame = toKeyframe(current as MotionValues, rtl) as Record<string, unknown>
      return Object.fromEntries(
        Object.entries(frame).map(([prop, value]) => [cssName(prop), String(value)]),
      )
    },
  }
  for (const [key, entry] of Object.entries(live)) {
    if (!entry.spring) continue
    const [start, unit] = numberOf(entry.read())
    units.set(key, unit)
    current[key] = unit ? start + unit : start
    changed.add(key)
    begin(key, start)
    springs.set(
      key,
      createSpring(start, { ...springNow(entry.spring), epsilon: 0.01 }, (value) => {
        note(key, units.get(key) ? value + units.get(key)! : value)
        write()
      }),
    )
  }
  const effect = watchEffect(
    () => {
      void follower.bump.value
      if ('x' in follower.readers) checkMirror(turned)
      for (const [key, entry] of Object.entries(follower.readers)) {
        const value = entry.read()
        const spring = springs.get(key)
        const [n, unit] = numberOf(value)
        // Not a number (a colour): shown as it is.
        if (!spring || Number.isNaN(n)) note(key, value)
        else {
          units.set(key, unit)
          if (instant()) spring.jump(n)
          // Read as it moves, so a change of the app's spring (a settings toggle) is followed.
          else spring.set(n, springNow(entry.spring))
        }
      }
      write()
    },
    { flush: 'sync' },
  )
  // A pseudo-element's speed isn't the element's: an exit never hands it off.
  const unpublish = pseudo
    ? () => {}
    : publishSpeed(el, () => {
        const out: Record<string, number> = {}
        for (const [key, t] of trackers)
          out[key] = springs.get(key)?.velocity ?? t.velocity() * 1000
        return out
      })
  follower.stop = (keepLook) => {
    stopped = true
    effect()
    unpublish()
    for (const spring of springs.values()) spring.destroy()
    if (keepLook) return
    // What no held look takes over goes back to the element's own style.
    const kept = new Set(Object.keys(toKeyframe(Object.fromEntries(keep.map((k) => [k, 0])))))
    for (const prop of written) if (!kept.has(prop)) setStyle(el, prop, '')
  }
  if (pseudo) followers!.set(pseudo.name, follower)
  else {
    at._uiLive = follower
    at._uiLiveStyle = follower.style
  }
}
