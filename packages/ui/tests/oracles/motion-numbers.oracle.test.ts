/**
 * This oracle owns the value paths of AnimatedNumber and `useTween`: the number split into keyed
 * characters (`numberParts`, `digitGlyphs` in src/composables/numberParts.ts) and the number that
 * eases to each new value of its source (`useTween`, src/motion/useTween.ts).
 *
 * ```ts
 * numberParts(new Intl.NumberFormat('en-US'), 1234.5, glyphs) // 1 , 2 3 4 . 5: keys i3 g3 i2 i1 i0 decimal1 f0
 * const shown = useTween(() => total.value) // eases from where it is to each new total
 * ```
 *
 * For every locale, numbering system, style and number: the parts read as the formatted text,
 * keys never repeat, each integer digit is keyed by its place value and each fraction digit by its
 * position, and a digit is the formatter's own glyph for it. For every run of new source values,
 * progress, motion off and reduced motion: the number starts at the source, eases from where it is
 * shown to each new value (on the app's spring and the options given), jumps with motion off or
 * reduced motion or when the value is already shown, and a tween a newer value replaced no
 * longer moves it.
 *
 * The model reads the digits from `toFixed` and the code points of each numbering system; the
 * tween is a list of where it eases from and to.
 *
 * Limits: no DOM (`visualOrder` is the browser's); the Web Animations tween is a stand-in the
 * driver steps.
 */
import { vi } from 'vitest'
import fc from 'fast-check'
import { createApp, effectScope, nextTick, shallowRef } from 'vue'
import { differs, oracleProperty, pass } from '@tanstack/oracles'
import { digitGlyphs, numberParts } from '../../src/composables/numberParts'
import { motionSettingsKey, motionStyleKey } from '../../src/motion/styleKey'

// The tween's Web Animation: it moves the number only while it hasn't been cancelled.
interface Run {
  from: number
  to: number
  options: unknown
  spring: unknown
  update: (now: number) => void
  cancelled: boolean
}
const runs: Run[] = []
let reduced = false
vi.mock('../../src/motion/animatePlay', () => ({
  tweenOn: (
    from: number,
    to: number,
    options: unknown,
    update: (now: number) => void,
    spring: unknown,
  ) => {
    const run: Run = { from, to, options, spring, update, cancelled: false }
    runs.push(run)
    return { cancel: () => (run.cancelled = true) }
  },
}))
vi.mock('../../src/composables/dom', () => ({ prefersReducedMotion: () => reduced }))
const { useTween } = await import('../../src/motion/useTween')

// --- Histories. ---------------------------------------------------------------------------------

const LOCALES = [
  'en-US',
  'de-DE',
  'fr-FR',
  'en-IN',
  'ar-EG',
  'hi-IN-u-nu-deva',
  'ja-JP-u-nu-fullwide',
  'en-US-u-nu-arab',
] as const
type Op =
  | { set: number }
  | { burst: [number, number] }
  | { tick: number }
  | { stale: number }
  | { reduce: boolean }
interface History {
  locale: (typeof LOCALES)[number]
  currency: boolean
  digits: number
  whole: number
  tween: {
    start: number
    ops: Op[]
    motion: boolean
    spring: boolean
    styleSpring: boolean
    duration?: number
    inTree: boolean
    scoped: boolean
  }
}
const arbitrary: fc.Arbitrary<History> = fc.record({
  locale: fc.constantFrom(...LOCALES),
  currency: fc.boolean(),
  digits: fc.integer({ min: 0, max: 2 }),
  whole: fc.oneof(
    fc.integer({ min: -9_999_999, max: 9_999_999 }),
    fc.constantFrom(0, 5, -5, 1000, 100000),
  ),
  tween: fc.record(
    {
      start: fc.integer({ min: 0, max: 5 }),
      ops: fc.array(
        fc.oneof(
          fc.record({ set: fc.integer({ min: 0, max: 5 }) }),
          fc.record({
            burst: fc.tuple(fc.integer({ min: 0, max: 5 }), fc.integer({ min: 0, max: 5 })),
          }),
          fc.record({ tick: fc.constantFrom(0.5, 1) }),
          fc.record({ stale: fc.constantFrom(0.5, 1) }),
          fc.record({ reduce: fc.boolean() }),
        ),
        { maxLength: 8 },
      ),
      motion: fc.boolean(),
      spring: fc.boolean(),
      styleSpring: fc.boolean(),
      scoped: fc.boolean(),
      duration: fc.constantFrom(200, 600),
      inTree: fc.boolean(),
    },
    { requiredKeys: ['start', 'ops', 'motion', 'spring', 'styleSpring', 'inTree', 'scoped'] },
  ),
})

// --- The model. ---------------------------------------------------------------------------------

const ZERO: Record<string, number> = { latn: 0x30, arab: 0x660, deva: 0x966, fullwide: 0xff10 }
const systemOf = (locale: string) =>
  /-nu-(\w+)/.exec(locale)?.[1] ?? (locale === 'ar-EG' ? 'arab' : 'latn')
const formatterOf = (h: History) =>
  new Intl.NumberFormat(h.locale, {
    minimumFractionDigits: h.digits,
    maximumFractionDigits: h.digits,
    ...(h.currency ? { style: 'currency', currency: 'USD' } : {}),
  })
const valueOf = (h: History) => h.whole / 10 ** h.digits
function parts(h: History) {
  const zero = ZERO[systemOf(h.locale)]!
  const glyphs = Array.from({ length: 10 }, (_, d) => String.fromCodePoint(zero + d))
  const [whole, fraction = ''] = Math.abs(valueOf(h)).toFixed(h.digits).split('.')
  return {
    text: formatterOf(h).format(valueOf(h)),
    glyphs,
    // Place value → digit, then position → digit.
    integer: Object.fromEntries([...whole!].reverse().map((d, k) => [`i${k}`, Number(d)])),
    fraction: Object.fromEntries([...fraction].map((d, j) => [`f${j}`, Number(d)])),
    repeats: [],
    digitSymbols: [],
    // Everything else by its kind and the how-manyth of its kind; a group by the digits to its right.
    symbols: symbolsOf(formatterOf(h).formatToParts(valueOf(h))),
  }
}
function symbolsOf(list: Intl.NumberFormatPart[]) {
  const total = list
    .filter((p) => p.type === 'integer')
    .reduce((n, p) => n + [...p.value].length, 0)
  let seenDigits = 0
  const count: Record<string, number> = {}
  const out: { key: string; kind: string; text: string; digit: number }[] = []
  for (const p of list) {
    if (p.type === 'integer') seenDigits += [...p.value].length
    else if (p.type === 'group')
      out.push({ key: `g${total - seenDigits}`, kind: 'symbol', text: p.value, digit: 0 })
    else if (p.type !== 'fraction') {
      count[p.type] = (count[p.type] ?? 0) + 1
      out.push({ key: `${p.type}${count[p.type]}`, kind: 'symbol', text: p.value, digit: 0 })
    }
  }
  return out
}
const SPRING = { damping: 0.8, response: 0.3 }
const STYLE_SPRING = { damping: 0.6, response: 0.5 }
function tween(h: History) {
  const t = h.tween
  let source = t.start
  let shown = t.start
  let reducedNow = false
  let live: { from: number; to: number } | undefined
  const older: { from: number; to: number }[] = []
  const trace: unknown[] = [shown]
  const started: unknown[] = []
  const off = t.inTree && !t.motion
  const spring = !t.inTree ? null : t.styleSpring ? STYLE_SPRING : t.spring ? SPRING : null
  // `replaced`: a newer value came before this one's tween loaded, so it never starts.
  const set = (to: number, replaced: boolean) => {
    // The source only notifies when it changes.
    if (to === source) return
    source = to
    if (live) older.push(live)
    live = undefined
    if (off || reducedNow || to === shown) shown = to
    else if (!replaced) {
      live = { from: shown, to }
      started.push({
        from: shown,
        to,
        options: t.duration === undefined ? {} : { duration: t.duration },
        spring,
      })
    }
  }
  for (const op of t.ops) {
    if ('reduce' in op) reducedNow = op.reduce
    else if ('set' in op) set(op.set, false)
    else if ('burst' in op) {
      // The second comes while the first's tween is still loading.
      set(op.burst[0], op.burst[1] !== op.burst[0])
      set(op.burst[1], false)
    } else if ('tick' in op) {
      if (live) shown = live.from + (live.to - live.from) * op.tick
    }
    // A tween a newer value replaced: cancelled, it moves nothing.
    trace.push(shown)
  }
  // Gone with its scope, a tween still running moves it no more; outside one it lives with the page.
  if (!t.scoped && live) shown = live.to
  trace.push(shown)
  return { trace, started }
}
const model = (h: History) => ({ parts: parts(h), tween: tween(h) })

// --- The driver. --------------------------------------------------------------------------------

const settle = async () => {
  for (let i = 0; i < 4; i++) await nextTick()
  await new Promise((resolve) => setTimeout(resolve))
}
async function driver(h: History, observe: (checkpoint: string, value: unknown) => void) {
  const formatter = formatterOf(h)
  try {
    const glyphs = digitGlyphs(formatter)
    const list = numberParts(formatter, valueOf(h), glyphs)
    const keys = list.map((p) => p.key)
    observe('parts', {
      text: list.map((p) => p.text).join(''),
      glyphs,
      integer: Object.fromEntries(
        list
          .filter((p) => p.key.startsWith('i'))
          .map((p) => [p.key, p.kind === 'digit' ? p.digit : p.text]),
      ),
      fraction: Object.fromEntries(
        list
          .filter((p) => p.key.startsWith('f'))
          .map((p) => [p.key, p.kind === 'digit' ? p.digit : p.text]),
      ),
      repeats: keys.filter((k, i) => keys.indexOf(k) !== i),
      symbols: list
        .filter((p) => !/^[if]\d/.test(p.key))
        .map((p) => ({ key: p.key, kind: p.kind, text: p.text, digit: p.digit })),
      digitSymbols: list
        .filter((p) => p.kind === 'symbol' && glyphs.includes(p.text))
        .map((p) => p.key),
    })
  } catch (error) {
    observe('parts', `threw ${String(error)}`)
  }

  const t = h.tween
  runs.length = 0
  reduced = false
  const source = shallowRef(t.start)
  const scope = effectScope()
  const options = t.duration === undefined ? {} : { duration: t.duration }
  const app = createApp({})
  app.provide(
    motionSettingsKey,
    shallowRef({ motion: t.motion, ...(t.spring ? { spring: SPRING } : {}) }) as never,
  )
  app.provide(
    motionStyleKey,
    shallowRef(t.styleSpring ? { spring: STYLE_SPRING } : undefined) as never,
  )
  let shown: { value: number }
  try {
    const make = () =>
      t.inTree ? app.runWithContext(() => useTween(source, options)) : useTween(source, options)
    shown = t.scoped ? scope.run(make)! : make()
    if (typeof shown?.value !== 'number') throw new Error('no number')
  } catch (error) {
    observe('tween', `threw ${String(error)}`)
    return
  }
  const trace: unknown[] = [shown.value]
  for (const op of t.ops) {
    if ('reduce' in op) reduced = op.reduce
    else if ('set' in op) source.value = op.set
    else if ('burst' in op) {
      source.value = op.burst[0]
      await nextTick()
      source.value = op.burst[1]
    } else {
      // The newest run's frame, or one from the run before it.
      const run = 'tick' in op ? runs.at(-1) : runs.at(-2)
      const at = 'tick' in op ? op.tick : op.stale
      if (run && !run.cancelled) run.update(run.from + (run.to - run.from) * at)
    }
    await settle()
    trace.push(shown.value)
  }
  scope.stop()
  const last = runs.at(-1)
  if (last && !last.cancelled) last.update(last.to)
  await settle()
  trace.push(shown.value)
  observe('tween', {
    trace,
    started: runs.map((r) => ({
      from: r.from,
      to: r.to,
      options: r.options,
      spring: r.spring ?? null,
    })),
  })
}

// --- Histories. ---------------------------------------------------------------------------------

const quiet = {
  start: 0,
  ops: [],
  motion: true,
  spring: false,
  styleSpring: false,
  inTree: false,
  scoped: true,
}
const constructed = [
  {
    name: 'a total retargeted mid-tween',
    enters: ['retarget'],
    build: (): History => ({
      locale: 'en-US',
      currency: true,
      digits: 2,
      whole: 123456,
      tween: { ...quiet, ops: [{ set: 4 }, { tick: 0.5 }, { set: 1 }, { stale: 1 }, { tick: 1 }] },
    }),
  },
  {
    name: 'Hindi digits with lakh grouping',
    enters: ['own digits'],
    build: (): History => ({
      locale: 'hi-IN-u-nu-deva',
      currency: false,
      digits: 1,
      whole: 1234567,
      tween: { ...quiet, inTree: true, motion: false, ops: [{ set: 3 }] },
    }),
  },
]
function reached(h: History) {
  const sets = h.tween.ops.filter((op) => 'set' in op).length
  return [
    ...(sets > 1 && h.tween.ops.some((op) => 'stale' in op) ? ['retarget'] : []),
    ...(systemOf(h.locale) !== 'latn' ? ['own digits'] : []),
  ]
}

oracleProperty({
  id: 'motion-numbers',
  law: {
    statement:
      "For every locale, numbering system, style and number, the parts read as the formatted text, keys never repeat, each integer digit is keyed by its place value and each fraction digit by its position, and a digit is the formatter's own glyph for it. For every run of source values, the tweened number starts at the source, eases from where it is shown to each new value on the app's spring and the options given, jumps with motion off, reduced motion or a value already shown, and a tween a newer value replaced moves it no more.",
    authority:
      'numberParts.ts: "Stable across values: integer digits by place value, fraction digits by position", "The digits 0–9 in the formatter\'s numbering system"; AnimatedNumber docs: "screen readers get the formatted text"; useTween: "easing from where it is to each new value: the app\'s spring by default … With motion off or reduced motion it jumps".',
    limits: 'No DOM; a stepped stand-in for the Web Animation.',
  },
  owns: [
    'src/composables/numberParts.ts#numberParts',
    'src/composables/numberParts.ts#digitGlyphs',
    'src/motion/useTween.ts#useTween',
  ],
  histories: {
    arbitrary,
    states: ['retarget', 'own digits'],
    runs: 150,
    fixedSeeds: [20261204],
    constructed,
  },
  resolve: (h: History) => h,
  model,
  reached,
  driver,
  check: (_h, obs, owed) => {
    const seen = (c: string) => obs.find((o) => o.checkpoint === c)?.value
    return (
      differs('parts', 'numbers', seen('parts'), owed.parts) ??
      differs('tween', 'numbers', seen('tween'), owed.tween) ??
      pass
    )
  },
  calibrations: [
    {
      name: 'the replaced tween still moving it',
      law: 'numbers',
      history: { constructed: 'a total retargeted mid-tween' },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'tween'
            ? { ...o, value: { ...(o.value as object), trace: [0, 0, 2, 2, 4, 1] } }
            : o,
        ),
    },
  ],
})
