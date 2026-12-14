/**
 * This oracle owns the promise that keyframe arrays, per-value timing, repeats, the spring/ease
 * split and path drawing turn into the Web Animations input the docs describe. It owns
 * `groupValues`, `toKeyframes`, `spreadKeyframes`, `repeatOf`, `splitFrame`, `preparePath` and
 * `plainValues` in `src/motion/values.ts`.
 *
 * ```ts
 * toKeyframes({ x: [0, 10, 20], opacity: [0, 1] }) // three keyframes: x at 0, ½, 1; opacity at 0 and 1, 0.5 between
 * groupValues({ x: 10, y: { value: 4, spring: 'bouncy', delay: 0.1 } }) // [{ values: { x: 10 }, delay: 0 }, { values: { y: 4 }, timing: { spring: 'bouncy' }, delay: 0.1 }]
 * ```
 *
 * For every set of values: lists of one length give one keyframe per index, eased by `easing` (one
 * for all, one each, ease-in-out by default) and placed at `times` when it has one per keyframe,
 * clamped to 0–1; lists of different lengths each spread evenly over the run, a keyframe naming
 * only the properties with one at its offset, a number between its own keyframes interpolated,
 * x and y (and the turns) spaced by the longest list of their shared property. Values with their
 * own timing group apart, each with its timing and delay. `repeat` plays repeat + 1 times,
 * `'reverse'` alternates. Opacity, colours, filter, shadows, fill and stroke ease; the rest
 * springs. A look that draws a stroke measures its shape as 1 long and dashes it in full at rest.
 *
 * The model builds each keyframe's values apart from production and writes them with
 * `toKeyframe`, judged on its own by motion-values.
 *
 * Limits: six keys, lists up to four long; no DOM (an SVG shape is a stand-in).
 */
import fc from 'fast-check'
import { differs, oracleProperty, pass } from '@tanstack/oracles'
import {
  groupValues,
  preparePath,
  repeatOf,
  splitFrame,
  toKeyframe,
  toKeyframes,
} from '../../src/motion/values'
import type { MotionValues } from '../../src/motion/types'

const KEYS = ['x', 'y', 'opacity', 'rotateX', 'rotateY', 'backgroundColor', '--count'] as const
type Key = (typeof KEYS)[number]
type Raw = number | string
interface Entry {
  key: Key
  list: Raw[] | undefined
  plain: Raw
  timed?: { spring?: string; duration?: number; delay?: number }
}
interface History {
  /** One slot per key, in KEYS order. */
  entries: (Entry | undefined)[]
  rtl: boolean
  easing?: string | string[]
  times?: number[]
  repeat?: { repeat?: number; repeatType?: 'loop' | 'reverse' | 'mirror' }
  frame: string[]
  looks: (Record<string, number> | undefined | false)[]
  geometry: boolean
  dashed: boolean
}

const rawOf = (key: Key): fc.Arbitrary<Raw> =>
  key === 'backgroundColor'
    ? fc.constantFrom('red', 'blue', 'green')
    : key === 'x'
      ? fc.oneof(fc.integer({ min: -50, max: 50 }), fc.constant('50%'))
      : fc.integer({ min: -50, max: 50 })
const entry = (key: Key): fc.Arbitrary<Entry> =>
  fc.record(
    {
      key: fc.constant(key),
      list: fc.option(fc.array(rawOf(key), { minLength: 1, maxLength: 4 }), { nil: undefined }),
      plain: rawOf(key),
      timed: fc.record(
        {
          spring: fc.constantFrom('snappy', 'bouncy'),
          duration: fc.constantFrom(200, 400),
          delay: fc.constantFrom(0, 0.1),
        },
        { requiredKeys: [] },
      ),
    },
    { requiredKeys: ['key', 'list', 'plain'] },
  )
const arbitrary: fc.Arbitrary<History> = fc.record(
  {
    entries: fc.tuple(...KEYS.map((key) => fc.option(entry(key), { nil: undefined, freq: 2 }))),
    rtl: fc.boolean(),
    easing: fc.oneof(
      fc.constantFrom('linear', 'ease-in'),
      fc.array(fc.constantFrom('ease-out', 'steps(2)'), { maxLength: 4 }),
    ),
    times: fc.array(fc.constantFrom(-0.2, 0, 0.25, 0.5, 1, 1.3), { minLength: 1, maxLength: 4 }),
    repeat: fc.record(
      {
        repeat: fc.constantFrom(0, 2, Number.POSITIVE_INFINITY),
        repeatType: fc.constantFrom('loop' as const, 'reverse' as const, 'mirror' as const),
      },
      { requiredKeys: [] },
    ),
    frame: fc.subarray([
      'opacity',
      'filter',
      'boxShadow',
      'fill',
      'stroke',
      'color',
      'borderColor',
      'translate',
      'scale',
      'transform',
      'width',
      'clipPath',
      'strokeDasharray',
      'strokeWidth',
      '--count',
    ]),
    looks: fc.array(
      fc.oneof(
        fc.constant(undefined),
        fc.constant(false),
        fc.dictionary(
          fc.constantFrom('pathLength', 'pathOffset', 'pathSpacing', 'opacity', 'strokeWidth'),
          fc.constantFrom(0, 1),
          { maxKeys: 2 },
        ),
      ),
      { maxLength: 2 },
    ),
    geometry: fc.boolean(),
    dashed: fc.boolean(),
  },
  { requiredKeys: ['entries', 'rtl', 'frame', 'looks', 'geometry', 'dashed'] },
)

// --- The model. ---------------------------------------------------------------------------------

const present = (h: History) => h.entries.filter((e): e is Entry => e !== undefined)
const valueOf = (e: Entry): unknown => {
  const v = e.list ?? e.plain
  return e.timed ? { value: v, ...e.timed } : v
}
const inputOf = (h: History) =>
  Object.fromEntries(present(h).map((e) => [e.key, valueOf(e)])) as MotionValues
// The CSS property a value lands in: x and y share translate, the turns share transform.
const propOf = (key: string) =>
  key === 'x' || key === 'y' ? 'translate' : key.startsWith('rotate') ? 'transform' : key

function keyframes(h: History): unknown {
  const entries = present(h)
  const lists = entries.filter((e) => e.list)
  if (!lists.length) return undefined
  const plainOf = (e: Entry) => e.list ?? e.plain
  const lengths = lists.map((e) => e.list!.length)
  if (lengths.every((n) => n === lengths[0])) {
    const count = lengths[0]!
    return Array.from({ length: count }, (_, i) => {
      const step = Object.fromEntries(entries.map((e) => [e.key, e.list ? e.list[i] : e.plain]))
      const easing = Array.isArray(h.easing)
        ? (h.easing[i] ?? 'linear')
        : (h.easing ?? 'ease-in-out')
      const frame: Record<string, unknown> = { ...toKeyframe(step as MotionValues, h.rtl), easing }
      if (h.times?.length === count) frame.offset = Math.min(1, Math.max(0, h.times[i]!))
      return frame
    })
  }
  // Each CSS property spread evenly by its longest list.
  const spacing = new Map<string, number>()
  for (const e of lists)
    spacing.set(propOf(e.key), Math.max(spacing.get(propOf(e.key)) ?? 0, e.list!.length))
  const offsets = [
    ...new Set(
      [...spacing.values()].flatMap((n) =>
        Array.from({ length: n }, (_, i) => (n > 1 ? i / (n - 1) : 0)),
      ),
    ),
  ].sort((a, b) => a - b)
  return offsets.map((offset) => {
    const step: Record<string, unknown> = {}
    for (const e of entries) {
      const n = spacing.get(propOf(e.key))
      if (!n) {
        step[e.key] = plainOf(e)
        continue
      }
      // A value sharing a property with a list keys where that property does.
      const place = offset * (n - 1)
      if (Math.abs(place - Math.round(place)) > 1e-4) continue
      if (!e.list) {
        step[e.key] = e.plain
        continue
      }
      const at = offset * (e.list.length - 1)
      const lo = e.list[Math.floor(at)]!
      const hi = e.list[Math.ceil(at)]!
      step[e.key] =
        typeof lo === 'number' && typeof hi === 'number'
          ? lo + (hi - lo) * (at - Math.floor(at))
          : e.list[Math.round(at)]
    }
    return {
      ...toKeyframe(step as MotionValues, h.rtl),
      offset,
      easing: typeof h.easing === 'string' ? h.easing : 'ease-in-out',
    }
  })
}
function groups(h: History) {
  const shared = Object.fromEntries(
    present(h)
      .filter((e) => !e.timed)
      .map((e) => [e.key, e.list ?? e.plain]),
  )
  return [
    { values: shared, delay: 0 },
    ...present(h)
      .filter((e) => e.timed)
      .map((e) => {
        const { delay, ...timing } = e.timed!
        return {
          values: { [e.key]: e.list ?? e.plain },
          ...(Object.keys(timing).length ? { timing } : {}),
          delay: delay ?? 0,
        }
      }),
  ]
}
const EASED = ['opacity', 'filter', 'boxShadow', 'fill', 'stroke', 'color', 'borderColor']
function path(h: History) {
  const draws = h.looks.some((look) => look && Object.keys(look).some((k) => k.startsWith('path')))
  if (!draws || !h.geometry) return { pathLength: null, dasharray: '' }
  return { pathLength: '1', dasharray: h.dashed ? '' : '1 1' }
}
const model = (h: History) => ({
  keyframes: keyframes(h),
  groups: groups(h),
  repeat:
    h.repeat === undefined
      ? { iterations: 1, direction: 'normal' }
      : {
          iterations: (h.repeat.repeat ?? 0) + 1,
          direction: h.repeat.repeatType === 'reverse' ? 'alternate' : 'normal',
        },
  split: {
    fades: h.frame.filter((k) => EASED.includes(k)),
    moves: h.frame.filter((k) => !EASED.includes(k)),
  },
  path: path(h),
})

// --- The driver. --------------------------------------------------------------------------------

// A stand-in SVG shape: what preparePath reads and writes.
class Shape {
  attributes: Record<string, string> = {}
  style = { strokeDasharray: '' }
  constructor(readonly dashed: boolean) {}
  setAttribute(name: string, value: string) {
    this.attributes[name] = value
  }
}
const g = globalThis as unknown as { SVGGeometryElement?: unknown; getComputedStyle?: unknown }
const attempt = <R>(run: () => R): R | { threw: string } => {
  try {
    return run()
  } catch (error) {
    return { threw: String(error) }
  }
}
function driver(h: History, observe: (checkpoint: string, value: unknown) => void) {
  const sequence = {
    ...(h.easing !== undefined ? { easing: h.easing } : {}),
    ...(h.times !== undefined ? { times: h.times } : {}),
  }
  const plain = !h.rtl && h.easing === undefined && h.times === undefined
  observe(
    'keyframes',
    attempt(() => (plain ? toKeyframes(inputOf(h)) : toKeyframes(inputOf(h), h.rtl, sequence))),
  )
  observe(
    'groups',
    attempt(() => groupValues(inputOf(h)).map((group) => JSON.parse(JSON.stringify(group)))),
  )
  observe(
    'repeat',
    attempt(() => ({ ...repeatOf(h.repeat) })),
  )
  observe(
    'split',
    attempt(() => {
      const { moves, fades } = splitFrame(Object.fromEntries(h.frame.map((k) => [k, '1'])))
      return { fades: Object.keys(fades), moves: Object.keys(moves) }
    }),
  )
  const saved = { geometry: g.SVGGeometryElement, computed: g.getComputedStyle }
  try {
    g.SVGGeometryElement = Shape
    g.getComputedStyle = (el: Shape) => ({ strokeDasharray: el.dashed ? '4 2' : 'none' })
    const shape = new Shape(h.dashed)
    const el = h.geometry
      ? shape
      : ({ setAttribute: shape.setAttribute.bind(shape), style: shape.style } as unknown as Shape)
    const threw = attempt(() => preparePath(el as unknown as Element, ...h.looks))
    if (threw) observe('path threw', threw)
    observe('path', {
      pathLength: shape.attributes.pathLength ?? null,
      dasharray: shape.style.strokeDasharray,
    })
  } finally {
    g.SVGGeometryElement = saved.geometry
    g.getComputedStyle = saved.computed
  }
}

// --- Histories. ---------------------------------------------------------------------------------

const slots = (given: Partial<Record<Key, Entry>>) => KEYS.map((key) => given[key])
const none: History = {
  entries: slots({}),
  rtl: false,
  frame: [],
  looks: [],
  geometry: false,
  dashed: false,
}
const constructed = [
  {
    name: 'a turn of three beside a fade of two',
    enters: ['uneven'],
    build: (): History => ({
      ...none,
      entries: slots({
        x: { key: 'x', list: [0, 10, 20], plain: 0 },
        opacity: { key: 'opacity', list: [0, 1], plain: 0 },
      }),
    }),
  },
  {
    name: 'one value on its own spring, after a delay',
    enters: ['own timing'],
    build: (): History => ({
      ...none,
      entries: slots({
        x: { key: 'x', list: undefined, plain: 10 },
        y: { key: 'y', list: undefined, plain: 4, timed: { spring: 'bouncy', delay: 0.1 } },
      }),
    }),
  },
  {
    name: 'a check drawn on a shape with no dash',
    enters: ['drawn'],
    build: (): History => ({ ...none, looks: [undefined, { pathLength: 1 }], geometry: true }),
  },
]
function reached(h: History) {
  const lengths = present(h).flatMap((e) => (e.list ? [e.list.length] : []))
  return [
    ...(new Set(lengths).size > 1 ? ['uneven'] : []),
    ...(present(h).some((e) => e.timed) ? ['own timing'] : []),
    ...(h.geometry && path(h).pathLength ? ['drawn'] : []),
  ]
}

oracleProperty({
  id: 'motion-keyframes',
  law: {
    statement:
      'For every set of values, lists of one length give one keyframe per index, eased by easing (one for all, one each, ease-in-out by default) and placed at times when it has one per keyframe, clamped to 0–1; lists of different lengths each spread evenly over the run, a keyframe naming only the properties with one at its offset, numbers between their own keyframes interpolated, values sharing a property spaced by its longest list; values with their own timing group apart with that timing and delay; repeat plays repeat + 1 times and reverse alternates; opacity, colours, filter, shadows, fill and stroke ease and the rest spring; a look that draws a stroke measures its shape as 1 long and dashes it in full when it had no dash.',
    authority:
      'values.ts: toKeyframes ("Play them linear: each segment eases on its own (easing, ease-in-out by default), and the keyframes fall at times, or evenly"), spreadKeyframes ("each CSS property gets its own evenly spaced keyframes on one run…"), groupValues, repeatOf ("WAAPI\'s iterations and direction"), splitFrame ("opacity, colour and blur ease"), preparePath ("pathLength=\\"1\\" on the shape", "drawn in full as a dash"); TimedValue.repeatType docs.',
    limits: 'Six keys, lists up to four long; a stand-in SVG shape.',
  },
  owns: [
    'src/motion/values.ts#groupValues',
    'src/motion/values.ts#toKeyframes',
    'src/motion/values.ts#spreadKeyframes',
    'src/motion/values.ts#repeatOf',
    'src/motion/values.ts#splitFrame',
    'src/motion/values.ts#preparePath',
    'src/motion/values.ts#plainValues',
  ],
  histories: {
    arbitrary,
    states: ['uneven', 'own timing', 'drawn'],
    runs: 300,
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
      differs('keyframes', 'keyframes', seen('keyframes'), owed.keyframes) ??
      differs('groups', 'keyframes', seen('groups'), owed.groups) ??
      differs('repeat', 'keyframes', seen('repeat'), owed.repeat) ??
      differs('split', 'keyframes', seen('split'), owed.split) ??
      differs('path', 'keyframes', seen('path'), owed.path) ??
      differs('path threw', 'keyframes', seen('path threw'), undefined) ??
      pass
    )
  },
  calibrations: [
    {
      name: 'the short list stretched by the long one',
      law: 'keyframes',
      history: { constructed: 'a turn of three beside a fade of two' },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'keyframes'
            ? {
                ...o,
                value: [
                  { translate: '0px 0', opacity: 0, offset: 0, easing: 'ease-in-out' },
                  { translate: '10px 0', opacity: 1, offset: 0.5, easing: 'ease-in-out' },
                  { translate: '20px 0', opacity: 1, offset: 1, easing: 'ease-in-out' },
                ],
              }
            : o,
        ),
    },
  ],
})
