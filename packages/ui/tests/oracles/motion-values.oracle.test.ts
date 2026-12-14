/**
 * This oracle owns the promise that a motion value becomes the CSS it stands for, checked on the
 * keyframe `toKeyframe` builds and the values `reduceValues` and `reducePresence` keep. It owns
 * `cssValue`, `toKeyframe`, `reduceValues` and `reducePresence` in `src/motion/values.ts`.
 *
 * ```ts
 * toKeyframe({ width: 100, rotate: 45, zIndex: 2 }) // → { width: '100px', rotate: '45deg', zIndex: '2' }
 * toKeyframe({ x: 'calc(100% - 8px)', rotateX: 10 }, false, 'transform') // → translate(calc(100% - 8px), 0) rotateX(10deg)
 * reduceValues({ x: 12, opacity: 0, backgroundColor: 'gold' }) // → { opacity: 0, backgroundColor: 'gold' }
 * ```
 *
 * A number on a property that takes a plain number is where it goes wrong: `flexBasis: 100`
 * became `100` (no unit, so the browser drops it) because the unitless list matched `flex` as a
 * prefix, and `zoom: 1.5` became `1.5px`. Splitting `translate(x y)` at its first space broke an
 * x written with `calc()`. Under reduced motion the runtime engine dropped colours, which the
 * CSS engine, `animate()` and states keep.
 *
 * For every property and number, a length property gets px, `rotate` gets deg, a property whose
 * CSS value is a plain number (and a custom property) keeps the number, and a string passes
 * through. For every x, y (numbers or CSS strings, mirrored in RTL when numbers) and set of
 * one-axis turns, the keyframe moves by `translate: x y`, or `translate(x, y)` first in
 * `transform`, then the turns in their fixed order with their units. For every set of values,
 * reduced motion keeps opacity and colours and drops the rest; entering or leaving with no
 * opacity left, it also fades.
 *
 * The model is a table of CSS value types and the composition written out apart from production.
 *
 * Hyphenated names took their unit from the spelling: `'line-height': 2` became `2px`.
 *
 * Limits: the property lists below; values are numbers from -500 to 500 or short CSS strings.
 */
import fc from 'fast-check'
import { differs, oracleProperty, pass } from '@tanstack/oracles'
import { reducePresence, reduceValues, toKeyframe } from '../../src/motion/values'
import type { MotionValues } from '../../src/motion/types'

const LENGTHS = [
  'width',
  'height',
  'top',
  'borderRadius',
  'flexBasis',
  'letterSpacing',
  'gap',
  'fontSize',
  'outlineOffset',
  'strokeWidth',
] as const
// CSS value type <number> (or <integer>, <ratio>): a bare number is the value itself.
const NUMBERS = [
  'opacity',
  'scale',
  'zIndex',
  'order',
  'flex',
  'flexGrow',
  'flexShrink',
  'fontWeight',
  'lineHeight',
  'zoom',
  'fillOpacity',
  'strokeOpacity',
  'floodOpacity',
  'stopOpacity',
  'columnCount',
  'strokeMiterlimit',
  'aspectRatio',
  '--count',
] as const
// Hyphenated names, as Vue's CSSProperties allows: the unit follows the property, not its spelling.
const KEBAB = [
  'font-weight',
  'z-index',
  'line-height',
  'flex-basis',
  'border-radius',
  'flex-grow',
] as const
const UNIT_KEYS = [...LENGTHS, ...NUMBERS, ...KEBAB, 'rotate', 'blur'] as const
// How a value is written: as it is, as keyframes (the first one counts), with its own timing, or null.
const SHAPES = ['plain', 'array', 'timed', 'timedArray', 'null'] as const
const TURNS = [
  'perspective',
  'rotateX',
  'rotateY',
  'scaleX',
  'scaleY',
  'scaleZ',
  'skewX',
  'skewY',
] as const
const STRINGS = ['50%', 'calc(100% - 8px)', 'var(--gap, 4px)', '2rem'] as const
const FADES = [
  'opacity',
  'color',
  'backgroundColor',
  'borderColor',
  'outlineColor',
  'fill',
  'stroke',
] as const
const MOVES = [
  'x',
  'y',
  'scale',
  'rotate',
  'blur',
  'filter',
  'width',
  'clipPath',
  'rotateX',
  'skewY',
] as const

type Value = number | string | undefined
interface History {
  units: [(typeof UNIT_KEYS)[number], (typeof SHAPES)[number], number | string][]
  path: { length?: number; offset?: number; spacing?: number; visibility?: 'visible' | 'hidden' }
  x: Value
  y: Value
  turns: Value[]
  rtl: boolean
  axis: 'translate' | 'transform'
  reduce: [string, number | string][]
}

const camel = (key: string) =>
  key.startsWith('--') ? key : key.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())
const num = fc.integer({ min: -500, max: 500 })
const value: fc.Arbitrary<Value> = fc.oneof(
  num,
  fc.constantFrom(...STRINGS),
  fc.constant(undefined),
)
const arbitrary: fc.Arbitrary<History> = fc.record({
  units: fc.uniqueArray(
    fc.tuple(
      fc.constantFrom(...UNIT_KEYS),
      fc.constantFrom(...SHAPES),
      fc.oneof(num, fc.constantFrom(...STRINGS)),
    ),
    { maxLength: 6, selector: ([k]) => camel(k) },
  ),
  path: fc.record(
    {
      length: fc.constantFrom(0, 0.25, 1),
      offset: fc.constantFrom(0, 0.5, -0.25),
      spacing: fc.constantFrom(0, 0.5),
      visibility: fc.constantFrom('visible' as const, 'hidden' as const),
    },
    { requiredKeys: [] },
  ),
  x: value,
  y: value,
  turns: fc.array(value, { minLength: TURNS.length, maxLength: TURNS.length }),
  rtl: fc.boolean(),
  axis: fc.constantFrom('translate' as const, 'transform' as const),
  reduce: fc.uniqueArray(
    fc.tuple(fc.constantFrom(...FADES, ...MOVES), fc.oneof(num, fc.constant('red'))),
    {
      maxLength: 5,
      selector: ([k]) => k,
    },
  ),
})

// --- The model. ---------------------------------------------------------------------------------

function unitOf(key: string, v: number | string): unknown {
  if (typeof v === 'string') return v
  if (key === 'opacity') return v
  if ((NUMBERS as readonly string[]).includes(key)) return String(v)
  return key === 'rotate' ? `${v}deg` : `${v}px`
}
const turnUnit = (key: string) =>
  key === 'perspective' ? 'px' : key.startsWith('scale') ? '' : 'deg'
function units(h: History): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [key, shape, v] of h.units) {
    if (shape === 'null') continue
    if (key === 'blur') out.filter = `blur(${typeof v === 'number' ? `${v}px` : v})`
    else out[camel(key)] = unitOf(camel(key), v)
  }
  return out
}
function path(h: History): Record<string, unknown> {
  const { length, offset, spacing, visibility } = h.path
  const out: Record<string, unknown> = {}
  if (visibility !== undefined) out.visibility = visibility
  if (length !== undefined) {
    out.strokeDasharray = `${length} ${spacing ?? 1}`
    // A dash of length 0 still paints its cap, so nothing drawn is hidden.
    if (visibility === undefined) out.visibility = length === 0 ? 'hidden' : 'visible'
  }
  if (length !== undefined || offset !== undefined)
    out.strokeDashoffset = String(offset ? -offset : 0)
  return out
}
function composed(h: History): { translate?: string; transform?: string } {
  const out: { translate?: string; transform?: string } = {}
  const len = (v: Value, mirror: boolean) =>
    v === undefined ? '0' : typeof v === 'number' ? `${mirror ? -v : v}px` : v
  const turns = TURNS.flatMap((key, i) => {
    const v = h.turns[i]
    return v === undefined ? [] : [`${key}(${typeof v === 'number' ? v + turnUnit(key) : v})`]
  })
  if (h.x !== undefined || h.y !== undefined) {
    const x = len(h.x, h.rtl)
    const y = len(h.y, false)
    if (h.axis === 'translate') out.translate = `${x} ${y}`
    else turns.unshift(`translate(${x}, ${y})`)
  }
  if (turns.length) out.transform = turns.join(' ')
  return out
}
function reduced(h: History) {
  const kept = Object.fromEntries(
    h.reduce.filter(([k]) => (FADES as readonly string[]).includes(k)),
  )
  const presence = h.reduce.length && !('opacity' in kept) ? { ...kept, opacity: 0 } : kept
  return { values: kept, presence }
}

interface Expected {
  units: Record<string, unknown>
  path: Record<string, unknown>
  composed: { translate?: string; transform?: string }
  reduced: { values: Record<string, unknown>; presence: Record<string, unknown> }
}
const model = (h: History): Expected => ({
  units: units(h),
  path: path(h),
  composed: composed(h),
  reduced: reduced(h),
})

// --- The driver. --------------------------------------------------------------------------------

const attempt = <R>(run: () => R): R | { threw: string } => {
  try {
    return run()
  } catch (error) {
    return { threw: String(error) }
  }
}
function driver(h: History, observe: (checkpoint: string, value: unknown) => void) {
  const written = (shape: (typeof SHAPES)[number], v: number | string) =>
    shape === 'plain'
      ? v
      : shape === 'array'
        ? [v, 7]
        : shape === 'timed'
          ? { value: v, duration: 200 }
          : shape === 'timedArray'
            ? { value: [v, 7], spring: 'snappy' }
            : null
  observe(
    'units',
    attempt(() => ({
      ...toKeyframe(
        Object.fromEntries(h.units.map(([k, s, v]) => [k, written(s, v)])) as MotionValues,
      ),
    })),
  )
  const { length, offset, spacing, visibility } = h.path
  const drawn = { pathLength: length, pathOffset: offset, pathSpacing: spacing, visibility }
  observe(
    'path',
    attempt(() => ({
      ...toKeyframe(
        Object.fromEntries(
          Object.entries(drawn).filter(([, v]) => v !== undefined),
        ) as MotionValues,
      ),
    })),
  )
  const moves: Record<string, Value> = { x: h.x, y: h.y }
  TURNS.forEach((key, i) => (moves[key] = h.turns[i]))
  const present = Object.fromEntries(Object.entries(moves).filter(([, v]) => v !== undefined))
  observe(
    'composed',
    attempt(() => {
      // Left to right on the default axis goes through the defaults.
      const plain = !h.rtl && h.axis === 'translate'
      // The whole keyframe: x, y and the turns leave no property of their own.
      return {
        ...(plain
          ? toKeyframe(present as MotionValues)
          : toKeyframe(present as MotionValues, h.rtl, h.axis)),
      }
    }),
  )
  const values = Object.fromEntries(h.reduce) as MotionValues
  observe(
    'reduced',
    attempt(() => ({
      values: { ...reduceValues(values) },
      presence: { ...reducePresence(values) },
    })),
  )
}
const seen = (obs: readonly { checkpoint: string; value: unknown }[], at: string) =>
  obs.find((o) => o.checkpoint === at)?.value

// --- Histories. ---------------------------------------------------------------------------------

const none: History = {
  units: [],
  path: {},
  x: undefined,
  y: undefined,
  turns: TURNS.map(() => undefined),
  rtl: false,
  axis: 'translate',
  reduce: [],
}
const constructed = [
  {
    name: 'flexBasis and zoom as numbers',
    enters: ['plain number'],
    build: (): History => ({
      ...none,
      units: [
        ['flexBasis', 'plain', 100],
        ['zoom', 'plain', 2],
        ['width', 'plain', 40],
      ],
    }),
  },
  {
    name: 'line-height written hyphenated',
    enters: ['hyphenated number'],
    build: (): History => ({
      ...none,
      units: [
        ['line-height', 'plain', 2],
        ['z-index', 'timed', 3],
      ],
    }),
  },
  {
    name: 'a stroke drawn to nothing',
    enters: ['path'],
    build: (): History => ({ ...none, path: { length: 0, offset: 0.5 } }),
  },
  {
    name: 'an x written with calc, through transform',
    enters: ['css x'],
    build: (): History => ({
      ...none,
      x: 'calc(100% - 8px)',
      axis: 'transform',
      turns: [undefined, 10, undefined, undefined, undefined, undefined, undefined, undefined],
    }),
  },
  {
    name: 'right to left, x a number',
    enters: ['mirrored'],
    build: (): History => ({ ...none, x: 24, y: -8, rtl: true }),
  },
  {
    name: 'a highlight that moves, under reduced motion',
    enters: ['colour kept'],
    build: (): History => ({
      ...none,
      reduce: [
        ['x', 12],
        ['backgroundColor', 'red'],
      ],
    }),
  },
]
const histories = {
  arbitrary,
  states: ['plain number', 'hyphenated number', 'path', 'css x', 'mirrored', 'colour kept'],
  runs: 300,
  fixedSeeds: [20261204],
  constructed,
}
function reached(h: History) {
  return [
    ...(h.units.some(
      ([k, s, v]) =>
        s !== 'null' &&
        typeof v === 'number' &&
        k !== 'opacity' &&
        (NUMBERS as readonly string[]).includes(k),
    )
      ? ['plain number']
      : []),
    ...(h.units.some(
      ([k, s, v]) =>
        s !== 'null' &&
        typeof v === 'number' &&
        ['font-weight', 'z-index', 'line-height', 'flex-grow'].includes(k),
    )
      ? ['hyphenated number']
      : []),
    ...(h.path.length !== undefined || h.path.offset !== undefined ? ['path'] : []),
    ...(typeof h.x === 'string' && h.x.includes(' ') ? ['css x'] : []),
    ...(h.rtl && typeof h.x === 'number' ? ['mirrored'] : []),
    ...(h.reduce.some(([k]) => k !== 'opacity' && (FADES as readonly string[]).includes(k))
      ? ['colour kept']
      : []),
  ]
}

// --- The laws. ----------------------------------------------------------------------------------

const common = {
  histories,
  resolve: (h: History) => h,
  model,
  reached,
  driver,
}

oracleProperty({
  id: 'motion-values-units',
  law: {
    statement:
      'For every property and number, written camelCase or hyphenated, plain, as keyframes (the first counts) or with its own timing, the keyframe holds the number with px on a length property, deg on rotate, and as it is on a property whose CSS value is a plain number or a custom property; a string passes through unchanged, blur becomes filter: blur(), null leaves no keyframe, and pathLength, pathOffset and pathSpacing draw a stroke on a path 1 long, hidden at length 0.',
    authority:
      'values.ts cssValue: "`width: 100` is `100px`, `rotate: 45` is `45deg`", "Plain numbers: these stay numbers"; vael-motion skill, Units; CSS value types of each property (flex-basis <length>, zoom <number>).',
    limits: 'The listed properties; numbers from -500 to 500.',
  },
  ...common,
  owns: [
    'src/motion/values.ts#cssValue',
    'src/motion/values.ts#toKeyframe',
    'src/motion/values.ts#reduceValues',
    'src/motion/values.ts#reducePresence',
  ],
  check: (_h, obs, expected) =>
    differs('units', 'units', seen(obs, 'units'), expected.units) ??
    differs('path', 'units', seen(obs, 'path'), expected.path) ??
    pass,
  calibrations: [
    {
      name: 'flexBasis without its unit',
      law: 'units',
      history: { constructed: 'flexBasis and zoom as numbers' },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'units'
            ? { ...o, value: { flexBasis: '100', zoom: '2', width: '40px' } }
            : o,
        ),
    },
    {
      name: 'line-height in px',
      law: 'units',
      history: { constructed: 'line-height written hyphenated' },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'units' ? { ...o, value: { lineHeight: '2px', zIndex: '3px' } } : o,
        ),
    },
    {
      name: 'a stroke of nothing shown',
      law: 'units',
      history: { constructed: 'a stroke drawn to nothing' },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'path'
            ? {
                ...o,
                value: { strokeDasharray: '0 1', visibility: 'visible', strokeDashoffset: '-0.5' },
              }
            : o,
        ),
    },
  ],
})

oracleProperty({
  id: 'motion-values-composed',
  law: {
    statement:
      'For every x, y and set of one-axis turns, the keyframe moves by translate: x y (numbers in px, x mirrored in right-to-left layouts, strings as written), or by translate(x, y) first in transform, followed by perspective, rotateX, rotateY, scaleX, scaleY, scaleZ, skewX, skewY in that order with px, no unit and deg.',
    authority:
      'values.ts toKeyframe: "`x` mirrors in right-to-left layouts. `axis` names where x and y go", "composed into `transform` in this order"; vael-motion skill, Units (x mirrors in right-to-left layouts).',
    limits: 'Strings: percentages, calc(), var() and rem.',
  },
  ...common,
  owns: [
    'src/motion/values.ts#cssValue',
    'src/motion/values.ts#toKeyframe',
    'src/motion/values.ts#reduceValues',
    'src/motion/values.ts#reducePresence',
  ],
  check: (_h, obs, expected) =>
    differs('composed', 'composed', seen(obs, 'composed'), expected.composed) ?? pass,
  calibrations: [
    {
      name: 'calc split at its first space',
      law: 'composed',
      history: { constructed: 'an x written with calc, through transform' },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'composed'
            ? { ...o, value: { transform: 'translate(calc(100%, - 8px) 0) rotateX(10deg)' } }
            : o,
        ),
    },
  ],
})

oracleProperty({
  id: 'motion-values-reduced',
  law: {
    statement:
      'For every set of values, reduced motion keeps opacity and colours and drops movement, scale, rotation, blur, size and clipping; entering or leaving with no opacity left, it also fades from or to 0.',
    authority:
      'motion guide, Respect reduced motion: "keep their fades and drop movement and scale"; animate(): "under reduced motion only fades and colors animate"; css.ts plan: "Movement and blur drop; opacity and colour stay"; states.ts: "keeps colour and opacity".',
    limits: 'The listed properties.',
  },
  ...common,
  owns: [
    'src/motion/values.ts#cssValue',
    'src/motion/values.ts#toKeyframe',
    'src/motion/values.ts#reduceValues',
    'src/motion/values.ts#reducePresence',
  ],
  check: (_h, obs, expected) =>
    differs('reduced', 'reduced', seen(obs, 'reduced'), expected.reduced) ?? pass,
  calibrations: [
    {
      name: 'the colour dropped',
      law: 'reduced',
      history: { constructed: 'a highlight that moves, under reduced motion' },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'reduced'
            ? { ...o, value: { values: {}, presence: { opacity: 0 } } }
            : o,
        ),
    },
  ],
})
