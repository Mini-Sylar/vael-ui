import { nextTick, onMounted, onScopeDispose, shallowRef } from 'vue'
import type { ShallowRef } from 'vue'
import { prefersReducedMotion } from './dom'
import { injectDefaults } from '../config'
import { motionOffAt } from '../motion/styleHolder'
import type { MotionValues } from '../motion/types'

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
   * motion and a ConfigProvider with `motion: false` switch at once.
   */
  setMode: (mode: ColorSchemeMode, reveal?: ColorSchemeRevealOptions) => void
}

const OLD = '::view-transition-old(root)'
const NEW = '::view-transition-new(root)'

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
}
let playing: Playing | undefined

// One document, one scheme: in the browser every call shares these, so a header toggle and a
// settings page stay in step. The server makes fresh ones per call, so requests never share.
let shared: SchemeState | undefined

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
  // What the page shows: its own choice, else the system's.
  const pageScheme = () => {
    const set = document.documentElement.dataset.theme
    return set === 'light' || set === 'dark' ? set : query?.matches ? 'dark' : 'light'
  }

  const resolve = (value: ColorSchemeMode): 'light' | 'dark' =>
    value !== 'system' ? value : options.local ? pageScheme() : query?.matches ? 'dark' : 'light'

  function apply() {
    if (options.local) resolvedMode.value = mode.value === 'system' ? pageScheme() : mode.value
    else if (mode.value === 'system') {
      delete document.documentElement.dataset.theme
      resolvedMode.value = query?.matches ? 'dark' : 'light'
    } else {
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
      }
      return
    }
    // Inside the switch, so a reveal pictures the old scheme first (a section reads `mode` itself).
    const commit = () => {
      mode.value = next
      apply()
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
      return
    }
    const { x, y } = revealPoint(reveal?.from)
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
    const html = document.documentElement
    // Switches inside a View Transition, then hands `play` the browser's own animations of it.
    // `play` returns what it animates, so a click mid-switch can turn those back.
    const run = (play: (root: Animation[], done: Promise<unknown>) => Animation[] | void) => {
      // One still on screen (another toggle's) stops here, before it can paint this one.
      if (playing) for (const move of [...playing.moves, playing.hold]) move?.cancel()
      const own: Playing = {
        owner: mode,
        moves: [],
        from: resolvedMode.value,
        to: resolve(next),
        back: false,
        want: next,
      }
      playing = own
      // Settles on what was asked for last, the scheme under it first, so the end shows no jump.
      const settle = async () => {
        if (mode.value === own.want) return
        mode.value = own.want
        apply()
        await nextTick()
      }
      const transition = doc.startViewTransition!(async () => {
        commit()
        // Asked back before it started: it still shows the way back.
        if (own.back) resolvedMode.value = resolve(own.want)
        await nextTick()
      })
      const shown = transition.ready.then(() => {
        const moves = play(
          document
            .getAnimations()
            .filter((animation) =>
              [OLD, NEW].includes((animation.effect as KeyframeEffect | null)?.pseudoElement ?? ''),
            ),
          transition.finished,
        )
        // Your own CSS plays it: nothing to turn, so it ends where it was going.
        if (!moves?.length) {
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
          await Promise.all(moves.map((move) => move.finished))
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
        if (playing === own) playing = undefined
        void settle()
      })
    }
    // Yours, instead of the circle or any CSS of the page's own. The engine loads first, so no
    // frame shows without it.
    if (motion && (motion.initial || motion.exit)) {
      void import('../motion/pseudo').then(({ animatePseudo }) =>
        run((root, done) => {
          for (const animation of root) animation.cancel()
          const runs = [
            ...animatePseudo(html, NEW, motion.initial?.new ?? {}, timing, 'in'),
            ...animatePseudo(html, OLD, motion.exit?.old ?? {}, timing, 'out'),
          ]
          // Both turn and scale about the point it starts from, unless given their own origin.
          const end = Math.max(
            0,
            ...runs.map((each) => Number(each.effect?.getComputedTiming().endTime ?? 0)),
          )
          for (const [pseudoElement, values] of [
            [OLD, motion.exit?.old],
            [NEW, motion.initial?.new],
          ] as const)
            if (!values?.transformOrigin)
              html.animate(
                { transformOrigin: [`${x}px ${y}px`, `${x}px ${y}px`] },
                { duration: end, pseudoElement },
              )
          // Held at their ends until the switch is over, then gone: the next one starts clean.
          void done.then(() => runs.forEach((each) => each.cancel()))
          return runs
        }),
      )
      return
    }
    run((root) => {
      // The page animates these in its own CSS: that plays instead of the circle.
      if (!root.every(fromBrowser)) return
      // Drop the browser's crossfade, so the new scheme only shows inside the growing circle.
      for (const animation of root) animation.cancel()
      return [
        html.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
          // Held at either end: turned back to nothing, it stays hidden until the switch is undone.
          { ...timing, fill: 'both', pseudoElement: NEW },
        ),
      ]
    })
  }

  onMounted(() => {
    const saved = options.persist?.get()
    if (saved === 'light' || saved === 'dark') mode.value = saved
    apply()

    const onChange = () => apply()
    query?.addEventListener('change', onChange)
    onScopeDispose(() => query?.removeEventListener('change', onChange))
    // A local scheme on system follows the page, whatever switches it.
    if (options.local) {
      const page = new MutationObserver(onChange)
      page.observe(document.documentElement, { attributeFilter: ['data-theme'] })
      onScopeDispose(() => page.disconnect())
    }
  })

  return { mode, resolvedMode, setMode }
}
