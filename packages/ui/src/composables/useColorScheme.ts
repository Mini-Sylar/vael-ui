import {
  getCurrentInstance,
  getCurrentScope,
  nextTick,
  onMounted,
  onScopeDispose,
  shallowRef,
  watch,
} from 'vue'
import type { MaybeRefOrGetter, ShallowRef } from 'vue'
import { prefersReducedMotion } from './dom'
import { syncThemeColor } from './themeColorSync'
import { holdColorFades } from './colorFades'
import { injectDefaults } from '../config'
import { motionOffAt } from '../motion/styleHolder'
import type { MotionResult, MotionValues } from '../motion/types'

export type ColorSchemeMode = 'system' | 'light' | 'dark'

export interface UseColorSchemeOptions {
  /** The mode until `persist.get()` is read on mount. In the browser every call shares one state, so the first call's `initial` sets it. */
  initial?: ColorSchemeMode
  /** Structural, like ConfigProvider's `i18n` — swap in cookies, a store, whatever. Defaults to no persistence. */
  persist?: {
    get: () => string | null
    set: (mode: ColorSchemeMode | null) => void
  }
  /**
   * Your own transition for every switch from this call, instead of the circle. `false` switches at
   * once. A switch's own `motion` overrides it.
   */
  motion?: ColorSchemeMotion | false
  /**
   * A scheme of its own, for one section instead of the page: `<html>` is left alone, and `mode`
   * goes to that section's ConfigProvider (`:color-scheme="mode"`). `'system'` follows the page.
   * `persist`, `setMode` and its reveal work as they do for the page.
   */
  local?: boolean
  /**
   * Keeps the page's `theme-color` meta, the colour of the browser's toolbar and of an installed
   * app's status bar, on a colour, darkened under an open Dialog, Drawer or BottomSheet's backdrop
   * as it fades. `true` uses the page's own background (`<body>`'s, else `<html>`'s); a string, ref
   * or getter is any CSS colour, `var()` included, such as the colour at the top of the current
   * screen. One call owns it: the first that passes it. A `local` call ignores it.
   */
  themeColor?: true | MaybeRefOrGetter<string>
}

/**
 * A switch's transition, written like a component's `motion`: the new scheme enters from
 * `initial.new`, the old page leaves to `exit.old`, both about where it starts. With neither, the
 * circle plays on this timing. `{ exit: { old: { scale: 0 } } }`
 */
export interface ColorSchemeMotion {
  /** How long it takes, in ms. Defaults to the `--ui-duration-drawer` token (500 ms). */
  duration?: number
  /** Its CSS easing. Defaults to the `--ui-ease-drawer` token. */
  easing?: string
  initial?: { new?: MotionValues }
  exit?: { old?: MotionValues }
  /**
   * Your own code for the switch: a shader, a canvas, GSAP. It runs once the new scheme sits under
   * the old page's snapshot, and the switch lasts until what it returns finishes. Draw into
   * `layer`, which shows above both snapshots. Animate the snapshots with `pseudoElement:
   * '::view-transition-new(root)'` or `'::view-transition-old(root)'` on `<html>`; the new one is
   * drawn above the old, so a mask that reveals it goes on the new one.
   */
  enter?: (context: ColorSchemeContext) => MotionResult
}

/** What `motion.enter` gets. */
export interface ColorSchemeContext {
  /** A full-screen element above both snapshots, empty and gone once the switch ends. */
  layer: HTMLElement
  /** Aborts when the switch is cut short, such as by a second click. */
  signal: AbortSignal
  /** Where the switch starts, in px from the viewport's top left. */
  from: { x: number; y: number }
  /** The scheme it switches to. */
  scheme: 'light' | 'dark'
  /** The switch's duration, in ms. */
  duration: number
  /** The switch's CSS easing. */
  easing: string
}

/** A switch under way: the View Transition's own two promises. */
export interface ColorSchemeSwitch {
  /** Resolves once the switch shows, and at once when it switches without one. */
  ready: Promise<void>
  /** Resolves once the switch is over and the scheme settled. */
  finished: Promise<void>
}

export interface ColorSchemeRevealOptions {
  /** Where it spreads from: the click or tap, an element's centre, or a point. Unset: the screen's centre. */
  from?: Event | Element | { x: number; y: number }
  /** How long the switch takes, in ms. Defaults to the `--ui-duration-drawer` token (500 ms). */
  duration?: number
  /** Its CSS easing. Defaults to the `--ui-ease-drawer` token (`cubic-bezier(0.32, 0.72, 0, 1)`). */
  easing?: string
  /** This switch's transition, over the one given to `useColorScheme`. `false` switches at once. */
  motion?: ColorSchemeMotion | false
}

export interface UseColorSchemeReturn {
  mode: ShallowRef<ColorSchemeMode>
  resolvedMode: ShallowRef<'light' | 'dark'>
  /**
   * Switches the scheme. With `reveal`, or a `motion` given to `useColorScheme`, it plays that or
   * the circle from `reveal.from` (a View Transition). Your own CSS animation on `::view-transition-old(root)` or
   * `::view-transition-new(root)` replaces the circle. Browsers without View Transitions, reduced
   * motion and a ConfigProvider with `motion: false` switch at once. Returns its `ready` and
   * `finished` promises, to start and stop your own effect with the switch.
   */
  setMode: (mode: ColorSchemeMode, reveal?: ColorSchemeRevealOptions) => ColorSchemeSwitch
}

const OLD = '::view-transition-old(root)'
const NEW = '::view-transition-new(root)'
// The name `motion.enter`'s layer carries, so it shows live above the snapshots. Without a layer, a
// clear pixel at the viewport's top left has it, to be found on the snapshots by.
const LAYER = 'ui-color-scheme-layer'
const SETTLED: ColorSchemeSwitch = { ready: Promise.resolve(), finished: Promise.resolve() }

type ViewTransitionDocument = Document & {
  startViewTransition?: (update: () => Promise<void> | void) => { ready: Promise<void> }
}

function revealPoint(
  from: ColorSchemeRevealOptions['from'] = { x: innerWidth / 2, y: innerHeight / 2 },
): { x: number; y: number } {
  if (from instanceof Element) {
    const rect = from.getBoundingClientRect()
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
  }
  if (from instanceof Event) {
    const point = from as Partial<MouseEvent>
    // A keyboard press has no pointer position, so it spreads from the control itself.
    if (point.clientX || point.clientY) return { x: point.clientX!, y: point.clientY! }
    if (from.currentTarget instanceof Element) return revealPoint(from.currentTarget)
    if (from.target instanceof Element) return revealPoint(from.target)
    return { x: innerWidth / 2, y: innerHeight / 2 }
  }
  return from
}

// Where the viewport lies on the snapshots, and their size. A phone's snapshots reach under the
// browser's toolbars: the viewport starts lower on them, and they end below it.
function snapshotPlace() {
  const html = document.documentElement
  const box = getComputedStyle(html, '::view-transition')
  const { transform } = getComputedStyle(html, `::view-transition-group(${LAYER})`)
  const at = new DOMMatrix(transform.startsWith('matrix') ? transform : undefined)
  return {
    left: at.e,
    top: at.f,
    width: Math.max(innerWidth, Number.parseFloat(box.width) || 0),
    height: Math.max(innerHeight, Number.parseFloat(box.height) || 0),
  }
}

// The element the reveal starts on: its ConfigProvider's motion setting and tokens apply.
function revealSource(from: ColorSchemeRevealOptions['from']): Element {
  if (!from) return document.documentElement
  const candidates =
    from instanceof Element
      ? [from]
      : from instanceof Event
        ? [from.currentTarget, from.target]
        : [document.elementFromPoint(from.x, from.y)]
  return candidates.find((el) => el instanceof Element) ?? document.documentElement
}

// The browser's own View Transition animations (the crossfade), not the page's.
const fromBrowser = (animation: Animation) =>
  animation instanceof CSSAnimation && animation.animationName.startsWith('-ua-')

// The drawer's motion tokens where the reveal starts, so a theme or ConfigProvider retimes it.
function revealTiming(el: Element, reveal: { duration?: number; easing?: string }) {
  const style = getComputedStyle(el)
  const token = style.getPropertyValue('--ui-duration-drawer').trim()
  const ms = Number.parseFloat(token) * (token.endsWith('ms') ? 1 : 1000)
  return {
    duration: reveal.duration ?? (Number.isNaN(ms) ? 500 : ms),
    easing:
      reveal.easing ??
      (style.getPropertyValue('--ui-ease-drawer').trim() || 'cubic-bezier(0.32, 0.72, 0, 1)'),
  }
}

type SchemeState = {
  mode: ShallowRef<ColorSchemeMode>
  resolvedMode: ShallowRef<'light' | 'dark'>
}
// The switch on screen now, document-wide: a click mid-switch turns it back from where it is.
type Playing = {
  // Whose switch it is: a section's toggle doesn't turn the page's.
  owner: ShallowRef<ColorSchemeMode>
  moves: Animation[]
  // Keeps the transition up while it turns back, until the scheme under it is changed back too.
  hold?: Animation
  from: 'light' | 'dark'
  to: 'light' | 'dark'
  back: boolean
  // The mode it settles on: the last one asked for.
  want: ColorSchemeMode
  // `motion.enter`'s run: what holds the switch, and how a second click stops it.
  until?: Promise<unknown>
  abort?: AbortController
  result: ColorSchemeSwitch
}
let playing: Playing | undefined
// The last View Transition, until the browser has ended it.
let onScreen: Promise<void> | undefined

// One document, one scheme: in the browser every call shares these, so a header toggle and a
// settings page stay in step. The server makes fresh ones per call, so requests never share.
let shared: SchemeState | undefined
// The call that keeps `theme-color`: one per document.
let themeColorOwner: object | undefined

export function useColorScheme(options: UseColorSchemeOptions = {}): UseColorSchemeReturn {
  const query =
    typeof window === 'undefined' ? null : window.matchMedia('(prefers-color-scheme: dark)')

  const create = (): SchemeState => {
    const initial = options.initial ?? 'system'
    return {
      mode: shallowRef<ColorSchemeMode>(initial),
      // From `initial` too, so the first render (and server HTML) already matches an explicit choice.
      resolvedMode: shallowRef(
        initial === 'system' ? (query?.matches ? 'dark' : 'light') : initial,
      ),
    }
  }
  const { mode, resolvedMode } =
    typeof window === 'undefined' || options.local ? create() : (shared ??= create())
  const defaults = injectDefaults()
  // A store's own scope outlives the component that first used it.
  const scope = getCurrentScope()
  // What the page shows: its own choice, else the system's.
  const pageScheme = () => {
    const set = document.documentElement.dataset.theme
    return set === 'light' || set === 'dark' ? set : query?.matches ? 'dark' : 'light'
  }

  const resolve = (value: ColorSchemeMode): 'light' | 'dark' =>
    value !== 'system' ? value : options.local ? pageScheme() : query?.matches ? 'dark' : 'light'

  function apply(until?: Promise<void>) {
    if (options.local) resolvedMode.value = mode.value === 'system' ? pageScheme() : mode.value
    else if (mode.value === 'system') {
      if (document.documentElement.dataset.theme) holdColorFades(document.documentElement, until)
      delete document.documentElement.dataset.theme
      resolvedMode.value = query?.matches ? 'dark' : 'light'
    } else {
      if (document.documentElement.dataset.theme !== mode.value)
        holdColorFades(document.documentElement, until)
      document.documentElement.dataset.theme = mode.value
      resolvedMode.value = mode.value
    }
  }

  function setMode(next: ColorSchemeMode, reveal?: ColorSchemeRevealOptions) {
    options.persist?.set(next === 'system' ? null : next)
    // A click mid-switch never starts another: it turns this one, from where it is, toward what
    // was asked for last. `resolvedMode` says so at once, so a toggle reads where it's going.
    if (playing?.owner === mode) {
      const own = playing
      own.want = next
      resolvedMode.value = resolve(next)
      if (resolvedMode.value !== (own.back ? own.from : own.to)) {
        own.back = !own.back
        for (const move of own.moves) move.reverse()
        // Your own code can't play backwards: it stops, and the switch settles on this ask.
        own.abort?.abort()
      }
      return own.result
    }
    // Inside the switch, so a reveal pictures the old scheme first (a section reads `mode` itself).
    const commit = (until?: Promise<void>) => {
      mode.value = next
      apply(until)
    }
    const doc = document as ViewTransitionDocument
    // This switch's motion, else this call's; with either, it plays without a `reveal`.
    const motion = reveal?.motion ?? options.motion
    const source = (reveal || motion) && revealSource(reveal?.from)
    const quiet =
      !source ||
      motion === false ||
      prefersReducedMotion() ||
      defaults?.value.motion === false ||
      motionOffAt(source)
    const timing = quiet
      ? undefined
      : revealTiming(source, {
          duration: reveal?.duration ?? motion?.duration,
          easing: reveal?.easing ?? motion?.easing,
        })
    // Without View Transitions, or at zero duration (motion tokens turned off), it switches at once.
    if (!timing || !(timing.duration > 0) || !doc.startViewTransition) {
      commit()
      return SETTLED
    }
    let shownNow!: () => void
    let over!: () => void
    const result: ColorSchemeSwitch = {
      ready: new Promise((done) => (shownNow = done)),
      finished: new Promise((done) => (over = done)),
    }
    const { x, y } = revealPoint(reveal?.from)
    const html = document.documentElement
    // Switches inside a View Transition, then hands `play` the browser's own animations of it.
    // `play` returns what it animates, so a click mid-switch can turn those back.
    const run = (
      play: (
        root: Animation[],
        place: ReturnType<typeof snapshotPlace>,
        done: Promise<unknown>,
        own: Playing,
      ) => Animation[] | void,
      layer?: HTMLElement,
    ) => {
      // One still on screen (another toggle's) stops here, before it can paint this one.
      if (playing) {
        for (const move of [...playing.moves, playing.hold]) move?.cancel()
        playing.abort?.abort()
      }
      const own: Playing = {
        owner: mode,
        moves: [],
        from: resolvedMode.value,
        to: resolve(next),
        back: false,
        want: next,
        result,
      }
      playing = own
      // In the page before the old snapshot is taken, so the browser shows it live above both.
      const marked = layer ?? document.createElement('div')
      if (!layer)
        marked.style.cssText = `position:fixed;inset:0 auto auto 0;width:1px;height:1px;pointer-events:none;view-transition-name:${LAYER}`
      document.body.append(marked)
      // Settles on what was asked for last, the scheme under it first, so the end shows no jump.
      const settle = async () => {
        if (mode.value === own.want) return
        mode.value = own.want
        apply()
        await nextTick()
      }
      // One still ending (its circle done, the browser not yet): this starts after it, or the
      // browser would skip it and flash its old snapshot.
      const begin = () => {
        // Another switch took over while this one waited: it never shows.
        if (playing !== own) return void (marked.remove(), shownNow(), over())
        const transition = doc.startViewTransition!(async () => {
          commit(ended)
          // Asked back before it started: it still shows the way back.
          if (own.back) resolvedMode.value = resolve(own.want)
          await nextTick()
        })
        const ended: Promise<void> = (onScreen = transition.finished
          .catch(() => {})
          .then(() => {
            if (onScreen === ended) onScreen = undefined
          }))
        // However it ends, the layer goes and `finished` resolves, after the scheme is settled.
        void transition.finished
          .catch(() => {})
          .then(() => {
            marked.remove()
            // Whatever your code left on the snapshots goes with them, unless a new switch is on.
            if (!playing || playing === own)
              for (const animation of document.getAnimations())
                if (
                  String((animation.effect as KeyframeEffect | null)?.pseudoElement).startsWith(
                    '::view-transition',
                  )
                )
                  animation.cancel()
            over()
          })
        const shown = transition.ready.then(() => {
          shownNow()
          const pseudo = (animation: Animation) =>
            (animation.effect as KeyframeEffect | null)?.pseudoElement ?? ''
          const place = snapshotPlace()
          // The layer shows as drawn, without the browser's crossfade.
          for (const animation of document.getAnimations())
            if (pseudo(animation).includes(LAYER)) animation.cancel()
          const moves =
            play(
              document
                .getAnimations()
                .filter((animation) => [OLD, NEW].includes(pseudo(animation))),
              place,
              transition.finished,
              own,
            ) ?? []
          // Your own CSS plays it: nothing to turn, so it ends where it was going.
          if (!moves.length && !own.until) {
            void transition.finished.then(() => {
              if (playing === own) playing = undefined
              void settle()
            })
            return
          }
          own.moves = moves
          const hold = (own.hold = html.animate(
            { opacity: [1, 1] },
            { duration: 60_000, pseudoElement: OLD },
          ))
          if (own.back) for (const move of moves) move.reverse()
          // However it ends (played out, cut short), nothing is left behind.
          void transition.finished.then(() => {
            for (const move of moves) move.cancel()
            hold.cancel()
            if (playing === own) playing = undefined
          })
          const end = async () => {
            await Promise.all([...moves.map((move) => move.finished), own.until])
            if (playing !== own) return
            // Turned again since: wait for the new end.
            if (moves.some((move) => move.playState !== 'finished')) return void end()
            playing = undefined
            await settle()
            // Gone in the same step the switch ends: one held at its end would paint the next switch.
            for (const move of moves) move.cancel()
            hold.cancel()
          }
          void end()
        })
        // Cut short before it played (the browser skipped it): still land on the last ask.
        shown.catch(() => {
          shownNow()
          if (playing === own) playing = undefined
          void settle()
        })
      }
      if (onScreen) void onScreen.then(begin)
      else begin()
    }
    // Yours, instead of the circle or any CSS of the page's own. The engine loads first, so no
    // frame shows without it.
    if (motion && (motion.initial || motion.exit || motion.enter)) {
      const layer = motion.enter && document.createElement('div')
      if (layer)
        layer.style.cssText = `position:fixed;inset:0;pointer-events:none;view-transition-name:${LAYER}`
      void import('../motion/pseudo').then(({ animatePseudo }) =>
        run((root, place, done, own) => {
          for (const animation of root) animation.cancel()
          if (motion.enter && layer) {
            own.abort = new AbortController()
            // A promise, an animation or nothing; a hook that throws ends the switch at once.
            own.until = Promise.resolve()
              .then(() =>
                motion.enter!({
                  layer,
                  signal: own.abort!.signal,
                  from: { x, y },
                  scheme: own.to,
                  duration: timing.duration,
                  easing: timing.easing,
                }),
              )
              .then((ran): unknown => (ran instanceof Animation ? ran.finished : ran))
              .catch(() => {})
          }
          const runs = [
            ...animatePseudo(html, NEW, motion.initial?.new ?? {}, timing, 'in'),
            ...animatePseudo(html, OLD, motion.exit?.old ?? {}, timing, 'out'),
          ]
          // Both turn and scale about the point it starts from, unless given their own origin.
          const end = Math.max(
            0,
            ...runs.map((each) => Number(each.effect?.getComputedTiming().endTime ?? 0)),
          )
          const origin = `${x + place.left}px ${y + place.top}px`
          for (const [pseudoElement, values] of [
            [OLD, motion.exit?.old],
            [NEW, motion.initial?.new],
          ] as const)
            if (!values?.transformOrigin)
              html.animate({ transformOrigin: [origin, origin] }, { duration: end, pseudoElement })
          // Held at their ends until the switch is over, then gone: the next one starts clean.
          void done.then(() => runs.forEach((each) => each.cancel()))
          return runs
        }, layer || undefined),
      )
      return result
    }
    run((root, place) => {
      // The page animates these in its own CSS: that plays instead of the circle.
      if (!root.every(fromBrowser)) return
      // Drop the browser's crossfade, so the new scheme only shows inside the growing circle.
      for (const animation of root) animation.cancel()
      const [left, top] = [x + place.left, y + place.top]
      // A little past the farthest corner: the curve's slow tail then ends off screen, not in the corners.
      const radius =
        Math.hypot(Math.max(left, place.width - left), Math.max(top, place.height - top)) * 1.02
      const at = `${left}px ${top}px`
      return [
        html.animate(
          { clipPath: [`circle(0px at ${at})`, `circle(${radius}px at ${at})`] },
          // Held at either end: turned back to nothing, it stays hidden until the switch is undone.
          { ...timing, fill: 'both', pseudoElement: NEW },
        ),
      ]
    })
    return result
  }

  // Hydrating, it starts on what the server rendered and follows from mount: Vue leaves an attribute
  // the two disagree on as the server wrote it.
  const instance = getCurrentInstance()
  const shown = { mode, resolvedMode }
  if (instance?.vnode?.el && typeof window !== 'undefined') {
    const initial = options.initial ?? 'system'
    shown.mode = shallowRef(initial)
    shown.resolvedMode = shallowRef(initial === 'dark' ? 'dark' : 'light')
    onMounted(() =>
      watch(
        [mode, resolvedMode],
        () => {
          shown.mode.value = mode.value
          shown.resolvedMode.value = resolvedMode.value
        },
        { flush: 'sync', immediate: true },
      ),
    )
  }

  // On mount, so the server's HTML and the first client render agree. Outside a component (a store
  // made in main.ts, a plain module) there is nothing to hydrate: it starts at once.
  function start() {
    const saved = options.persist?.get()
    if (saved === 'light' || saved === 'dark') mode.value = saved
    apply()

    const { themeColor } = options
    if (themeColor !== undefined && !options.local && !themeColorOwner) {
      const owner = (themeColorOwner = {})
      const own = () => {
        syncThemeColor(themeColor, resolvedMode)
        onScopeDispose(() => {
          if (themeColorOwner === owner) themeColorOwner = undefined
        }, true)
      }
      const host = scope ?? getCurrentScope()
      if (host) host.run(own)
      else own()
    }

    const onChange = () => apply()
    query?.addEventListener('change', onChange)
    onScopeDispose(() => query?.removeEventListener('change', onChange), true)
    // A local scheme on system follows the page, whatever switches it.
    if (options.local) {
      const page = new MutationObserver(onChange)
      page.observe(document.documentElement, { attributeFilter: ['data-theme'] })
      onScopeDispose(() => page.disconnect(), true)
    }
  }
  if (instance) onMounted(start)
  else if (typeof window !== 'undefined') start()

  return { ...shown, setMode }
}
