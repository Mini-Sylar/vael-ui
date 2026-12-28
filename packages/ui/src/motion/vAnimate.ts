// v-animate:name="value": marks an element for the nearest component's motion, from the template.
import './appear.css'
import './timing.css'
import * as vue from 'vue'
import { inject, isVNode, onScopeDispose, shallowRef, watch, watchPostEffect } from 'vue'
import type {
  ComponentInternalInstance,
  DirectiveBinding,
  ObjectDirective,
  ShallowRef,
  VNode,
} from 'vue'
import { findPresence } from './presence'
import { markLeaving, markNamed } from './named'
import {
  arriveLayout,
  exitFrom,
  followLayout,
  leaveInPlace,
  notePaintedSiblings,
  placeOnLeave,
  readLeaving,
  rememberLayout,
  unwatchPaintedBox,
  watchLeaving,
  watchPaintedBox,
} from './layout'
import type { LeavingPlace } from './layout'
import { followSize } from './size'
import { SHOWN_ON_SERVER, firstPaint, handOver } from './firstPaint'
import { ownTiming, valuesAt } from './playable'
import { queueAppearance, scrolling, seen, unwatchView } from './appearance'
import type {
  AnimateDirectiveValue,
  AnimateModifier,
  AnimateStates,
  MotionStyle,
  MotionTiming,
  MotionValues,
  PseudoValues,
  Spring,
  TargetMotion,
} from './types'
import { motionWarn } from './warn'
import { holdAround, motionOffAt, motionSpringAt, motionStyleAt } from './styleHolder'
import { motionStyleKey } from './context'
import { prefersReducedMotion } from '../composables/dom'
import { cssName, isTimed, plain, preparePath, toKeyframe } from './values'
import { followLive, leaveLive, splitLive } from './live'
import { readScroll } from './scrollSource'
import type { ScrollSource } from './scrollSource'
import { SPRINGS, springOf } from './springNames'
import type { SpringName } from './springNames'
import { BUILTIN_PRESETS } from './presets'
import { armEnter, entered, entranceArmed, left, onceEntered } from './finish'
import { loading, motionSettingsKey } from './styleKey'
// `animate`'s player, loaded on first use, then kept so later elements start on it at once.
let animateTarget: typeof import('./animateTarget') | undefined
const loadAnimateTarget = () =>
  loading(import('./animateTarget')).then((module) => (animateTarget = module))

type Marked = HTMLElement & {
  _uiAnimateLeave?: () => void
  _uiSizeStop?: () => void
  _uiLayoutStop?: () => void
  _uiAnimateValue?: AnimateDirectiveValue
  _uiAppeared?: boolean
  _uiLeavingPlace?: LeavingPlace
  _uiTarget?: ReturnType<typeof import('./animateTarget').holdTarget>
  _uiTargetKey?: string
  _uiTargetReplay?: unknown
  /** It has held a look: one coming back after none animates in. */
  _uiHeld?: boolean
  /** What the look written at mount covered, put back once its player holds it. */
  _uiShown?: [string, string][]
  /** Mounted with its component's first render: `appear: 'later'` skips its entrance. */
  _uiFirstRender?: boolean
  /** `appear: 'once'`: whether this element is in the one entrance its name plays. */
  _uiOnce?: boolean
  /** Watching `v-show` hide and show it. */
  _uiShownStop?: () => void
  /** A `progress` getter followed outside render, and how to stop following it. */
  _uiProgressStop?: () => void
  /** `states`: what it holds while hovered, pressed or focused, and how to stop listening. */
  _uiStates?: ShallowRef<AnimateStates | undefined>
  /** The component it belongs to, noted while it's in the page. */
  _uiPresence?: ReturnType<typeof findPresence>
  _uiStatesStop?: () => void
}

// The value when it's an object (not a preset name).
const objectOf = (value: AnimateDirectiveValue | undefined) =>
  typeof value === 'object' ? value : undefined

/** `states`: hover, press and focus on this element, played as a component's (loaded when used). */
function followStates(el: Marked, value: AnimateDirectiveValue | undefined) {
  const states = objectOf(value)?.states
  if (el._uiStates) el._uiStates.value = states
  if (!states || el._uiStates) return
  const held = (el._uiStates = shallowRef(states))
  // Its own entrance first: a state's look (`inView`'s opacity) would otherwise play over the
  // entrance's start, and it would fade in where it is, then slide.
  const begin = () =>
    void loading(import('./states')).then((module) => {
      if (!el.isConnected || el._uiStates !== held) return
      el._uiStatesStop = module.holdElementStates(
        el,
        () => held.value,
        () => timingOf(el._uiAnimateValue) ?? {},
        () => motionSpringAt(el),
        () => objectOf(el._uiAnimateValue)?.viewport,
      )
    })
  onceEntered(el, begin)
}

// A pseudo-element's live values (`'::after': { x: () => drag.x }`): written into the rule that holds
// its look (pseudoHold.ts), loaded with the first one. Returns the look without them.
const PSEUDOS = { '::before': '::before', '::after': '::after' } as const
let pseudoKit: typeof import('./pseudoHold') | undefined
function followPseudoLive(
  el: Marked,
  animate: MotionValues | undefined,
  instant: () => boolean,
): MotionValues | undefined {
  let out = animate
  for (const [key, name] of Object.entries(PSEUDOS) as [keyof typeof PSEUDOS, string][]) {
    const raw = (animate as PseudoValues | undefined)?.[key] as Record<string, unknown> | undefined
    const { live, fixed } = splitLive(raw)
    const follow = (kit: typeof import('./pseudoHold')) =>
      followLive(el, live, Object.keys(fixed ?? {}), instant, {
        name,
        set: (prop, value) =>
          value ? kit.holdPseudo(el, name, { [prop]: value }) : kit.releasePseudo(el, name, [prop]),
      })
    if (pseudoKit) follow(pseudoKit)
    else if (Object.keys(live).length)
      void import('./pseudoHold').then((kit) => {
        pseudoKit = kit
        if (el._uiAnimateValue === undefined || !el.isConnected) return
        follow(kit)
      })
    if (raw && Object.keys(live).length) {
      out = { ...out } as MotionValues & PseudoValues
      if (fixed) (out as PseudoValues)[key] = fixed
      else delete (out as PseudoValues)[key]
    }
  }
  return out && Object.keys(out).length ? out : undefined
}

/** `animate`: the look it holds, moving to each new one as it changes (from the states player). */
function followTarget(el: Marked, value: AnimateDirectiveValue | undefined, gone = false) {
  // Its panel may still be playing an exit with it inside: it goes as it looks, never back to rest.
  if (gone) leaveLive(el)
  // Live values (a getter, a ref) are followed on their own; the rest is held or scrubbed.
  const { live, fixed: own } = splitLive(objectOf(value)?.animate)
  const instant = () => motionOffAt(el) || prefersReducedMotion()
  const animate = followPseudoLive(el, own, instant)
  followLive(el, live, Object.keys(animate ?? {}), instant)
  el._uiProgressStop?.()
  el._uiProgressStop = undefined
  if (!animate) {
    el._uiTarget?.stop(gone)
    el._uiTarget = el._uiTargetKey = undefined
    if (gone) el._uiHeld = false
    else putBack(el)
    return
  }
  const key = JSON.stringify(animate)
  // `progress`: the keyframes held at that point, moved every time it changes.
  const progress = objectOf(value)?.progress
  if (progress !== undefined) {
    const rebuild = key !== el._uiTargetKey
    el._uiTargetKey = key
    const timing = timingOf(value) ?? {}
    const follow = (fresh: boolean) => {
      if (typeof progress !== 'function')
        return el._uiTarget?.scrub(animate, progress, timing, fresh)
      // A getter is followed here, so a scroll never re-renders the component around it.
      let scroll: ScrollSource | undefined
      el._uiProgressStop = watch(
        () => {
          const [now, read] = readScroll(progress)
          scroll = read
          return now
        },
        (now) => {
          el._uiTarget?.scrub(animate, now, timing, fresh, scroll)
          fresh = false
        },
        { immediate: true },
      )
    }
    if (el._uiTarget) return follow(rebuild)
    // Loaded already: a new element shows its scrubbed look on its first frame, not its own.
    if (animateTarget) {
      el._uiTarget = animateTarget.holdTarget(el)
      return follow(true)
    }
    void loadAnimateTarget().then((module) => {
      if (el._uiTargetKey !== key) return
      el._uiTarget ??= module.holdTarget(el)
      follow(true)
      putBack(el)
    })
    return
  }
  // `replay` changed: the same look plays its keyframes again from the start.
  const replay = objectOf(value)?.replay
  const replayed = el._uiTargetKey !== undefined && !Object.is(replay, el._uiTargetReplay)
  el._uiTargetReplay = replay
  if (key === el._uiTargetKey && !replayed) return
  // A look back after none: it animates in from its own, as any change does.
  const changed = el._uiTargetKey !== undefined || !!el._uiHeld
  el._uiTargetKey = key
  el._uiHeld = true
  const loops = !!(timingOf(value) as { repeat?: number } | undefined)?.repeat
  const play = (moving: boolean) =>
    void loadAnimateTarget().then(
      (module) => {
        // Changed again before it loaded: the latest call puts the mount look back.
        if (el._uiTargetKey !== key) return
        el._uiTarget ??= module.holdTarget(el)
        const off = motionOffAt(el)
        el._uiTarget.update(
          animate,
          timingOf(value) ?? {},
          motionSpringAt(el),
          moving,
          off,
          call(el, 'onAfterMove'),
        )
        putBack(el)
      },
      () => {
        // Couldn't load: in its look at once.
        if (el._uiTargetKey !== key) return
        putBack(el)
        el._uiShown = showNow(el, animate, loops)
      },
    )
  if (changed) return play(true)
  // Its own entrance first, as with `states`: the look moves on from where the entrance ends.
  if (typeof value === 'object' && (value.initial || value.enter) && entranceArmed(el))
    return onceEntered(el, () => void (el._uiTargetKey === key && play(true)))
  // Mounting: shown in that look at once, so nothing flashes while its player loads.
  el._uiShown = showNow(el, animate, loops)
  play(false)
}
function putBack(el: Marked) {
  for (const [prop, before] of el._uiShown ?? []) put(el, prop, before)
  el._uiShown = undefined
}
const propOf = (key: string) => (key.startsWith('--') ? key : cssName(key))
const put = (el: HTMLElement, prop: string, value: string) =>
  value ? el.style.setProperty(prop, value) : el.style.removeProperty(prop)
/** Keyframes that end, at their end: the look they rest in. A loop starts from its first. */
const ended = (values: MotionValues, loops: boolean) =>
  Object.fromEntries(
    Object.entries(values).map(([key, raw]) => {
      const value = plain(raw)
      const repeats = isTimed(raw) ? !!(raw as { repeat?: number }).repeat : loops
      return [key, Array.isArray(value) && !repeats ? value.at(-1) : raw]
    }),
  ) as MotionValues
/** Writes a look inline, returning what each property was before. */
function showNow(el: HTMLElement, values: MotionValues, loops: boolean): [string, string][] {
  // A pseudo-element's look has no inline style: its player shows it.
  const { '::before': _b, '::after': _a, ...own } = values as MotionValues & PseudoValues
  const frame = toKeyframe(ended(own, loops), getComputedStyle(el).direction === 'rtl')
  return Object.entries(frame).map(([key, value]) => {
    const prop = propOf(key)
    const before = el.style.getPropertyValue(prop)
    put(el, prop, String(value))
    return [prop, before]
  })
}

// `appear: 'once'`: the names whose entrance has played in this page load, and those playing now.
const playedOnce = new Set<string>()
const playingOnce = new Set<string>()
// How long a name's first entrance takes in rows that arrive after the first ones (ms).
const ONCE_WINDOW = 600
/** Marks a name's entrance as played (a server-rendered one that hydrated). */
function markPlayedOnce(name: string | undefined, value: AnimateDirectiveValue | undefined) {
  if (name && typeof value === 'object' && value.appear === 'once') playedOnce.add(name)
}
/**
 * `appear: 'once'` settled for this element: `true` the first time its name has elements to show
 * (those mounting in the same flush count as the same time), `false` from then on.
 */
function settleOnce(
  el: Marked,
  name: string | undefined,
  value: AnimateDirectiveValue | undefined,
): AnimateDirectiveValue | undefined {
  if (typeof value !== 'object' || value.appear !== 'once') return value
  if (el._uiOnce === undefined) {
    if (!name) {
      if (process.env.NODE_ENV !== 'production')
        motionWarn("v-animate `appear: 'once'` needs a name (`v-animate:rows`) to play once under.")
      el._uiOnce = true
    } else if (playedOnce.has(name)) el._uiOnce = false
    else {
      el._uiOnce = true
      // Open while the first rows are still arriving (lists under one name rendering a moment
      // apart, data landing in batches); they all come in with the entrance.
      if (!playingOnce.has(name)) {
        playingOnce.add(name)
        setTimeout(() => {
          playingOnce.delete(name)
          playedOnce.add(name)
        }, ONCE_WINDOW)
      }
    }
  }
  return { ...value, appear: el._uiOnce }
}

function appearAlone(
  el: Marked,
  name: string | undefined,
  value: AnimateDirectiveValue | undefined,
) {
  if (el._uiAppeared) return
  el._uiAppeared = true
  value = settleOnce(el, name, value)
  if (motionOffAt(el)) return entered(el)
  if (typeof value === 'string') {
    const preset = presetAround(el, value)
    if (!preset) {
      if (process.env.NODE_ENV !== 'production')
        motionWarn(
          `v-animate preset '${value}' isn't in the presets of a ConfigProvider style around it.`,
        )
      return entered(el)
    }
    value = preset
  }
  const enters = !!value?.initial || !!value?.enter
  if (!enters || value!.appear === false || (value!.appear === 'later' && el._uiFirstRender))
    return entered(el)
  queueAppearance(el, name, value!)
}

// A stroke drawn in any of its looks (`pathLength`) measures the path as 1 long.
const drawn = (el: Element, value: AnimateDirectiveValue | undefined) =>
  typeof value === 'object' &&
  preparePath(
    el,
    value.initial,
    value.exit,
    splitLive(value.animate).fixed,
    ...Object.values(value.states ?? {}),
  )

// One of your callbacks, as it is when it runs: a value written inline is a new object each render.
// Inside a component, it runs there, merged with its `targets` entry.
const call =
  (el: Marked, name: 'onStart' | 'onAfterEnter' | 'onAfterLeave' | 'onAfterMove') => () => {
    const presence = el._uiPresence
    if (presence?.after && name !== 'onAfterMove' && presence.after(el, name)) return
    const value = el._uiAnimateValue
    if (typeof value === 'object') value[name]?.(el)
  }
const timingOf = objectOf as (value: AnimateDirectiveValue | undefined) => MotionTiming | undefined
const layoutIdOf = (value: AnimateDirectiveValue | undefined) => objectOf(value)?.layoutId

// A leaving look of its own is quick: vael-ui's exit token, eased out.
const EXIT: MotionTiming = { duration: 'var(--ui-duration-exit)', easing: 'var(--ui-ease-out)' }
// A preset by name: the nearest ConfigProvider style's, else a built-in one.
function presetAround(el: Element | undefined, name: string): TargetMotion | undefined {
  return (
    (el && motionStyleAt(el)?.presets?.[name]) ??
    (BUILTIN_PRESETS as Record<string, TargetMotion>)[name]
  )
}

const timingKeys = (t: TargetMotion | undefined): MotionTiming =>
  !t
    ? {}
    : t.spring !== undefined
      ? { spring: t.spring }
      : ({ duration: t.duration, easing: t.easing } as MotionTiming)
// Two looks of one phase: the value's values over the preset's (functions aren't merged).
const over = (base: unknown, own: unknown) =>
  base && own && typeof base === 'object' && typeof own === 'object'
    ? { ...base, ...own }
    : (own ?? base)

/**
 * The modifiers and the value as one: the modifiers pick (an entrance, a spring, `stagger`), the
 * value tunes. `v-animate.rise.bouncy="{ delay: 0.1 }"`: rise's look on the bouncy spring, later.
 */
function withModifiers(
  el: Element | undefined,
  value: AnimateDirectiveValue | undefined,
  modifiers: Partial<Record<string, boolean>>,
): AnimateDirectiveValue | undefined {
  const picked = Object.keys(modifiers).filter((name) => name !== 'size' && modifiers[name])
  if (!picked.length) return value
  let base: TargetMotion | undefined
  let spring: SpringName | undefined
  let stagger = false
  for (const name of picked) {
    if (name in SPRINGS) spring = name as SpringName
    else if (name === 'stagger') stagger = true
    else {
      base = presetAround(el, name)
      // With motion off the style (and its presets) is gone, and nothing would play anyway.
      if (!base && el && process.env.NODE_ENV !== 'production' && !motionOffAt(el))
        motionWarn(
          `v-animate.${name}: not a built-in entrance, a spring, \`stagger\` or a preset of a ConfigProvider style around it.`,
        )
    }
  }
  const own = typeof value === 'string' ? presetAround(el, value) : value
  const merged = { ...base, ...own } as TargetMotion & Record<string, unknown>
  if (stagger && merged.stagger === undefined) merged.stagger = true
  // Timing: the value's, else the spring modifier's, else the preset's.
  delete merged.spring
  delete merged.duration
  delete merged.easing
  Object.assign(merged, ownTiming(own) ? timingKeys(own) : spring ? { spring } : timingKeys(base))
  merged.initial = over(base?.initial, own?.initial) as TargetMotion['initial']
  merged.exit = over(base?.exit, own?.exit) as TargetMotion['exit']
  for (const key of ['initial', 'exit', 'duration', 'easing', 'spring'])
    if (merged[key] === undefined) delete merged[key]
  return merged
}
// What the hooks see: the binding's value with its modifiers applied.
const valueOf = (el: Element | undefined, binding: DirectiveBinding) =>
  withModifiers(el, binding.value as AnimateDirectiveValue | undefined, binding.modifiers)
const hasPicks = (modifiers: Partial<Record<string, boolean>>) =>
  Object.keys(modifiers).some((name) => name !== 'size' && modifiers[name])
// `v-animate.size` with nothing more than timing: it follows its content, and that's all it does.
const LOOK = /^(initial|exit|enter|leave|animate|states|layout|layoutId)$/
const onlySizes = (
  modifiers: Partial<Record<string, boolean>>,
  name: string | undefined,
  value: AnimateDirectiveValue | undefined,
) =>
  modifiers.size &&
  !name &&
  !hasPicks(modifiers) &&
  !(typeof value === 'object' && Object.keys(value).some((key) => LOOK.test(key)))
// What a leaving element plays: a preset name on its own resolves the same way.
const resolved = (el: Element, value: AnimateDirectiveValue | undefined) =>
  typeof value === 'string' && !findPresence(el) ? presetAround(el, value) : value

/** How it leaves when Vue removes it: its `exit`, or one from its `initial`; nothing if neither. */
function leaving(value: AnimateDirectiveValue | undefined) {
  if (typeof value !== 'object' || value.layoutId) return undefined
  // Your own `leave` plays instead of any values.
  if (value.leave) return { values: {}, timing: EXIT, hook: value.leave }
  if (value.exit === false) return undefined
  const where = { direction: 0 as const, index: 0, count: 1 }
  // A function may decide, as it leaves, to leave at once.
  const exit = typeof value.exit === 'function' ? value.exit(where) : valuesAt(value.exit, where)
  if (exit === false) return undefined
  if (exit) return { values: exit, timing: ownTiming(value) ? (value as MotionTiming) : EXIT }
  const initial = valuesAt(value.initial, where)
  return initial ? { values: exitFrom(initial), timing: EXIT } : undefined
}
/** Already in the page under a new `layoutId`: it slides from what left under it, if anything did. */
function arriveUnder(
  el: HTMLElement,
  id: string,
  value: AnimateDirectiveValue | undefined,
  name?: string,
) {
  el.dataset.layoutId = id
  arriveLayout(el, id, timingOf(value)!, () => {}, call(el as Marked, 'onAfterMove'), name)
}
function leaveIfRemoved(
  el: HTMLElement,
  value: AnimateDirectiveValue | undefined,
  place?: LeavingPlace,
  name?: string,
) {
  const look = leaving(value)
  const gone = () => left(el, call(el as Marked, 'onAfterLeave'))
  // Off screen, scrolled away (a recycled row) or motion off: it just goes.
  if (look && place && seen(place.box) && !scrolling(el) && !motionOffAt(el)) {
    const done = leaveInPlace(el, place, look.values, look.timing, look.hook).then(gone)
    // What replaces it under its name with `swap: 'wait'` waits for this.
    if (name) markLeaving(name, done)
  } else gone()
}

/**
 * `v-show`: hidden, a copy plays its exit where it was; shown again, it comes back in. It stays in
 * the page throughout, so this watches its `display` rather than its removal.
 */
function followShown(el: Marked, name: string | undefined): () => void {
  let shown = el.style.display !== 'none'
  let display = shown ? el.style.display : ''
  const check = () => {
    const now = el.style.display !== 'none'
    if (now === shown) {
      if (now) display = el.style.display
      return
    }
    shown = now
    const value = resolved(el, el._uiAnimateValue)
    if (now) {
      display = el.style.display
      armEnter(el, call(el, 'onAfterEnter'), call(el, 'onStart'))
      if (typeof value !== 'object' || !(value.initial || value.enter) || motionOffAt(el))
        return entered(el)
      return queueAppearance(el, name, value, true)
    }
    // Shown again for a moment (before any paint) to see where it was and how it looked.
    el.style.display = display
    const place = placeOnLeave(el)
    el.style.display = 'none'
    const copy = el.cloneNode(true) as HTMLElement
    copy.style.display = display
    copy.removeAttribute('id')
    const look = leaving(value)
    const gone = () => left(el, call(el, 'onAfterLeave'))
    if (look && place && seen(place.box) && !motionOffAt(el))
      void leaveInPlace(copy, place, look.values, look.timing, look.hook).then(gone)
    else gone()
  }
  // One observer for every element: in Vapor each one watches, `v-show` or not.
  shownChecks.set(el, check)
  shownWatcher ??= new MutationObserver((records) => {
    for (const record of records) shownChecks.get(record.target as Element)?.()
  })
  shownWatcher.observe(el, { attributes: true, attributeFilter: ['style'] })
  return () => shownChecks.delete(el)
}
let shownWatcher: MutationObserver | undefined
const shownChecks = new WeakMap<Element, () => void>()

/**
 * `replay`: when its value changes, the element plays its `initial` again, without remounting.
 * Those under one name that replay together stagger, as when they first appeared.
 */
function replayIfChanged(
  el: HTMLElement,
  value: AnimateDirectiveValue | undefined,
  before: AnimateDirectiveValue | undefined,
  name: string | undefined,
) {
  if (typeof value !== 'object' || !('replay' in value) || !(value.initial || value.enter)) return
  if (typeof before === 'object' && Object.is(before.replay, value.replay)) return
  armEnter(el, call(el as Marked, 'onAfterEnter'), call(el as Marked, 'onStart'))
  if (motionOffAt(el)) return entered(el)
  queueAppearance(el, name, value, true)
}

function join(
  el: Marked,
  name: string | undefined,
  value: AnimateDirectiveValue | undefined,
): void {
  el._uiAnimateLeave?.()
  if (name) markNamed(el, name)
  const presence = (el._uiPresence = findPresence(el))
  if (!presence) return appearAlone(el, name, value)
  // `appear: false`: it doesn't come in with the component; its exit stays. `'later'` the
  // component itself sorts out: not with its opening, yes once it's open.
  const settled = settleOnce(el, name, value)
  const joined =
    typeof settled === 'object' && settled.appear === false
      ? { ...settled, initial: undefined }
      : settled
  // A string names one of the style's presets; the component resolves it when it plays.
  el._uiAnimateLeave = presence.register(el, name ?? 'default', joined)
}

/**
 * `v-animate:rows="{ initial: { opacity: 0, y: 6 } }"` joins the nearest component's presence.
 * `v-animate.size` makes the element follow its content's height on a spring (no name: size only).
 */
export const vAnimate: ObjectDirective<
  HTMLElement,
  AnimateDirectiveValue | undefined,
  AnimateModifier
> = {
  // Server-rendered: its first appearance plays from CSS, before any script. Named ones are their
  // component's, which shows as it is on load.
  getSSRProps(binding) {
    const value = valueOf(undefined, binding)
    // `appear: false` or `'later'`: what the server renders is the first render; it shows as it is.
    // `'once'` is the page load's first: the server's look is it.
    if (typeof value === 'object' && (value.appear === 'later' || value.appear === false)) return {}
    if (typeof value !== 'object' || !(value.initial || value.enter)) return {}
    // Named, or a look CSS can't play: shown as it is, never replayed once hydrated.
    return (!binding.arg && firstPaint(value)) || SHOWN_ON_SERVER
  },
  // Before the component that rendered it counts as mounted: is this its first render?
  created(el, binding, vnode) {
    // The template it's written in: on a component, the vnode is that component's own root.
    const owner =
      (binding.instance?.$ as { isMounted?: boolean } | undefined) ??
      (vnode as { ctx?: { isMounted?: boolean } | null }).ctx
    ;(el as Marked)._uiFirstRender = !owner?.isMounted
  },
  mounted(el, binding, vnode) {
    const marked = el as Marked
    // The instance that rendered it; a functional component has no public one.
    holdProvider(
      el,
      (vnode as { ctx?: ComponentInternalInstance | null }).ctx ?? binding.instance?.$ ?? null,
    )
    const value = valueOf(el, binding)
    marked._uiAnimateValue = value
    drawn(el, value)
    armEnter(el, call(marked, 'onAfterEnter'), call(marked, 'onStart'))
    followTarget(marked, value)
    followStates(marked, value)
    // Hydrated: the server's CSS is playing (or has played) its appearance; never twice.
    if (handOver(el)) {
      marked._uiAppeared = true
      markPlayedOnce(binding.arg, value)
      entered(el)
    }
    // `layout: true` follows its size as well as its place; `'position'` only moves.
    const sized = typeof value === 'object' && value.layout === true
    const size =
      binding.modifiers.size || sized
        ? followSize(el, () => timingOf(marked._uiAnimateValue), true, sized, true)
        : undefined
    marked._uiSizeStop = size?.stop
    if (typeof value === 'object' && value.layout)
      marked._uiLayoutStop = followLayout(
        el,
        () => timingOf(marked._uiAnimateValue) ?? {},
        call(marked, 'onAfterMove'),
      )
    if (onlySizes(binding.modifiers, binding.arg, value)) return entered(el)
    // Beside `v-show`: it animates as that hides and shows it.
    if ((vnode as { dirs?: { dir: unknown }[] | null }).dirs?.some((d) => d.dir === vue.vShow))
      marked._uiShownStop = followShown(marked, binding.arg)
    const owner = binding.instance?.$ ?? null
    if (leaving(resolved(el, value))) {
      watchPaintedBox(el, owner)
      watchLeaving(el)
    }
    const id = layoutIdOf(value)
    // A morph finds it by this: in the trigger and the panel, it travels between the two.
    if (id) el.dataset.layoutId = id
    if (id) watchPaintedBox(el, owner)
    // Arriving where another under its `layoutId` just left: it slides over instead of appearing.
    if (id)
      arriveLayout(
        el,
        id,
        timingOf(value)!,
        () => join(marked, binding.arg, value),
        call(marked, 'onAfterMove'),
        binding.arg,
      )
    else join(marked, binding.arg, value)
  },
  beforeUnmount(el, binding) {
    const value = valueOf(el, binding)
    const id = layoutIdOf(value)
    const leaves = leaving(resolved(el, value))
    if (id || leaves) readLeaving(el)
    if (id) rememberLayout(el, id)
    if (leaves) (el as Marked)._uiLeavingPlace = placeOnLeave(el)
  },
  beforeUpdate(el, binding) {
    notePaintedSiblings(el)
    // Another `layoutId` on the same element (a detail showing another card): it leaves under the
    // old one, from where it's painted, for whoever comes back under it.
    const was = layoutIdOf(binding.oldValue as AnimateDirectiveValue | undefined)
    if (was && was !== layoutIdOf(binding.value as AnimateDirectiveValue | undefined)) {
      rememberLayout(el, was, true)
      delete el.dataset.layoutId
    }
  },
  updated(el, binding) {
    const value = valueOf(el, binding)
    const before = withModifiers(
      el,
      (binding.oldValue ?? undefined) as AnimateDirectiveValue | undefined,
      binding.modifiers,
    )
    ;(el as Marked)._uiAnimateValue = value
    drawn(el, value)
    followTarget(el as Marked, value)
    followStates(el as Marked, value)
    replayIfChanged(el, value, before, binding.arg)
    // ...and arrives under the new one, from what just left under it.
    const id = layoutIdOf(value)
    if (id && id !== layoutIdOf(before)) arriveUnder(el, id, value, binding.arg)
    if (binding.value !== binding.oldValue && !onlySizes(binding.modifiers, binding.arg, value))
      join(el as Marked, binding.arg, value)
  },
  unmounted(el, binding) {
    leaveIfRemoved(
      el,
      resolved(el, valueOf(el, binding)),
      (el as Marked)._uiLeavingPlace,
      binding.arg,
    )
    unwatchView(el)
    unwatchPaintedBox(el)
    ;(el as Marked)._uiAnimateLeave?.()
    ;(el as Marked)._uiSizeStop?.()
    ;(el as Marked)._uiLayoutStop?.()
    ;(el as Marked)._uiStatesStop?.()
    ;(el as Marked)._uiShownStop?.()
    followTarget(el as Marked, undefined, true)
  },
}

// Teleported out of every provider in the page, it finds its own through the components around
// it. Not its owner's: inside a slot (an App.vue's Teleport), the template's owner sits above them.
type Provided<T> = { value: T } | undefined
type Provides = Record<symbol, unknown>
type Instance = ComponentInternalInstance & { provides: Provides }
function holdProvider(el: Element, owner: ComponentInternalInstance | null) {
  if (!owner) return
  let found: ReturnType<typeof holderOf> | null = null
  holdAround(el, () => {
    // Walked once, and only when a provider with motion settings is on the page.
    if (found === null)
      found = holderOf(
        (document.querySelector('[data-ui-motion-style]') && around(owner, el)) || owner,
      )
    return found
  })
}
const holderOf = (instance: ComponentInternalInstance) => {
  const provides = (instance as Instance).provides
  return holding(
    provides[motionStyleKey as symbol] as Provided<MotionStyle | undefined>,
    provides[motionSettingsKey as symbol] as Provided<Settings>,
  )
}
type Settings = { motion?: boolean; spring?: Spring }
// As ConfigProvider holds it on its element: its style, `motion: false`, and its spring.
const holding = (style: Provided<MotionStyle | undefined>, defaults: Provided<Settings>) => ({
  style: () => style?.value,
  off: () => defaults?.value.motion === false,
  spring: () => springOf(style?.value?.spring ?? defaults?.value.spring) as Spring | undefined,
})

/** The component that holds `el` in its rendered tree, walked down from `owner`. One walk per
 * owner per task maps every element at once: a teleported list asked for each row in turn. */
const holders = new WeakMap<ComponentInternalInstance, Map<Element, ComponentInternalInstance>>()
function around(
  owner: ComponentInternalInstance,
  el: Element,
): ComponentInternalInstance | undefined {
  let map = holders.get(owner)
  if (!map) {
    const found = (map = new Map<Element, ComponentInternalInstance>())
    const walk = (node: VNode, holder: ComponentInternalInstance) => {
      if (typeof node.type === 'string') {
        if (node.el instanceof Element) found.set(node.el, holder)
      } else if (node.component) {
        const subTree = (node.component as { subTree?: VNode }).subTree
        if (subTree) walk(subTree, node.component)
        return
      } else if (node.suspense?.activeBranch) return walk(node.suspense.activeBranch, holder)
      if (Array.isArray(node.children))
        for (const child of node.children) if (isVNode(child)) walk(child, holder)
    }
    walk(owner.subTree, owner)
    holders.set(owner, map)
    queueMicrotask(() => holders.delete(owner))
  }
  return map.get(el)
}

/** Vapor's form: called once in setup with a value getter; the argument arrives as a getter too. */
export function vAnimateVapor(
  el: HTMLElement,
  binding: DirectiveBinding<AnimateDirectiveValue>,
): void
export function vAnimateVapor(
  el: HTMLElement,
  value?: () => AnimateDirectiveValue | undefined,
  argument?: string | (() => string),
  modifiers?: Partial<Record<AnimateModifier, boolean>>,
): () => void
export function vAnimateVapor(
  el: HTMLElement,
  raw?: (() => AnimateDirectiveValue | undefined) | DirectiveBinding<AnimateDirectiveValue>,
  argument?: string | (() => string),
  modifiers: Partial<Record<AnimateModifier, boolean>> = {},
): (() => void) | void {
  if (raw && typeof raw === 'object') {
    // A VDOM template turns a function directive into mounted + updated only: no unmount, so no
    // layoutId and no cleanup. Its VDOM form is the one that works there.
    if (process.env.NODE_ENV !== 'production')
      motionWarn('vAnimateVapor is in a VDOM template: use vAnimate there.')
    return vAnimate.mounted!(el, raw as never, null as never, null)
  }
  // The modifiers and the value as one, as in the VDOM build.
  const value = () => withModifiers(el, raw?.(), modifiers)
  const name = typeof argument === 'function' ? argument() : argument
  // Called in setup: its provider, through the component tree. Read from the current instance's
  // own provides: inside a Teleport in a provider's slot, Vapor runs this with the provider itself
  // current, and `inject` would look past it, to its parent's.
  const current = (
    vue as unknown as { currentInstance?: { provides?: Provides; isMounted?: boolean } | null }
  ).currentInstance
  const provides = current?.provides
  const owner = current
  // Rendered with its component's first render (`appear: 'later'` skips its entrance).
  ;(el as Marked)._uiFirstRender = !current?.isMounted
  const provided = provides
    ? holding(
        provides[motionStyleKey as symbol] as Provided<MotionStyle | undefined>,
        provides[motionSettingsKey as symbol] as Provided<Settings>,
      )
    : holding(inject(motionStyleKey, undefined), inject(motionSettingsKey, undefined))
  holdAround(el, () => provided)
  armEnter(el, call(el as Marked, 'onAfterEnter'), call(el as Marked, 'onStart'))
  // Hydrated: the server's CSS plays its appearance; never twice.
  if (handOver(el)) {
    ;(el as Marked)._uiAppeared = true
    markPlayedOnce(name, raw?.())
    entered(el)
  }
  // The value as last seen. After setup, only the effect below reads the template: once the element
  // is going, its expression may no longer hold (`v-if="selected"` around `selected.id`).
  let latest = value()
  const stopSize = modifiers.size
    ? followSize(el, () => timingOf(latest), true, false, true).stop
    : undefined
  if (stopSize) onScopeDispose(stopSize)
  let stopLayout: (() => void) | undefined
  let stopLayoutSize: (() => void) | undefined
  onScopeDispose(() => {
    stopLayout?.()
    stopLayoutSize?.()
  })
  if (onlySizes(modifiers, name, latest)) {
    entered(el)
    return () => stopSize?.()
  }
  // Post-flush: in setup the element isn't inside its component's panel yet. Vapor directives can't
  // use onMounted (it would attach to the component), and this also re-joins when the value changes.
  let arrived = false
  let before: AnimateDirectiveValue | undefined
  watchPostEffect(() => {
    const current = (latest = value())
    ;(el as Marked)._uiAnimateValue = current
    drawn(el, current)
    followTarget(el as Marked, current)
    followStates(el as Marked, current)
    if (arrived) replayIfChanged(el, current, before, name)
    // Another `layoutId` on the same element (a detail showing another card): it leaves under the
    // old one, from where it was painted, and arrives under the new one.
    const was = layoutIdOf(before)
    const now = layoutIdOf(current)
    if (arrived && was !== now) {
      if (was) rememberLayout(el, was, true)
      delete el.dataset.layoutId
      if (now) arriveUnder(el, now, current, name)
    }
    before = current
    // After the flush: in setup it has no parent yet to watch.
    if (!arrived && typeof current === 'object' && current.layout) {
      // `layout: true` follows its size as well as its place; `'position'` only moves.
      const size =
        current.layout === true && !modifiers.size
          ? followSize(el, () => timingOf(latest), true, true, true)
          : undefined
      // In an effect there's no scope to dispose with: stopped with the directive's, above.
      stopLayoutSize = size?.stop
      stopLayout = followLayout(el, () => timingOf(latest) ?? {}, call(el as Marked, 'onAfterMove'))
    }
    const id = layoutIdOf(current)
    if (id) el.dataset.layoutId = id
    // Its box as painted before its component updates: a sibling inserted in the same update (a
    // detail opening above) would move it before it leaves.
    if (!arrived && (id || leaving(resolved(el, current))))
      watchPaintedBox(el, owner as ComponentInternalInstance | null)
    if (id && !arrived)
      arriveLayout(
        el,
        id,
        timingOf(current)!,
        () => join(el as Marked, name, current),
        call(el as Marked, 'onAfterMove'),
        name,
      )
    else join(el as Marked, name, current)
    arrived = true
  })
  // Before it goes: its box, for whoever arrives under the same `layoutId`.
  onScopeDispose(() => {
    const current = latest
    const id = layoutIdOf(current)
    const leavingValue = resolved(el, current)
    const leaves = leaving(leavingValue)
    if (el.isConnected && (id || leaves)) readLeaving(el)
    if (id && el.isConnected) rememberLayout(el, id)
    leaveIfRemoved(el, leavingValue, leaves ? placeOnLeave(el) : undefined, name)
  })
  // Vapor has no list of the element's directives: one that can come and go watches `v-show`.
  const initialValue = latest
  if (
    typeof initialValue === 'object' &&
    (initialValue.initial || initialValue.exit || initialValue.leave)
  )
    onScopeDispose(followShown(el as Marked, name))
  const leave = () => (el as Marked)._uiAnimateLeave?.()
  onScopeDispose(leave)
  onScopeDispose(() => followTarget(el as Marked, undefined, true))
  onScopeDispose(() => (el as Marked)._uiStatesStop?.())
  onScopeDispose(() => unwatchView(el))
  onScopeDispose(() => unwatchPaintedBox(el))
  return leave
}
