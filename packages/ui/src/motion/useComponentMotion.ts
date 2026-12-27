// What a vael-ui component uses to animate: Transition hooks, target(), phase. The CSS engine
// (css.ts) plays every component's look, so it ships with them: a lazy one made the first open wait
// on slow networks. The runtime (runner.ts: hooks, steps, keyframes) loads only when one is used.
import { computed, getCurrentScope, inject, onScopeDispose, shallowRef, watch } from 'vue'
import type { ComputedRef, InjectionKey, ShallowRef, TransitionProps } from 'vue'
import { pageHidden } from '../composables/dom'
import type { Later } from './later'
import { runOrLater } from './later'
import { PRESENCE_ID } from './ids'
import {
  collectEntries,
  entryOf,
  PRESENCE_ATTR,
  presenceFor,
  refElement,
  TARGET_ATTR,
} from './presence'
import type { PresenceEntry } from './presence'
import { resolveMotion, useMotionStyle } from './context'
import type { ResolvedMotion } from './context'
import type {
  MotionPhase,
  MotionRef,
  MotionStyle,
  MotionTiming,
  MotionValues,
  Spring,
} from './types'
import type { Runner, RunnerHost } from './host'
import { needsRuntime, valuesAt } from './playable'
import { dev } from './warn'
import { targetsOf } from './targets'
import { stepOut } from './stepOut'
import { armEnter, entered, left } from './finish'
import { loading, motionSettingsKey } from './styleKey'

let runtime: Promise<typeof import('./runner')> | undefined
import * as cssModule from './css'

/** @internal Loads the motion runtime once, for every component. */
const loadMotionRuntime = () => (runtime ??= loading(import('./runner')))

/**
 * @internal For an overlay whose panel isn't set up while closed: a `motion` (or style) the bundled
 * engine can't play fetches the runtime as it mounts, so its first open doesn't wait hidden for it.
 */
export function preloadMotion(key: keyof MotionStyle, motion: () => unknown): void {
  if (runtime || typeof window === 'undefined') return
  const style = useMotionStyle()?.value
  const instance = motion() as Record<string, unknown> | boolean | undefined
  if (instance === false || (typeof instance !== 'object' && !style)) return
  const look = resolveMotion({
    role: 'overlay',
    key,
    mainPart: 'panel',
    defaults: {},
    instance,
    style,
    providerOff: false,
  })
  if (needsRuntime(look)) void loadMotionRuntime().catch(() => {})
}
let swapKit: Promise<typeof import('./swap')> | undefined
const loadSwap = () => (swapKit ??= loading(import('./swap')))
/** @internal One element's appearance on its own (`v-animate` with no component, or joining late). */
export const appear = cssModule.appear
export const together = cssModule.together

export interface ComponentMotionOptions {
  /** Shown in warnings, e.g. `Dialog`. */
  name: string
  role: keyof MotionStyle
  key: keyof MotionStyle
  mainPart: string
  /** The component's animatable elements by part name. */
  parts: () => Record<string, Element | null | undefined>
  /** The element that carries the presence marker (your targets join it). */
  root: () => Element | null | undefined
  motion: () => unknown
  /** The built-in look, per part, used when the runtime drives it. */
  defaults: () => Record<string, MotionValues>
  /** Where each part leaves to by default (mirrors `defaults` for a symmetric exit). */
  exitDefaults?: () => Record<string, MotionValues>
  /**
   * Whether the style's `role` values (`overlay: { initial }`) apply now. An edge panel keeps its
   * slide: a look written for a centred overlay would replace it. The `key` style and your own
   * `motion` still do. Default `true`.
   */
  roleApplies?: () => boolean
  /** The built-in look's timing, used when nothing else sets one. */
  timing?: () => MotionTiming
  /** The engine plays the built-in look too, not the component's CSS (false while you drive it). */
  owns?: () => boolean
  /** The element that opened it, for `morph: 'trigger'`. */
  trigger?: () => Element | null | undefined
  /** Resolves once it's laid out where it opens: a morph measures from there. */
  ready?: () => Promise<void>
  /** Moves exactly as the main part does: a surface's blob under the panel. */
  mirror?: () => Element | null | undefined
  onAfterEnter?: () => void
  onAfterLeave?: () => void
  /** It has a panel that eases to its content's new height while open (`resize`). */
  resizes?: boolean
  /** Whether it's open, for `linked` elements. */
  open?: () => boolean
  /** A gesture driving it (a dragged sheet): `linked` elements follow its progress. */
  gesture?: () => LinkedGesture | null | undefined
  /** Holds its watchers until `later` starts: a closed panel that isn't warmed keeps none. */
  later?: Later
}

/** @internal 1 open, 0 closed while the gesture moves; `settle` once it's let go without closing. */
export type LinkedGesture = { progress: number } | { settle: MotionTiming }
/** @internal A wrapper with a gesture (BottomSheet) hands it to the overlay it wraps. */
export const gestureKey: InjectionKey<() => LinkedGesture | null> = Symbol('vael-ui-gesture')

export interface ComponentMotionReturn {
  /** Bind to the component's `<Transition>` alongside its own name and hooks. */
  transition: ComputedRef<
    Pick<
      TransitionProps,
      'css' | 'onEnter' | 'onLeave' | 'onEnterCancelled' | 'onLeaveCancelled'
    > & {
      onBeforeEnter?: (el: Element) => void
    }
  >
  /** A function ref: `:ref="target('rows')"`. */
  target: (name: string) => MotionRef
  phase: ShallowRef<MotionPhase>
  /** Spread on the root element: the marker `v-animate` finds. */
  presenceAttrs: { [PRESENCE_ATTR]: '' }
  resolved: ComputedRef<ResolvedMotion>
  /** Bind to a `<Transition>` around the content when `swap` is set: one keyed root inside. */
  swap: {
    onEnter: (el: Element, done: () => void) => void
    onLeave: (el: Element, done: () => void) => void
  }
}

/** @internal */
export function useComponentMotion(options: ComponentMotionOptions): ComponentMotionReturn {
  const style = useMotionStyle()
  const providerDefaults = inject(motionSettingsKey, undefined)
  const phase = shallowRef<MotionPhase>('left')
  // Its watchers wait for the first open; the engine a custom `motion` needs doesn't.
  if (options.later) preloadMotion(options.key, options.motion)

  const resolved = computed(() =>
    resolveMotion({
      role: options.role,
      key: options.key,
      mainPart: options.mainPart,
      defaults: options.defaults(),
      exitDefaults: options.exitDefaults?.(),
      defaultTiming: options.timing?.(),
      instance: options.motion() as Record<string, unknown> | boolean | undefined,
      style: style?.value,
      providerOff: providerDefaults?.value.motion === false,
      appSpring: providerDefaults?.value.spring as Spring | undefined,
      roleApplies: options.roleApplies?.() ?? true,
    }),
  )

  // Vue nulls template refs during unmount, before the leave hook runs: remember the last elements seen.
  const last: {
    parts: Record<string, Element | null | undefined>
    root: Element | null | undefined
  } = { parts: {}, root: undefined }
  function currentParts(): Record<string, Element | null | undefined> {
    const now = options.parts()
    for (const [key, el] of Object.entries(now)) if (el) last.parts[key] = el
    return Object.fromEntries(
      Object.keys({ ...last.parts, ...now }).map((key) => [key, now[key] ?? last.parts[key]]),
    )
  }
  function currentRoot(): Element | null | undefined {
    last.root = options.root() ?? last.root
    return last.root
  }

  // Your elements inside it: each opening arms their `onAfterEnter`, and its end runs those still
  // waiting (an engine that plays them all at once, motion off); ones that play after it report
  // themselves. Closed, their `onAfterLeave` runs. Then the motion's own callbacks, as its events.
  const playsAfter = new WeakSet<Element>()
  const filled = (parts: Record<string, Element | null | undefined>) =>
    Object.fromEntries(Object.entries(parts).filter(([, el]) => el)) as Record<string, HTMLElement>
  const elementCallback =
    (el: Element, name: 'onStart' | 'onAfterEnter' | 'onAfterLeave') => (): boolean => {
      // Remembered: by the time it has closed, Vue has let go of the root's ref.
      // A registered element is found at once; only a stamped or selected one needs the walk,
      // which per element made an opening with many rows quadratic.
      const root = currentRoot()
      const entry =
        root &&
        (entryOf(el) ?? collectEntries(root, resolved.value.targets).find((e) => e.el === el))
      if (!entry) return false
      // Its own (`v-animate`'s value), else its name's in `targets`.
      const own = typeof entry.motion === 'object' ? entry.motion : undefined
      ;(own?.[name] ?? resolved.value.targets[entry.name]?.[name])?.(el as HTMLElement)
      return true
    }
  const scope = getCurrentScope()
  let trace: ((now: string) => void) | undefined
  // `swap` and `resize`, in their own chunk, loaded as it first opens.
  const swapHost = { resolved, root: currentRoot }
  let resizing = false
  // Each opening and closing, on one watcher: your elements' callbacks, the dev trace, `resize`.
  if (typeof window !== 'undefined')
    runOrLater(options.later, () =>
      watch(
        phase,
        (now) => {
          const root = now === 'entering' ? options.root() : currentRoot()
          const entries = root ? collectEntries(root, resolved.value.targets) : []
          if (now === 'entering') {
            // Content kept between openings is armed again; newly mounted content armed itself.
            for (const { el } of entries)
              armEnter(el, elementCallback(el, 'onAfterEnter'), elementCallback(el, 'onStart'))
            // `resize`: still opening once this flush is through (motion off has entered by then).
            if (options.resizes && !resizing)
              queueMicrotask(() => {
                if (phase.value !== 'entering' || resizing || !resolved.value.resize) return
                resizing = true
                void loadSwap().then((kit) =>
                  scope?.run(() =>
                    kit.attachResize(
                      swapHost,
                      () => currentParts()[options.mainPart] as HTMLElement,
                      phase,
                    ),
                  ),
                )
              })
          }
          if (now === 'entered') {
            for (const { el } of entries) if (!playsAfter.has(el)) entered(el)
            resolved.value.onAfterEnter?.(filled(currentParts()))
          }
          if (now === 'left') {
            for (const { el } of entries) left(el, elementCallback(el, 'onAfterLeave'))
            resolved.value.onAfterLeave?.(filled(currentParts()))
          }
          // Dev: which layers set it, and each open and close timed, in DevTools.
          if (process.env.NODE_ENV !== 'production')
            (trace ??= dev?.traceMotion(options, style, host, kind))?.(now)
        },
        { flush: 'sync' },
      ),
    )

  // Elements that join together (a swapped-in view) wait on each other as an opening's do: with
  // `after` or `steps`, one timeline, the component's parts counted as in already.
  let joining: { entry: PresenceEntry; play: () => void }[] = []
  function join(entry: PresenceEntry, play: () => void) {
    if (!joining.length) queueMicrotask(flushJoining)
    joining.push({ entry, play })
  }
  async function flushJoining() {
    const batch = joining.splice(0)
    const entries = batch.map((b) => b.entry)
    const groups = targetsOf(entries, resolved.value, true)
    if (!groups.some((g) => g.motion.after || g.motion.steps))
      return together(() => batch.forEach((b) => b.play()))
    const kit = await loading(import('./schedule')).catch(() => undefined)
    // Couldn't load: each plays its own, without the order.
    if (!kit) return together(() => batch.forEach((b) => b.play()))
    await kit
      .joinTargets(groups, Object.keys(currentParts()), resolved.value.spring)
      .catch(() => {})
    for (const { el } of entries) entered(el)
  }

  const swapped = (el: Element, done: () => void) => () => {
    done()
    resolved.value.onAfterSwap?.(el, { direction: resolved.value.direction })
  }
  const swap = {
    onEnter: (el: Element, done: () => void) =>
      void loadSwap().then((kit) => kit.swapIn(el, swapped(el, done), swapHost), swapped(el, done)),
    onLeave: (el: Element, done: () => void) => {
      const gone = !resolved.value.off && resolved.value.swap !== 'wait' ? stepOut(el, done) : done
      void loadSwap().then((kit) => kit.swapOut(el, gone, swapHost), gone)
    },
  }

  // Its name, main part, trigger, mirror, ready and callbacks are the options' own.
  const host: RunnerHost = {
    ...options,
    resolved: () => resolved.value,
    parts: currentParts,
    root: currentRoot,
    phase,
  }
  const engines: { css?: Runner; runtime?: Runner } = {}
  const kind = computed(() => (needsRuntime(resolved.value) ? 'runtime' : 'css'))
  const runtimeEngine = () =>
    loadMotionRuntime().then((module) => (engines.runtime ??= module.createRunner(host)))
  // The engine for its look, if here; the bundled CSS engine is made as it first plays.
  const engine = () =>
    kind.value === 'css'
      ? (engines.css ??= cssModule.createCssEngine(host, runtimeEngine))
      : engines.runtime
  const load = (): Promise<Runner> => Promise.resolve(engine() ?? runtimeEngine())
  // With the phase's, its only watcher while closed: nothing resolves until opened or customised.
  let linking = false
  if (typeof window !== 'undefined')
    runOrLater(options.later, () =>
      watch(
        () => {
          const custom = typeof options.motion() === 'object' || style?.value
          return [
            options.root(),
            custom && !resolved.value.off && kind.value,
            custom && resolved.value.linked,
          ] as const
        },
        ([root, needed, linked], before) => {
          // Customised: its engine loads now, long before anyone opens it, and `linked` once set.
          if (needed) void load().catch(() => {})
          if (linked && !linking) {
            linking = true
            void loading(import('./linked')).then((kit) =>
              scope?.run(() =>
                kit.attach(
                  resolved,
                  options.open ?? (() => false),
                  options.mainPart,
                  options.gesture,
                ),
              ),
            )
          }
          // Its root, once there: what joins while it's open (a v-if inside) plays its appearance.
          if (!root || root === before?.[0]) return
          // Seen as it mounts, so a close before the enter (not placed yet) still hands over its parts.
          currentParts()
          currentRoot()
          presenceFor(root).after = (el, kind) => elementCallback(el, kind)()
          presenceFor(root).joined = (entry) => {
            // SVG too: a badge popping, a check drawing.
            if (!(entry.el instanceof HTMLElement || entry.el instanceof SVGElement)) return
            const el = entry.el as HTMLElement
            const later = (entry.motion as { appear?: unknown } | undefined)?.appear === 'later'
            // Motion off: in at once, its callbacks with it.
            if (resolved.value.off) return entered(el)
            const play = () => {
              const group = targetsOf([entry], resolved.value, true)[0]
              const where = { direction: resolved.value.direction, index: 0, count: 1 }
              const initial = valuesAt(group?.motion.initial, where)
              if (!group || !initial) return entered(el)
              void cssModule
                .appear(
                  el,
                  initial,
                  group.motion,
                  resolved.value.spring,
                  (group.motion.delay ?? 0) * 1000,
                )
                .finally(() => entered(el))
            }
            if (phase.value === 'entered') return join(entry, play)
            // Joined mid-opening: once it's open, unless the opening already brought it in.
            // `appear: 'later'` came with the opening, so it shows as it is.
            if (phase.value !== 'entering' || later) return
            // It plays after the opening: the opening's end isn't its `onFinish`.
            playsAfter.add(el)
            const stop = watch(phase, (now) => {
              playsAfter.delete(el)
              if (now === 'entering') return
              stop()
              if (now === 'entered') join(entry, play)
            })
          }
        },
        { immediate: true, flush: 'post' },
      ),
    )

  // A leaving element is detached from Vue's render, so a template binding can't mark it: we do.
  const LEAVING = 'data-ui-leaving'

  // No animation this time: motion off, or its code couldn't load (offline, a flaky network).
  function enterNow(done: () => void) {
    cancel()
    phase.value = 'entered'
    done()
    options.onAfterEnter?.()
  }
  function leaveNow(done: () => void) {
    cancel()
    phase.value = 'left'
    done()
    options.onAfterLeave?.()
  }

  let fromServer = false
  let mounted = false
  // Past its first render: hydration runs inside the same mount as this setup, so an enter after
  // this microtask is a real open. Not onMounted: in Vapor getCurrentInstance() is the VDOM
  // component rendering it, or nothing, so the hook would never fire for this one.
  queueMicrotask(() => (mounted = true))
  function enter(el: Element, done: () => void) {
    el.removeAttribute(LEAVING)
    leaving = null
    // Hidden by v-show (forceMount, mounted closed): nothing to see, so its first open plays.
    if (
      resolved.value.off ||
      pageHidden() ||
      fromServer ||
      (el as HTMLElement).style.display == 'none'
    ) {
      fromServer = false
      return enterNow(done)
    }
    const ready = engine()
    if (ready) return ready.enter(el, done)
    // Not loaded yet (opened the instant it mounted): keep it hidden meanwhile, then hand over. The
    // runtime sets its own starting look a microtask later, before anything paints.
    const hidden = el.animate([{ opacity: 0 }, { opacity: 0 }], {
      id: PRESENCE_ID,
      duration: 1,
      fill: 'forwards',
    })
    load().then(
      (ready) => {
        hidden.cancel()
        ready.enter(el, done)
      },
      () => {
        // Couldn't load: open at once rather than stay hidden.
        hidden.cancel()
        enterNow(done)
      },
    )
  }
  // A leave in flight, so an unmount mid-exit can still let Vue remove the element.
  let leaving: (() => void) | null = null
  function leave(el: Element, finish: () => void) {
    el.setAttribute(LEAVING, '')
    const done = () => {
      leaving = null
      finish()
    }
    leaving = done
    if (resolved.value.off || pageHidden()) return leaveNow(done)
    const ready = engine()
    if (ready) return ready.leave(el, done)
    load().then(
      (ready) => ready.leave(el, done),
      () => leaveNow(done),
    )
  }
  function cancel() {
    engines.css?.cancel()
    engines.runtime?.cancel()
  }

  const transition = computed(() =>
    resolved.value.custom || resolved.value.off || options.owns?.()
      ? {
          css: false,
          // Already on the page as it enters, before the component has even mounted: hydration,
          // the server rendered it open. (Shown again later by v-show, it's on the page too.)
          onBeforeEnter: (el: Element) => (fromServer = !mounted && el.isConnected),
          onEnter: enter,
          onLeave: leave,
          onEnterCancelled: cancel,
          onLeaveCancelled: () => {
            leaving = null
            cancel()
          },
        }
      : { css: true },
  )

  function target(name: string) {
    return (raw: unknown) => {
      const el = refElement(raw)
      // Stamped now, collected when it enters or leaves (the root's marker may not be on yet).
      if (!el || el.getAttribute(TARGET_ATTR) === name) return
      el.setAttribute(TARGET_ATTR, name)
      armEnter(el, elementCallback(el, 'onAfterEnter'), elementCallback(el, 'onStart'))
    }
  }

  onScopeDispose(() => {
    cancel()
    // Unmounted mid-exit: finish it, or Vue keeps the faded-out element in the page for good.
    leaving?.()
    engines.css?.dispose?.()
    engines.runtime?.dispose?.()
    for (const part of Object.values(options.parts()))
      for (const animation of part?.getAnimations?.() ?? [])
        if (animation.id === PRESENCE_ID) animation.cancel()
  })

  return { transition, target, phase, presenceAttrs: { [PRESENCE_ATTR]: '' }, resolved, swap }
}
