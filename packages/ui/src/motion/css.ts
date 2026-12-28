// The CSS engine: static motion (values, springs, per-value timing, stagger, `after` chains) played
// by the browser's own transitions. JS writes inline styles and waits; nothing is !important, which
// would keep a close off the compositor. Hooks, steps and keyframe arrays go to the runtime.
import { smoothSprings, wipe } from './smooth'
import { cssDuration, cssEasing } from './ease'
import { nextTick } from 'vue'
import { pageHidden, prefersReducedMotion } from '../composables/dom'
import { settleFor, springArrival, springEasing, springOf } from './springEasing'
import type { ResolvedMotion } from './context'
import type { Runner, RunnerHost } from './host'
import {
  cssCanPlay,
  isTimed,
  ownTiming,
  partDelays,
  plain,
  SHELL,
  staggerAt,
  targetCanPlay,
  valuesAt,
} from './playable'
import type * as Morph from './morph'
import { collectEntries } from './presence'
import { exitOf, targetsOf } from './targets'
import { holdUnseen } from './ids'
import type { TargetGroup } from './targets'
import { DEFAULT_SPRING } from './springNames'
import type { MotionTiming, MotionValues, Spring } from './types'
import { dev } from './warn'
import { loading } from './styleKey'
import { started } from './finish'

const PROPS = [
  'opacity',
  'translate',
  'scale',
  'rotate',
  'filter',
  'clip-path',
  'background-color',
  'color',
] as const
type Prop = (typeof PROPS)[number]
const MOVES = new Set<Prop>(['translate', 'scale', 'rotate', 'clip-path'])
const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)'
const FADE_CAP = 250
const SAFETY_CAP = 3000
const QUIET_EXIT: MotionValues = { opacity: 0, scale: '0.97' }
const QUIET_FADE: MotionValues = { opacity: 0 }
const NO_CLIP = 'inset(0px)'
interface Timed {
  easing: string
  duration: number
  /** When it first reaches its place (ms), for `after`. */
  arrival: number
  /** A duration or easing you gave: a fade alone keeps it. */
  given?: boolean
}
type Plan = Partial<Record<Prop, { value: string; timing?: MotionTiming; delay: number }>>

const px = (v: unknown) => (typeof v === 'number' ? `${v}px` : String(v ?? 0))

/** A duration (`var(--ui-duration-enter)`, its fallback form, or `'200ms'`) in ms, read where it applies. */
function tokenMs(el: Element, token: string): number {
  const match = /^var\((--[\w-]+)(?:,\s*(.+))?\)$/.exec(token.trim())
  const value = match ? getComputedStyle(el).getPropertyValue(match[1]!).trim() : token.trim()
  if (match && !value && match[2]) return tokenMs(el, match[2])
  const n = Number.parseFloat(value)
  if (!Number.isFinite(n)) return 300
  return value.endsWith('ms') ? n : n * 1000
}

function timing(el: Element, t: MotionTiming, fallback: Spring, distance = 0): Timed {
  if (t.duration !== undefined || t.easing !== undefined) {
    const raw = t.duration ?? 'var(--ui-duration-enter)'
    const duration = typeof raw === 'number' ? raw : tokenMs(el, cssDuration(raw))
    // An easing token stays a var(): the browser resolves it where the transition applies.
    // A list of easings is for keyframes, which this engine never plays: linear stands in.
    const easing = Array.isArray(t.easing) ? 'linear' : t.easing ? cssEasing(t.easing) : EASE_OUT
    return { easing, duration, arrival: duration, given: true }
  }
  const spring = springOf((t.spring as Spring | undefined) ?? fallback)
  return { ...springEasing(spring, 0, settleFor(distance)), arrival: springArrival(spring) }
}
// How far its values move it, in px: a long move's spring settles to the pixel.
const travel = (values: MotionValues) =>
  Math.max(
    Math.abs(Number.parseFloat(String(plain(values.x))) || 0),
    Math.abs(Number.parseFloat(String(plain(values.y))) || 0),
  )

/** MotionValues → one CSS value per property this engine owns. */
function plan(values: MotionValues, rtl: boolean): Plan {
  const out: Plan = {}
  const at = (key: string) => (values as Record<string, unknown>)[key]
  const extra = (raw: unknown) =>
    isTimed(raw)
      ? {
          timing: ownTiming(raw) ? (raw as MotionTiming) : undefined,
          delay: raw.delay ?? 0,
        }
      : { delay: 0 }
  const put = (prop: Prop, key: string, shown = String(plain(at(key))), from = at(key)) => {
    out[prop] = { value: shown, ...extra(from) }
  }
  if ('x' in values || 'y' in values) {
    const x = plain(at('x')) ?? 0
    const mirrored = rtl && typeof x === 'number' ? -x : x
    put(
      'translate',
      'x',
      `${px(mirrored)} ${px(plain(at('y')) ?? 0)}`,
      isTimed(at('x')) ? at('x') : at('y'),
    )
  } else if ('translate' in values) put('translate', 'translate')
  if ('blur' in values) put('filter', 'blur', `blur(${px(plain(at('blur')))})`)
  else if ('filter' in values) put('filter', 'filter')
  for (const key of ['opacity', 'scale', 'rotate', 'clipPath', 'backgroundColor', 'color'])
    if (key in values) {
      const v = plain(at(key))
      // `rotate: 45` is degrees, as in the runtime engine.
      put(
        key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`) as Prop,
        key,
        key === 'rotate' && typeof v === 'number' ? `${v}deg` : String(v),
      )
    }
  if (prefersReducedMotion()) {
    // Movement and blur drop; opacity and colour stay.
    for (const prop of [...MOVES, 'filter'] as const) delete out[prop]
    // Movement dropped and no fade left: it fades instead of popping in or out.
    if (Object.keys(values).length && !out.opacity) out.opacity = { value: '0', delay: 0 }
  }
  return out
}

/** One element's next phase: the values to hold and its transition list. Reads only, no writes. */
interface Staged {
  values: Partial<Record<Prop, string>>
  transition: string
  /** Placed at its start: this engine's properties at once, the element's own transitions running. */
  place: string
}
function stage(
  el: HTMLElement,
  values: MotionValues,
  base: Timed,
  fallback: Spring,
  delayMs: number,
  leaving: boolean,
): Staged {
  const steps = plan(values, getComputedStyle(el).direction === 'rtl')
  if (process.env.NODE_ENV !== 'production') dev?.warnOwnTransition(el, Object.keys(steps))
  const exitMs = leaving ? tokenMs(el, 'var(--ui-duration-exit)') : 0
  const held: Staged['values'] = {}
  const moving = [...MOVES].some((prop) => steps[prop])
  // Colours only when they're yours to move: otherwise the part's own transitions for them stand.
  const list = PROPS.filter(
    (prop) => (prop !== 'background-color' && prop !== 'color') || steps[prop],
  ).map((prop) => {
    const own = steps[prop]
    if (own) held[prop] = own.value
    const t = own?.timing ? timing(el, own.timing, fallback) : base
    let { duration, easing } = t
    // Movement rides the spring, and a fade beside it lands with it; a fade alone eases. Leaving is
    // quick and quiet. Values timed on their own keep it.
    if (!own?.timing) {
      if (leaving) {
        // vael-ui's exit token: the built-in look's exits and yours agree, and themes can change it.
        duration = exitMs
        easing = EASE_OUT
      } else if (!moving && !base.given) {
        duration = Math.min(duration, FADE_CAP)
        easing = EASE_OUT
      }
    }
    const delay = Math.max(0, delayMs + (own?.delay ?? 0) * 1000)
    return `${prop} ${Math.round(duration)}ms ${easing} ${Math.round(delay)}ms`
  })
  // Its own transitions first, so those for what this engine doesn't move stand (the last wins).
  const own = ownTransition(el)
  const first = own ? [own] : []
  return {
    values: held,
    transition: [...first, ...list].join(', '),
    place: [...first, ...PROPS.map((prop) => `${prop} 0s`)].join(', '),
  }
}

// The element's own transitions, from its stylesheet: read before this engine writes its own.
const ownTransitions = new WeakMap<HTMLElement, string>()
function ownTransition(el: HTMLElement): string {
  const ours = written.get(el)?.transition
  if (!ours || el.style.getPropertyValue('transition') !== ours) {
    // Only entries that do something: a duration or a delay above 0.
    const own = getComputedStyle(el).transition.split(/,(?![^(]*\))/)
    ownTransitions.set(el, own.filter((e) => /(^|\s)[\d.]*[1-9][\d.]*m?s\b/.test(e)).join(','))
  }
  return ownTransitions.get(el) ?? ''
}

// The element's own inline styles, before the engine touched it: put back once it's done.
const STYLED = [...PROPS, 'transition'] as const
const before = new WeakMap<HTMLElement, Record<string, string>>()
// What the engine itself last wrote, so a value someone else set meanwhile (Vue's :style) is theirs.
const written = new WeakMap<HTMLElement, Record<string, string>>()
const keep = (el: HTMLElement) => {
  const own = before.get(el)
  if (!own) {
    before.set(el, Object.fromEntries(STYLED.map((p) => [p, el.style.getPropertyValue(p)])))
    return
  }
  // Already held (a replay over a replay): a value changed by someone else is its own now. Its
  // transition is the engine's own while it's held.
  const ours = written.get(el) ?? {}
  for (const prop of PROPS) {
    const now = el.style.getPropertyValue(prop)
    if (now !== (ours[prop] ?? own[prop])) own[prop] = now
  }
}
// Unchanged, left alone: removing a longhand that's empty would cut it out of a shorthand (an
// overlay's inline `background`), and the overlay would lose its colour.
const put = (el: HTMLElement, prop: string, value: string | undefined) => {
  if (el.style.getPropertyValue(prop) !== (value ?? '')) {
    if (value) el.style.setProperty(prop, value)
    else el.style.removeProperty(prop)
  }
  // As the browser stores it (`-30% 0px` is `-30%`): as written, it'd read as someone else's.
  const ours = written.get(el) ?? {}
  ours[prop] = el.style.getPropertyValue(prop)
  written.set(el, ours)
}
const hold = (el: HTMLElement, values: Staged['values']) => {
  for (const [prop, value] of Object.entries(values)) put(el, prop, value)
}
// What `v-animate`'s live values (live.ts) make now, by property: theirs, not the saved style.
const liveStyle = (el: HTMLElement) =>
  (el as HTMLElement & { _uiLiveStyle?: () => Record<string, string> })._uiLiveStyle?.()
// Back to its own values, with transitions on: each property transitions there.
const release = (el: HTMLElement) => {
  const own = before.get(el)
  const live = liveStyle(el)
  for (const prop of PROPS) put(el, prop, live?.[prop] ?? own?.[prop])
}
const clear = (el: HTMLElement) => {
  const own = before.get(el)
  el.removeAttribute('data-ui-m')
  // Already put back (two runs settling on one element): its own styles are there, leave them.
  if (!own) return
  const live = liveStyle(el)
  for (const prop of STYLED) put(el, prop, live?.[prop] ?? own[prop])
  before.delete(el)
  written.delete(el)
}

// Only what will end: transitions and finite, playing animations (a paused spinner never finishes).
const ending = (a: Animation) =>
  a.playState !== 'paused' &&
  a.playState !== 'finished' &&
  Number.isFinite(Number(a.effect?.getComputedTiming().endTime))
const finite = (root: Element) => root.getAnimations({ subtree: true }).filter(ending)
/** `finite` for many at once. A browser goes through everything animating on the page each time it's
 * asked, so a grid of cells asking one by one was quadratic. */
function finiteIn(roots: Element[]): Animation[][] {
  if (roots.length < 2) return roots.map(finite)
  const found = new Map(roots.map((root): [Element, Animation[]] => [root, []]))
  for (const tree of new Set(roots.map((root) => root.getRootNode())))
    for (const run of (tree as Element).getAnimations?.({ subtree: true }) ?? []) {
      if (!ending(run)) continue
      let at = (run.effect as KeyframeEffect | null)?.target
      for (; at; at = at.parentElement) found.get(at)?.push(run)
    }
  return roots.map((root) => found.get(root)!)
}
async function settle(root: Element, running = finite(root)): Promise<void> {
  const deadline = performance.now() + SAFETY_CAP
  // Base UI's useAnimationsFinished: wait for them, again if new ones appeared meanwhile.
  for (; running.length && performance.now() < deadline; running = finite(root)) {
    let cap: ReturnType<typeof setTimeout> | undefined
    await Promise.race([
      Promise.allSettled(running.map((a) => a.finished)),
      new Promise((resolve) => {
        cap = setTimeout(resolve, Math.max(0, deadline - performance.now()))
      }),
    ])
    // Not left to hold what it waited on for seconds after.
    clearTimeout(cap)
  }
}

let morphKit: Promise<typeof Morph> | undefined
const loadMorph = () => (morphKit ??= loading(import('./morph')))

// The runtime engine, kept once loaded: a replay that needs it starts in the same frame.
let runtimeLoaded: typeof import('./engine') | undefined

// Elements an opening or an appearance has already brought in.
const shown = new WeakSet<Element>()

/** What it looks like now, in the properties this engine moves. */
function lookOf(el: Element): MotionValues {
  const style = getComputedStyle(el)
  const look: Record<string, string> = { opacity: style.opacity }
  for (const key of ['translate', 'scale', 'rotate', 'filter', 'clipPath'] as const) {
    const value = style[key]
    if (value && value !== 'none') look[key] = value
  }
  return look as MotionValues
}

/**
 * An element's starting look, its own transitions left running. It only reads: the returned call
 * holds the look, and the one that returns lets it go. So many elements coming in together are all
 * read, then all written, and the browser works out their styles once.
 */
function bringIn(
  node: HTMLElement,
  values: MotionValues,
  t: Timed,
  spring: Spring,
  delay: number,
  restart = false,
) {
  shown.add(node)
  keep(node)
  const next = stage(node, values, t, spring, delay, false)
  // Its own clip, from its CSS: an inset it can wipe to, or none, which it can't.
  const unclipped = !!next.values['clip-path'] && getComputedStyle(node).clipPath === 'none'
  // Caught mid-close: carry on from what's on screen. A replay starts over, as a fromTo does.
  const placed = restart || !node.hasAttribute('data-ui-m')
  return () => {
    if (placed) {
      node.style.setProperty('transition', next.place)
      hold(node, next.values)
    }
    return () => {
      node.style.setProperty('transition', next.transition)
      node.setAttribute('data-ui-m', '')
      release(node)
      // A clip can't reach `none`: it wipes to no inset, and its own value returns once settled.
      if (unclipped && !node.style.getPropertyValue('clip-path')) put(node, 'clip-path', NO_CLIP)
    }
  }
}

interface Starting {
  el: HTMLElement
  /** It shows, and starts over from these. */
  over?: MotionValues
  hold: () => () => void
  until?: Promise<unknown>
  /** Let go: what's playing on it now. */
  begun: (running: Animation[]) => void
}
let gathering: Starting[] | undefined
/** Appearances started in `run` start as one: every look held, one style pass, all let go. */
export function together(run: () => unknown): void {
  if (gathering) return void run()
  const all: Starting[] = (gathering = [])
  try {
    run()
  } finally {
    gathering = undefined
    begin(all)
  }
}
function begin(all: Starting[]) {
  void smoothSprings()?.catch(() => {})
  wipe(all.flatMap(({ el, over }) => (over ? [[el, over]] : [])))
  const gos = all.map((each) => each.hold())
  // A style read, not offsetWidth: SVG elements have none, and the start look never applied.
  for (const { el } of all) void getComputedStyle(el).opacity
  const now = all.filter((each) => !each.until)
  all.forEach(({ el, until, begun }, i) => {
    if (!until) return gos[i]!()
    void until.then(() => {
      gos[i]!()
      begun(finite(el))
    })
  })
  const running = finiteIn(now.map(({ el }) => el))
  now.forEach(({ begun }, i) => begun(running[i]!))
}

// Appearances under way: a second caller (a swap and a join both bringing in the same view) waits
// for the one playing, instead of finding it shown and finishing before it's in.
const appearing = new WeakMap<Element, Promise<void>>()

/**
 * One element's appearance on its own: it joined a component that's already open, or it has no
 * component (a page's own v-animate). The same starting look and release as an opening.
 */
export function appear(...args: Parameters<typeof appearOnce>): Promise<void> {
  const [el, , , , , again] = args
  const under = appearing.get(el)
  if (under && !again) return under
  const run = appearOnce(...args)
  appearing.set(el, run)
  void run.finally(() => appearing.get(el) === run && appearing.delete(el))
  return run
}

async function appearOnce(
  el: HTMLElement,
  values: MotionValues,
  own: MotionTiming = {},
  spring: Spring = DEFAULT_SPRING,
  delayMs = 0,
  /** Played again (`replay`): even though it's been brought in. */
  again = false,
  /** Held at its start until this settles (`when: 'visible'`: scrolled into view). */
  until?: Promise<unknown>,
): Promise<void> {
  // Replayed under reduced motion: it's on screen already, so only a fade of its own plays.
  if (again && prefersReducedMotion())
    values = values.opacity === undefined ? {} : { opacity: values.opacity }
  // Already brought in by its component's opening: never twice, unless it's replayed.
  if (!Object.keys(values).length || (shown.has(el) && !again) || pageHidden()) return
  // Keyframes or properties CSS transitions here can't play (an SVG stroke drawing in): the runtime's.
  if (!cssCanPlay(values)) {
    shown.add(el)
    // Hidden while the runtime loads, so it never shows its end state first; a replay is on screen,
    // and once loaded it plays at once.
    const wait = again || runtimeLoaded ? undefined : holdUnseen(el)
    const runtime =
      runtimeLoaded ?? (await loading(import('./engine')).catch(() => void wait?.cancel()))
    // Couldn't load: shown as it ends.
    if (!runtime) return
    runtimeLoaded = runtime
    if (again) wipe([[el, values]])
    const timed = runtime.resolveTiming(el, own, spring)
    started(el, delayMs)
    const played = runtime.playValues(el, values, {
      direction: 'in',
      timing: timed,
      delay: delayMs / 1000,
    })
    wait?.cancel()
    return played
  }
  const start = bringIn(el, values, timing(el, own, spring, travel(values)), spring, delayMs, again)
  const running = await new Promise<Animation[]>((begun) =>
    together(() =>
      gathering!.push({ el, over: again ? values : undefined, hold: start, until, begun }),
    ),
  )
  started(el, delayMs)
  await settle(el, running)
  clear(el)
}

/** The CSS engine. `fallback` loads the runtime for motion this engine can't play. */
export function createCssEngine(host: RunnerHost, fallback: () => Promise<Runner>): Runner {
  let generation = 0
  // The element now entering, and the `done`s of repeat calls for it (v-if + v-show call enter twice).
  let enteringEl: Element | null = null
  let repeatDones: (() => void)[] = []
  let handedOver: Runner | undefined

  // Its morphs' state (the source it hides), from the morph kit once one plays.
  let held: Morph.MorphSession | undefined
  const morphOf = (m: ResolvedMotion) =>
    typeof m.morph === 'object' ? m.morph : { from: m.morph, hide: true }
  const morphSource = (m: ResolvedMotion): HTMLElement | null => {
    const { from } = morphOf(m)
    const source =
      from === 'trigger' ? host.trigger?.() : typeof from === 'function' ? from() : null
    return source instanceof HTMLElement && source.isConnected && !prefersReducedMotion()
      ? source
      : null
  }
  // A component that morphs fetches the morph kit as soon as it's set up.
  if (host.resolved().morph) void loadMorph().catch(() => {})
  const morphTiming = (m: ResolvedMotion, fallback: MotionTiming) =>
    ownTiming(m.timing) ? m.timing : fallback
  const parts = () =>
    Object.fromEntries(Object.entries(host.parts()).filter((e): e is [string, Element] => !!e[1]))
  // Each part's look as it leaves, sampled every frame: reopened before it's gone, a part Vue
  // replaced with a new element turns around from there instead of starting over.
  let leftAt: Map<string, { el: Element; look: MotionValues }> | undefined
  let leavingNow = false
  let cutShort = false
  const begin = (next: 'entering' | 'leaving') => {
    // Its own record: a wrapper may have moved the phase on already.
    cutShort = next === 'entering' && leavingNow
    leavingNow = next === 'leaving'
    enteringEl = null
    repeatDones = []
    host.phase.value = next
    return ++generation
  }
  function sampleWhileLeaving(id: number, own: Record<string, Element>) {
    const tick = () => {
      if (id !== generation || !leavingNow) return
      if (!Object.values(own).some((part) => part.isConnected)) return
      const now = new Map(leftAt)
      for (const [name, part] of Object.entries(own))
        if (part.isConnected) now.set(name, { el: part, look: lookOf(part) })
      leftAt = now
      // Read after the frame renders: its style is clean then, so the read doesn't force one.
      requestAnimationFrame(() => setTimeout(tick))
    }
    leftAt = undefined
    tick()
  }
  const playable = (groups: TargetGroup[]) => {
    const m = host.resolved()
    return (
      Object.values(m.initial).every(cssCanPlay) &&
      Object.values(m.exit).every(cssCanPlay) &&
      groups.every((g) => targetCanPlay(g.motion) && g.each.every(targetCanPlay))
    )
  }

  async function enter(el: Element, done: () => void) {
    if (enteringEl === el && host.phase.value === 'entering') {
      repeatDones.push(done)
      return
    }
    const id = begin('entering')
    void smoothSprings()?.catch(() => {})
    enteringEl = el
    const finish = () => {
      if (id !== generation) return
      host.phase.value = 'entered'
      enteringEl = null
      done()
      for (const repeat of repeatDones.splice(0)) repeat()
      host.onAfterEnter?.()
    }
    // Vapor sets refs on components after enter is called: wait for them (still before any paint).
    await nextTick()
    if (id !== generation) return
    const root = host.root()
    const groups = root
      ? targetsOf(collectEntries(root, host.resolved().targets), host.resolved())
      : []
    if (!playable(groups)) {
      // The runtime plays this; if it can't load, open at once. Held unseen while it loads, so the
      // panel never paints open and at rest first (released in the task its entrance starts).
      const wait = holdUnseen(el)
      handedOver = await fallback().catch(() => undefined)
      wait.cancel()
      if (id !== generation) return
      if (handedOver) handedOver.enter(el, finish)
      else finish()
      return
    }
    handedOver = undefined
    const m = host.resolved()
    const spring = m.spring ?? DEFAULT_SPRING
    const own = parts()
    const first = Object.values(own)[0] ?? el
    const partTiming = (name: string) =>
      timing(own[name] ?? first, m.partTiming[name] ?? m.timing, spring)
    const timedOf = (g: TargetGroup) =>
      timing(g.els[0] ?? first, ownTiming(g.motion) ? g.motion : m.timing, spring)
    const moving: [HTMLElement, () => () => void][] = []
    const main = own[host.mainPart] as HTMLElement | undefined
    const mirror = host.mirror?.() as HTMLElement | null | undefined
    const start$ = (node: HTMLElement, values: MotionValues, t: Timed, delay: number) => {
      for (const each of node === main && mirror ? [node, mirror] : [node])
        moving.push([each, bringIn(each, values, t, spring, delay)])
    }
    // Morph: the main part grows from the source's box, and its content fades in once under way.
    const source = main ? morphSource(m) : null
    // Not fetched yet: hidden meanwhile, so nothing shows at rest before the morph starts.
    let kit: typeof Morph | undefined
    if (source && main) {
      const wait = holdUnseen(el)
      // Couldn't load: no morph this time, the regular look instead.
      kit = await loadMorph().catch(() => undefined)
      // Measured where it lands: a popover is placed a moment after it's inserted.
      await host.ready?.()
      wait.cancel()
      if (id !== generation) return
    }
    const turned = cutShort ? leftAt : undefined
    const delays = partDelays(own, m.initial, m.stagger, SHELL(host.mainPart))
    for (const [name, part] of Object.entries(own)) {
      if (kit && part === main) continue
      const from = turned?.get(name)
      const start = from && from.el !== part ? from.look : (m.initial[name] ?? {})
      // Nothing to move and nothing of ours on it: left as it is, as a close leaves it.
      if (!from && !m.initial[name] && part !== main && !part.hasAttribute('data-ui-m')) continue
      start$(part as HTMLElement, start, partTiming(name), from ? 0 : (delays[name] ?? 0) * 1000)
    }
    // What the morph carries stays seen: a target holding it doesn't fade in over it.
    const carried = kit && source && main ? kit.pairs(source, main).map(([el]) => el) : []
    for (const g of groups) {
      const t = timedOf(g)
      g.els.forEach((target, i) => {
        if (carried.some((el) => target.contains(el))) return void shown.add(target)
        // Each its own look, delay and timing; the stagger is the name's.
        const each = g.each[i]!
        const delay =
          ((each.delay ?? 0) + staggerAt(g.motion.stagger, i, g.els.length, target, g.els)) * 1000
        start$(
          target as HTMLElement,
          valuesAt(each.initial, { direction: m.direction, index: i, count: g.els.length }) ?? {},
          ownTiming(each) ? timing(target, each, spring) : t,
          delay,
        )
        started(target, delay)
      })
    }
    let rest = ''
    const caught = !!main?.hasAttribute('data-ui-m')
    if (kit && source && main) {
      const t = morphTiming(m, kit.MORPH_IN)
      rest = (held ??= kit.createSession()).open(
        source,
        main,
        t,
        (node, values, t) => {
          // Settled to a tenth of a pixel: a panel of text shows even half a pixel's snap.
          const timed = timing(node, t, spring, travel(values) * 5)
          start$(node, values, timed, 0)
          return timed.arrival
        },
        morphOf(m).hide !== false,
        turned?.get(host.mainPart)?.el === main ? undefined : turned?.get(host.mainPart)?.look,
      )
    }
    // The starting look applies with transitions off (an element already on screen would otherwise
    // transition into it). Then transitions on and let go, in one change: each property transitions
    // from its starting look to the element's own style.
    const gos = moving.map(([, hold]) => hold())
    void (el as HTMLElement).offsetWidth
    for (const go of gos) go()
    // The clip can't interpolate to `none`: it goes to its resting inset, removed once settled.
    if (rest) for (const node of [main, mirror]) if (node) put(node, 'clip-path', rest)
    if (rest)
      kit!.keepTogether(
        moving.map(([node]) => node),
        main!,
        caught,
      )
    // Looked up once the frame that starts them has painted: here they forced a style pass.
    await new Promise((go) =>
      pageHidden() ? setTimeout(go) : requestAnimationFrame(() => setTimeout(go)),
    )
    if (id !== generation) return
    await settle(el)
    if (id !== generation) return
    for (const [node] of moving) clear(node)
    finish()
  }

  async function leave(el: Element, done: () => void) {
    if (handedOver) return handedOver.leave(el, done)
    const id = begin('leaving')
    const finish = () => {
      if (id !== generation) return
      host.phase.value = 'left'
      done()
      host.onAfterLeave?.()
    }
    const m = host.resolved()
    const spring = m.spring ?? DEFAULT_SPRING
    const own = parts()
    const root = host.root()
    const groups = root ? targetsOf(collectEntries(root, m.targets), m) : []
    const first = Object.values(own)[0] ?? el
    const base = timing(first, m.timing, spring)
    // Morph: shrink back onto the source where it is now, the content fading out first.
    const main = own[host.mainPart] as HTMLElement | undefined
    const source = main ? (held?.hidden() ?? morphSource(m)) : null
    const kit = source && main ? await loadMorph().catch(() => undefined) : undefined
    if (id !== generation) return
    const mirror = host.mirror?.() as HTMLElement | null | undefined
    // Their own styles noted before the morph sets the resting clip.
    if (kit && main) keep(main)
    // What the two share, still on a trip of its own, goes home from where it shows.
    if (kit && source && main)
      for (const [node, look] of kit.midTrip(source, main)) {
        keep(node)
        ownTransition(node)
        put(node, 'transition', 'none')
        hold(node, look)
        void node.offsetWidth
      }
    if (mirror) keep(mirror)
    const closeTiming = kit ? kit.closing(morphTiming(m, kit.MORPH_OUT)) : {}
    const arrival = main ? timing(main, closeTiming, spring).arrival : 0
    const morphed =
      kit && source && main
        ? (held ??= kit.createSession()).close(
            source,
            main,
            closeTiming,
            mirror,
            arrival,
            () => id === generation,
          )
        : []
    const moving: [HTMLElement, MotionValues, number][] = [
      ...groups.flatMap((g) =>
        g.els.map((target, index): [HTMLElement, MotionValues, number] => [
          target as HTMLElement,
          // Content without an `exit` of its own goes with the panel around it, just as it looks.
          exitOf(
            g.each[index]!,
            { direction: m.direction, index, count: g.els.length },
            lookOf(target),
          ),
          0,
        ]),
      ),
      ...Object.entries(own)
        .filter(([, part]) => !morphed.length || part !== main)
        // A part you never animated (Dialog's title, say) stays put inside the leaving panel.
        .filter(([name]) => !!(m.exit[name] ?? m.initial[name]))
        .map(([name, part]): [HTMLElement, MotionValues, number] => {
          const values = m.exit[name] ?? (name === host.mainPart ? QUIET_EXIT : QUIET_FADE)
          // Morphing: the rest (the backdrop) leaves along with the box, so the box stays readable
          // against the dim until it lands (its shadow is clipped with it).
          return [
            part as HTMLElement,
            kit && morphed.length ? kit.along(values, kit.MORPH_OUT) : values,
            0,
          ]
        }),
      ...morphed.map(([node, values]): [HTMLElement, MotionValues, number] => [node, values, 0]),
    ]
    const caught = morphed.length > 0 && !!main?.hasAttribute('data-ui-m')
    // The mirror leaves as the main part does.
    for (const [node, values, delay] of moving)
      if (mirror && node === main) moving.push([mirror, values, delay])
    for (const [node, values, delay] of moving) {
      // Noted above, before the morph clipped them: noted again, the clip would be their own.
      if (!kit || (node !== main && node !== mirror)) keep(node)
      node.setAttribute('data-ui-m', '')
      const next = stage(node, values, base, spring, delay, true)
      const now = getComputedStyle(node)
      // Clipped from none: from no inset instead, which it can wipe from.
      if (next.values['clip-path'] && now.clipPath === 'none') {
        node.style.setProperty('transition', next.place)
        put(node, 'clip-path', NO_CLIP)
        void now.clipPath
      }
      // Transitions and values in one change: a style read between them would make a value snap.
      node.style.setProperty('transition', next.transition)
      hold(node, next.values)
      // Anything mid-transition that the exit doesn't name freezes where it is: left to "back to
      // normal", a pending enter with the same end keeps running, delay and all (CSS Transitions §3).
      const running = node
        .getAnimations()
        .map((a) => (a as CSSTransition).transitionProperty as Prop | undefined)
        .filter(
          (p): p is Prop => !!p && (PROPS as readonly string[]).includes(p) && !(p in next.values),
        )
      for (const prop of running) put(node, prop, now.getPropertyValue(prop))
    }
    if (morphed.length) {
      kit!.keepTogether(
        moving.map(([node]) => node),
        main!,
        caught,
      )
      held?.ride(source!, main!)
    }
    sampleWhileLeaving(id, own)
    await settle(el)
    // Back where it came from: the source shows again as the panel goes.
    if (id === generation) held?.show()
    if (id === generation) {
      leftAt = undefined
      leavingNow = false
    }
    finish()
    // Kept on the page once closed (hidden, not removed): its own styles back, no marker left, so
    // the next open starts from its declared look. That includes what an open it cut short had
    // marked and this close never moved.
    if (id === generation)
      for (const node of new Set([
        ...moving.map(([n]) => n),
        ...el.querySelectorAll<HTMLElement>('[data-ui-m]'),
      ]))
        if (node.isConnected) clear(node)
  }

  return {
    enter: (el, done) => void enter(el, done),
    leave: (el, done) => void leave(el, done),
    // Unmounted mid-morph: the source must never stay hidden.
    dispose: () => {
      leavingNow = false
      held?.show()
    },
    cancel() {
      enteringEl = null
      repeatDones = []
      leavingNow = false
      generation++
      handedOver?.cancel()
    },
  }
}
