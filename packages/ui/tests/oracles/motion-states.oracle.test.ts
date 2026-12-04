/**
 * This oracle owns the promise that a state's values split into what plays once and what is held,
 * and that under reduced motion only colour and opacity are left. It owns `split` in
 * `src/motion/states.ts`.
 *
 * ```ts
 * split({ backgroundColor: 'gold', blur: 4, x: [0, 4, 0] }, true) // → { once: {}, held: { backgroundColor: 'gold' } }
 * ```
 *
 * Under reduced motion a state dropped only x, y, translate, scale, rotate and transform, so blur,
 * filter, width, clip-path, the one-axis turns and every other property still moved, against its
 * own "keeps colour and opacity".
 *
 * For every state's values (plain, keyframes, timed, inside `::before` / `::after`, or written as
 * a function of where the element is): keyframes play once and the rest is held; a pseudo-element's
 * values split the same way inside it; under reduced motion only opacity and colours (including
 * fill and stroke) are left.
 *
 * The model sorts each key by the list of what reduced motion keeps, written out apart from
 * production.
 *
 * Limits: the listed properties.
 */
import fc from 'fast-check'
import { differs, oracleProperty, pass } from '@tanstack/oracles'
import { split } from '../../src/motion/states'

const KEYS = [
  'opacity',
  'color',
  'backgroundColor',
  'borderColor',
  'fill',
  'stroke',
  'x',
  'y',
  'scale',
  'rotate',
  'blur',
  'filter',
  'width',
  'clipPath',
  'rotateX',
  'boxShadow',
  '--glow',
] as const
const KEPT = ['opacity', 'color', 'backgroundColor', 'borderColor', 'fill', 'stroke']
type Shape = 'plain' | 'keyframes' | 'timed' | 'timedKeyframes'
type Entries = [string, Shape][]
interface History {
  entries: Entries
  before: Entries
  /** `::after`'s values, or a value on it that isn't a set of values (timed, keyframes). */
  after: Entries | 'timed' | 'keyframes'
  reduced: boolean
  asFunction: boolean
  index: number
}
const entries = fc.uniqueArray(
  fc.tuple(
    fc.constantFrom(...KEYS),
    fc.constantFrom<Shape>('plain', 'keyframes', 'timed', 'timedKeyframes'),
  ),
  { maxLength: 5, selector: ([k]) => k },
)
const arbitrary: fc.Arbitrary<History> = fc.record({
  entries,
  before: entries,
  after: fc.oneof(entries, fc.constantFrom<'timed' | 'keyframes'>('timed', 'keyframes')),
  reduced: fc.boolean(),
  asFunction: fc.boolean(),
  index: fc.nat(3),
})

const valueOf = (shape: Shape, index: number) =>
  shape === 'plain'
    ? index
    : shape === 'keyframes'
      ? [0, index]
      : shape === 'timed'
        ? { value: index, spring: 'snappy' }
        : { value: [0, index], duration: 200 }
const valuesOf = (list: Entries, index: number) =>
  Object.fromEntries(list.map(([k, s]) => [k, valueOf(s, index)]))
const afterOf = (h: History, index: number) =>
  typeof h.after === 'string'
    ? { '::after': valueOf(h.after === 'timed' ? 'timed' : 'keyframes', index) }
    : h.after.length
      ? { '::after': valuesOf(h.after, index) }
      : {}

function sorted(list: Entries, h: History) {
  const once: Record<string, unknown> = {}
  const held: Record<string, unknown> = {}
  for (const [key, shape] of list) {
    if (h.reduced && !KEPT.includes(key)) continue
    ;(shape === 'keyframes' || shape === 'timedKeyframes' ? once : held)[key] = valueOf(
      shape,
      h.index,
    )
  }
  return { once, held }
}
function model(h: History) {
  const out = sorted(h.entries, h)
  const inner = sorted(h.before, h)
  if (h.before.length) {
    if (Object.keys(inner.once).length) out.once['::before'] = inner.once
    if (Object.keys(inner.held).length) out.held['::before'] = inner.held
  }
  if (typeof h.after === 'string') {
    // Not a set of values: an ordinary value, which reduced motion drops.
    if (!h.reduced)
      (h.after === 'keyframes' ? out.once : out.held)['::after'] = valueOf(h.after, h.index)
  } else if (h.after.length) {
    const after = sorted(h.after, h)
    if (Object.keys(after.once).length) out.once['::after'] = after.once
    if (Object.keys(after.held).length) out.held['::after'] = after.held
  }
  return out
}
function driver(h: History, observe: (checkpoint: string, value: unknown) => void) {
  const at = (index: number) => ({
    ...valuesOf(h.entries, index),
    ...(h.before.length ? { '::before': valuesOf(h.before, index) } : {}),
    ...afterOf(h, index),
  })
  const raw = h.asFunction ? ({ index }: { index: number }) => at(index) : at(h.index)
  try {
    observe(
      'split',
      JSON.parse(JSON.stringify(split(raw, h.reduced, { direction: 0, index: h.index, count: 4 }))),
    )
  } catch (error) {
    observe('split', `threw ${String(error)}`)
  }
}

const constructed = [
  {
    name: 'a highlight that blurs and grows, reduced',
    enters: ['reduced move'],
    build: (): History => ({
      entries: [
        ['backgroundColor', 'plain'],
        ['blur', 'plain'],
        ['width', 'plain'],
        ['x', 'keyframes'],
      ],
      before: [
        ['clipPath', 'plain'],
        ['opacity', 'timed'],
      ],
      after: [],
      reduced: true,
      asFunction: false,
      index: 1,
    }),
  },
]
const reached = (h: History) =>
  h.reduced &&
  [...h.entries, ...h.before].some(
    ([k]) => !KEPT.includes(k) && !['x', 'y', 'scale', 'rotate'].includes(k),
  )
    ? ['reduced move']
    : []

oracleProperty({
  id: 'motion-states-split',
  law: {
    statement:
      "For every state's values, keyframes play once and the rest is held, a pseudo-element's values split the same way inside it, and under reduced motion only opacity and colours (fill and stroke too) are left.",
    authority:
      'states.ts: "Reduced motion drops movement and keeps colour and opacity"; motion guide, Respect reduced motion; user decision 2026-12-04: states keep only colour and opacity.',
    limits: 'The listed properties.',
  },
  owns: ['src/motion/states.ts#split'],
  histories: {
    arbitrary,
    states: ['reduced move'],
    runs: 300,
    fixedSeeds: [20261204],
    constructed,
  },
  resolve: (h: History) => h,
  model,
  reached,
  driver,
  check: (_h, obs, owed) =>
    differs('split', 'split', obs.find((o) => o.checkpoint === 'split')?.value, owed) ?? pass,
  calibrations: [
    {
      name: 'blur kept under reduced motion',
      law: 'split',
      history: { constructed: 'a highlight that blurs and grows, reduced' },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'split'
            ? {
                ...o,
                value: {
                  once: {},
                  held: {
                    backgroundColor: 1,
                    blur: 1,
                    '::before': { opacity: { value: 1, spring: 'snappy' } },
                  },
                },
              }
            : o,
        ),
    },
  ],
})
