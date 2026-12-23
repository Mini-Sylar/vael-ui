// What the CSS engine can play, decided without loading either engine.
import type { ResolvedMotion } from './context'
import type { MotionValues, MotionWhere, TargetMotion, TimedValue } from './types'

/** `{ value, …timing }` rather than a plain value or keyframes. */
export function isTimed(raw: unknown): raw is TimedValue<unknown> {
  return typeof raw === 'object' && raw !== null && !Array.isArray(raw) && 'value' in raw
}
/** A value without its own timing. */
export const plain = (raw: unknown): unknown => (isTimed(raw) ? raw.value : raw)
/** It sets its own timing: a spring, a duration or an easing. */
export const ownTiming = (
  t: { spring?: unknown; duration?: unknown; easing?: unknown } | undefined,
): boolean => !!t && (t.spring !== undefined || t.duration !== undefined || t.easing !== undefined)

/** Values written as a function of where the element is (a swap's direction, its index). */
export const valuesAt = (
  values: MotionValues | ((where: MotionWhere) => MotionValues | false) | false | undefined,
  where: MotionWhere,
): MotionValues | undefined => (typeof values === 'function' ? values(where) : values) || undefined

/**
 * When the element at `index` of `count` starts, in seconds after the first. A word is spaced by
 * the `--ui-duration-stagger` token where `el` is (40ms), from the start, the end, the centre or the
 * edges.
 */
// Across a grid, how far each element sits from its middle, in cells, measured once per group.
// Nothing for a single row or column, where page order already is the layout.
const measured = new WeakMap<readonly Element[], { cells: number[]; far: number } | null>()
function cellsAway(all: readonly Element[], from: 'center' | 'edges', el: Element) {
  let away = measured.get(all)
  if (away === undefined) {
    const boxes = all.map((each) => each.getBoundingClientRect())
    const spread = (pick: (b: DOMRect) => number) => new Set(boxes.map((b) => Math.round(pick(b))))
    away = null
    if (
      boxes.every((b) => b.width) &&
      spread((b) => b.top).size > 1 &&
      spread((b) => b.left).size > 1
    ) {
      // The grid's middle, once: per box it made a large grid quadratic.
      const cx =
        (Math.min(...boxes.map((o) => o.left)) + Math.max(...boxes.map((o) => o.right))) / 2
      const cy =
        (Math.min(...boxes.map((o) => o.top)) + Math.max(...boxes.map((o) => o.bottom))) / 2
      const cells = boxes.map((b) =>
        Math.hypot((b.left + b.width / 2 - cx) / b.width, (b.top + b.height / 2 - cy) / b.height),
      )
      away = { cells, far: Math.max(...cells) }
    }
    measured.set(all, away)
  }
  const at = all.indexOf(el)
  if (!away || at < 0) return undefined
  return { steps: from === 'center' ? away.cells[at]! : away.far - away.cells[at]!, far: away.far }
}

// 'random': one shuffle per group, so every element has its own step while the group plays.
const shuffles = new WeakMap<readonly Element[], number[]>()
function shuffled(all: readonly Element[], count: number): number[] {
  let order = shuffles.get(all)
  if (!order || order.length !== count) {
    order = Array.from({ length: count }, (_, i) => i)
    for (let i = count - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[order[i], order[j]] = [order[j]!, order[i]!]
    }
    shuffles.set(all, order)
  }
  return order
}

// The default step (a word, or `true`) takes this many steps at most, about 0.3 s in all: more
// elements than that share it evenly. A number you give is yours, however far.
const MAX_TOKEN_STEPS = 7

// Which of a long group are on screen: they share the wave, so rows out of view don't use it up.
const windows = new WeakMap<readonly Element[], { first: number; count: number }>()
function windowOf(all: readonly Element[]) {
  let found = windows.get(all)
  if (!found) {
    const inView = all.map((each) => {
      const box = each.getBoundingClientRect()
      return !!box.width && box.bottom > 0 && box.top < window.innerHeight
    })
    const first = inView.indexOf(true)
    found =
      first < 0
        ? { first: 0, count: all.length }
        : { first, count: inView.lastIndexOf(true) - first + 1 }
    windows.set(all, found)
  }
  return found
}

export function staggerAt(
  stagger: TargetMotion['stagger'],
  index: number,
  count: number,
  el?: Element,
  /** The whole group, laid out: across a grid, `'center'` and `'edges'` go by where each sits. */
  all?: readonly Element[],
): number {
  if (typeof stagger === 'function') return stagger(index, count)
  if (typeof stagger === 'number' || !stagger) return index * (stagger || 0)
  const token = el && getComputedStyle(el).getPropertyValue('--ui-duration-stagger').trim()
  const each = token ? Number.parseFloat(token) / (token.endsWith('ms') ? 1000 : 1) : 0.04
  if (all && count === all.length && count > MAX_TOKEN_STEPS + 1) {
    const seen = windowOf(all)
    index = Math.min(Math.max(index - seen.first, 0), seen.count - 1)
    count = seen.count
  }
  const last = count - 1
  const grid =
    (stagger === 'center' || stagger === 'edges') && el && all
      ? cellsAway(all, stagger, el)
      : undefined
  const steps =
    grid !== undefined
      ? grid.steps
      : stagger === 'end'
        ? last - index
        : stagger === 'random'
          ? all
            ? shuffled(all, count)[index]!
            : Math.floor(Math.random() * count)
          : stagger === 'center'
            ? Math.abs(index - last / 2)
            : stagger === 'edges'
              ? last / 2 - Math.abs(index - last / 2)
              : index
  // The last one's step: past the most it may take, every step shrinks to fit.
  const most =
    grid !== undefined ? grid.far : stagger === 'center' || stagger === 'edges' ? last / 2 : last
  const fit = most > MAX_TOKEN_STEPS ? MAX_TOKEN_STEPS / most : 1
  return steps * fit * (Number.isFinite(each) ? each : 0.04)
}

// What a value may name for the CSS engine; anything else is the runtime's.
const KEYS = new Set([
  'opacity',
  'x',
  'y',
  'translate',
  'scale',
  'rotate',
  'blur',
  'filter',
  'clipPath',
  'backgroundColor',
  'color',
])

/** Known keys, no keyframe arrays, and x/y not timed apart (they share `translate`). */
export function cssCanPlay(values: MotionValues | undefined): boolean {
  for (const [key, raw] of Object.entries(values ?? {})) {
    if (!KEYS.has(key)) return false
    if (Array.isArray(plain(raw))) return false
  }
  return !(isTimed(values?.x) && isTimed(values?.y))
}

// `after` chains are the runtime's: the CSS engine starts everything with the component.
const NEUTRAL: MotionWhere = { direction: 0, index: 0, count: 1 }
export const targetCanPlay = (t: TargetMotion | undefined): boolean =>
  !t ||
  (!t.steps?.length &&
    t.after === undefined &&
    // Your own hooks run from the runtime.
    !t.enter &&
    !t.leave &&
    cssCanPlay(valuesAt(t.initial, NEUTRAL)) &&
    cssCanPlay(valuesAt(t.exit, NEUTRAL)))

/** Hooks, steps, keyframe arrays and other properties need the runtime; the rest is CSS. */
export function needsRuntime(m: ResolvedMotion): boolean {
  return (
    !!m.enter ||
    // Your engine is called from the runtime.
    !!m.engine ||
    !!m.leave ||
    // Children leaving first, last to first: the runtime's. A morph empties its box first anyway.
    (m.exitOrder === 'reverse' && !m.morph) ||
    !Object.values(m.initial).every(cssCanPlay) ||
    !Object.values(m.exit).every(cssCanPlay) ||
    !Object.values(m.targets).every(targetCanPlay) ||
    !Object.values(m.presets).every(targetCanPlay) ||
    !targetCanPlay(m.content)
  )
}

/** An overlay's frame: what opens first, before its content's parts. */
export const SHELL = (mainPart: string): string[] => [mainPart, 'overlay', 'positioner']

/**
 * An overlay's `stagger`: its content parts with an `initial` (header, body, footer) come in one
 * after another, in page order, as its panel opens. Seconds, by part.
 */
export function partDelays(
  parts: Record<string, Element | null | undefined>,
  initial: Record<string, unknown>,
  stagger: TargetMotion['stagger'],
  shell: string[],
): Record<string, number> {
  if (!stagger) return {}
  const content = Object.entries(parts)
    .filter((entry): entry is [string, Element] => !!entry[1] && !!initial[entry[0]])
    .filter(([name]) => !shell.includes(name))
    .sort(([, a], [, b]) =>
      a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
    )
  return Object.fromEntries(
    content.map(([name, el], i) => [
      name,
      staggerAt(
        stagger,
        i,
        content.length,
        el,
        content.map(([, each]) => each),
      ),
    ]),
  )
}
