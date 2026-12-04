/**
 * This oracle owns the promise that `parseMotionStyle` takes any data and gives back a style it can
 * trust, listing everything it left out. It owns `parseMotionStyle` in `src/motion/parse.ts`.
 *
 * ```ts
 * parseMotionStyle({ version: 1, dialog: { targets: { body: { steps: [{ after: 'x y', delay: 9 }] } } } })
 * // → style without them, issues: ['dialog.targets.body.steps[0].after: …', '….delay: …']
 * ```
 *
 * A step's `after` or `delay` that failed its check, any key of a step it didn't know, and any key
 * of a timed value other than its value, timing and delay were dropped without a word, against the
 * header's "dropped one by one and reported".
 *
 * For every input built from the style's own keys, with junk keys, functions and out-of-range or
 * unsafe values mixed in: it never throws; every value in the input is either in the style at the
 * same place, unchanged, or an issue names its place or a place above it; and the style it gives
 * back parses again to itself with no issues.
 *
 * The model is the input itself: the law is a walk over it, apart from the parser's own lists.
 *
 * An issue about part of a value (`x.value`) accounts for it.
 *
 * Limits: no DOM, so `CSS.supports` and selector parsing are not consulted; steps are objects.
 */
import { vi } from 'vitest'
import fc from 'fast-check'
import { differs, oracleProperty, pass } from '@tanstack/oracles'

const warned: string[] = []
vi.mock('../../src/motion/warn', () => ({ motionWarn: (message: string) => warned.push(message) }))
const { parseMotionStyle } = await import('../../src/motion/parse')

type Data = Record<string, unknown>
const isData = (v: unknown): v is Data => typeof v === 'object' && v !== null && !Array.isArray(v)
const fn = () => 1
// Values on and just past each documented edge, the words a style takes, and unsafe text.
const leaf = fc.oneof(
  fc.integer({ min: -3000, max: 3000 }),
  fc.constantFrom(
    0.5,
    1.2,
    2,
    2.01,
    -2,
    -2.01,
    0.05,
    0.04,
    50,
    51,
    100,
    101,
    -100,
    -101,
    2000,
    2001,
    10000,
    10001,
    -1,
    Number.NaN,
    Number.POSITIVE_INFINITY,
  ),
  fc.constantFrom(
    '10px',
    'red',
    'url(x)',
    'a/*b',
    'a\\b',
    'expression(1)',
    'snappy',
    'out',
    'ease-out',
    'var(--ui-ease-out)',
    'var(--ui-duration-enter)',
    '{',
    'rows:60%',
    'a:start',
    'a b',
    'end',
    'trigger',
    'wait',
    'sync',
    'pop',
    'hold',
    'mount',
    'visible',
    'together',
    'reverse',
    'li',
  ),
  fc.constantFrom(
    'x'.repeat(100),
    'x'.repeat(101),
    'x'.repeat(200),
    'x'.repeat(201),
    'x'.repeat(400),
    'x'.repeat(401),
  ),
  fc.boolean(),
  fc.constant(null),
  fc.constant(fn),
  fc.array(fc.integer({ min: -5, max: 5 }), { minLength: 1, maxLength: 3 }),
  fc.constantFrom(
    [],
    Array.from({ length: 12 }, () => 1),
    Array.from({ length: 13 }, () => 1),
    [1, 'url(x)'],
  ),
)
// A key's own words often, anything else sometimes.
const word = (...words: unknown[]) =>
  fc.oneof({ weight: 2, arbitrary: fc.constantFrom(...words) }, { weight: 1, arbitrary: leaf })
const edge = fc.constantFrom(0, 1, 2, 2.01, 0.05, 0.04, -0.01, 'a')
const opt = <T>(shape: { [K in keyof T]: fc.Arbitrary<T[K]> }) =>
  fc.record(shape, { requiredKeys: [] })
const timing = {
  spring: fc.oneof(word('snappy', 'gentle'), fc.record({ damping: edge, response: edge })),
  duration: leaf,
  easing: leaf,
}
const timed = opt({ value: leaf, ...timing, delay: leaf, times: leaf, foo: leaf })
const values = fc.oneof(
  {
    weight: 5,
    arbitrary: fc.dictionary(
      fc.constantFrom('x', 'opacity', 'scale', 'backgroundColor', 'width', 'foo', '__proto__'),
      fc.oneof(leaf, timed),
      { maxKeys: 3 },
    ),
  },
  { weight: 1, arbitrary: leaf },
)
const step = opt({ to: values, after: leaf, delay: leaf, ...timing, foo: leaf })
// A step that isn't an object only comes last, so the steps before it keep their places.
const steps = fc.oneof(
  {
    weight: 5,
    arbitrary: fc.tuple(fc.array(step, { maxLength: 2 }), fc.option(leaf, { nil: undefined })).map(
      ([s, tail]) => (tail === undefined ? s : [...s, tail]),
      (v) => {
        const list = v as unknown[]
        const tail = list.at(-1)
        return (
          isData(tail) || tail === undefined ? [list, undefined] : [list.slice(0, -1), tail]
        ) as never
      },
    ),
  },
  {
    weight: 1,
    arbitrary: fc.constantFrom(
      'a',
      Array.from({ length: 8 }, () => ({})),
      Array.from({ length: 9 }, () => ({})),
    ),
  },
)
const after = fc.oneof(
  leaf,
  fc.constantFrom(
    ['a', 'b:start'],
    Array.from({ length: 8 }, () => 'a'),
    Array.from({ length: 9 }, () => 'a'),
    ['a', 'a b'],
  ),
)
const target = fc.oneof(
  {
    weight: 6,
    arbitrary: opt({
      initial: values,
      exit: values,
      stagger: leaf,
      delay: leaf,
      after,
      select: leaf,
      slot: leaf,
      steps,
      ...timing,
      foo: leaf,
    }),
  },
  { weight: 1, arbitrary: leaf },
)
const byName = <T>(names: string[], each: fc.Arbitrary<T>) =>
  fc.oneof(
    { weight: 6, arbitrary: fc.dictionary(fc.constantFrom(...names), each, { maxKeys: 2 }) },
    { weight: 1, arbitrary: leaf },
  )
const parts = byName(['root', 'panel', '9x'], values)
const plain = {
  resize: leaf,
  swap: word('sync', 'wait'),
  stagger: leaf,
  when: word('mount', 'visible'),
  morph: word('trigger'),
  exitOrder: word('together', 'reverse'),
  leaving: word('pop', 'hold'),
  ...timing,
  foo: leaf,
}
const inner = opt({ initial: parts, ...plain })
const component = fc.oneof(
  {
    weight: 6,
    arbitrary: opt({
      initial: parts,
      exit: parts,
      targets: byName(['body', 'rows', 'a b'], target),
      states: byName(['open', 'hover'], parts),
      chips: fc.oneof(inner, leaf),
      items: inner,
      ...plain,
    }),
  },
  { weight: 1, arbitrary: leaf },
)
const role = fc.oneof(
  {
    weight: 6,
    arbitrary: opt({
      initial: values,
      exit: values,
      surface: values,
      active: values,
      hover: values,
      morph: fc.oneof(word('trigger'), opt({ from: word('trigger'), hide: leaf, foo: leaf })),
      exitOrder: word('together', 'reverse'),
      swap: word('sync', 'wait'),
      resize: leaf,
      stagger: leaf,
      leaving: word('pop', 'hold'),
      appear: leaf,
      ...timing,
      foo: leaf,
    }),
  },
  { weight: 1, arbitrary: leaf },
)
const arbitrary = fc.oneof(
  {
    weight: 20,
    arbitrary: opt({
      version: fc.constantFrom(1, 1, 1, 2),
      spring: timing.spring,
      filters: byName(
        ['soft', '9'],
        fc.oneof(
          opt({
            blur: leaf,
            contrast: fc.oneof(
              leaf,
              fc.tuple(
                fc.constantFrom(-101, -100, 0, 100, 101, 'a'),
                fc.constantFrom(-101, -100, 0, 100, 101, 'a'),
              ),
              fc.constant([1, 2, 3]),
            ),
            foo: leaf,
          }),
          leaf,
        ),
      ),
      presets: byName(['rise', 'a b'], target),
      valueSwap: leaf,
      overlay: role,
      list: role,
      reveal: role,
      press: role,
      content: target,
      dialog: component,
      menu: component,
      // An unknown key holding what a component would.
      foo: fc.oneof(leaf, opt({ resize: fc.boolean() })),
    }),
  },
  { weight: 1, arbitrary: leaf },
) as fc.Arbitrary<Data>

// --- The law, as a walk over the input. ---------------------------------------------------------

function same(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (Array.isArray(a) && Array.isArray(b))
    return a.length === b.length && a.every((x, i) => same(x, b[i]))
  if (isData(a) && isData(b)) {
    const ka = Object.keys(a)
    return (
      ka.length === Object.keys(b).length &&
      ka.every((k) => Object.hasOwn(b, k) && same(a[k], b[k]))
    )
  }
  return false
}
// Every value of the input, by its place: `dialog.targets.body.steps[0].after`.
function leaves(input: unknown, path: string, out: [string, unknown][] = []): [string, unknown][] {
  if (!isData(input)) return out
  for (const key of Object.keys(input)) {
    const value = input[key]
    const at = path ? `${path}.${key}` : key
    if (key === 'steps' && Array.isArray(value))
      value.forEach((s, i) =>
        isData(s) ? leaves(s, `${at}[${i}]`, out) : out.push([`${at}[${i}]`, s]),
      )
    else if (isData(value) && Object.keys(value).length) leaves(value, at, out)
    else out.push([at, value])
  }
  return out
}
function at(style: unknown, path: string): { found: boolean; value?: unknown } {
  let here: unknown = style
  for (const part of path.split(/\.|(?=\[)/)) {
    const index = /^\[(\d+)\]$/.exec(part)
    if (index) {
      if (!Array.isArray(here)) return { found: false }
      here = here[Number(index[1])]
    } else {
      if (!isData(here) || !Object.hasOwn(here, part)) return { found: false }
      here = here[part]
    }
  }
  return { found: true, value: here }
}
const covers = (issue: string, path: string) => {
  const named = issue.split(':')[0]!.replace(/^style\./, '')
  return (
    issue.startsWith('not a motion style') ||
    path === named ||
    path.startsWith(`${named}.`) ||
    path.startsWith(`${named}[`) ||
    named.startsWith(`${path}.`)
  )
}

// --- The model: the style, from the documented shape of MotionStyle. ---------------------------

const SPRING_NAMES = ['snappy', 'smooth', 'bouncy', 'gentle']
const PROPS = new Set([
  'x',
  'y',
  'blur',
  'opacity',
  'scale',
  'rotate',
  'rotateX',
  'rotateY',
  'scaleX',
  'scaleY',
  'scaleZ',
  'skewX',
  'skewY',
  'perspective',
  'translate',
  'transform',
  'transformOrigin',
  'filter',
  'backdropFilter',
  'clipPath',
  'color',
  'backgroundColor',
  'borderColor',
  'borderRadius',
  'boxShadow',
  'outlineColor',
  'letterSpacing',
])
const NAMED = /^[a-z][\w-]{0,31}$/i
const RISKY = /url\(|[{};<>]|\/\*|\\|expression\(/i
const MOMENT = /^[a-z][\w-]{0,31}(:(start|settle|\d{1,3}(\.\d+)?%))?$/i
const WORDS = ['end', 'center', 'edges', 'random']
const within = (v: unknown, min: number, max: number) =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max
const safe = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.length <= max && !RISKY.test(v)
const own = (v: unknown): [string, unknown][] =>
  isData(v)
    ? Object.entries(v).filter(
        ([k, x]) =>
          !['__proto__', 'constructor', 'prototype'].includes(k) && typeof x !== 'function',
      )
    : []
const staggerOk = (v: unknown) => within(v, 0, 1) || v === true || WORDS.includes(v as string)
function springOf(v: unknown) {
  if (typeof v === 'string' && SPRING_NAMES.includes(v)) return v
  if (isData(v) && within(v.damping, 0, 2) && within(v.response, 0.05, 2))
    return { damping: v.damping, response: v.response }
  return undefined
}
function timingOf(input: Data, out: Data) {
  const spring = input.spring === undefined ? undefined : springOf(input.spring)
  if (spring) out.spring = spring
  const d = input.duration
  // A duration in ms up to 2000, or a `--ui-duration-*` token, by name or as var().
  if (
    within(d, 0, 2000) ||
    (typeof d === 'string' && /^(var\(--ui-duration-[a-z-]+\)|[a-z]+(-[a-z]+)*)$/.test(d))
  )
    out.duration = d
  // Without a DOM, any short safe string passes as an easing.
  if (safe(input.easing, 400)) out.easing = input.easing
  if (spring) {
    delete out.duration
    delete out.easing
  }
}
const valueOk = (v: unknown) =>
  typeof v === 'number' ? Number.isFinite(v) && Math.abs(v) <= 10000 : safe(v, 200)
function valuesOf(input: unknown): Data | undefined {
  if (!isData(input)) return undefined
  const out: Data = {}
  for (const [key, raw] of own(input)) {
    if (!PROPS.has(key)) continue
    const ok = (v: unknown) =>
      Array.isArray(v) ? v.length >= 1 && v.length <= 12 && v.every(valueOk) : valueOk(v)
    if (isData(raw)) {
      if (!ok(raw.value)) continue
      const t: Data = { value: raw.value }
      timingOf(raw, t)
      if (within(raw.delay, 0, 2)) t.delay = raw.delay
      out[key] = t
    } else if (ok(raw)) out[key] = raw
  }
  return out
}
function targetOf(input: unknown): Data | undefined {
  if (!isData(input)) return undefined
  const out: Data = {}
  timingOf(input, out)
  for (const [key, raw] of own(input)) {
    if ((key === 'initial' || key === 'exit') && valuesOf(raw)) out[key] = valuesOf(raw)
    else if (key === 'stagger' && staggerOk(raw)) out.stagger = raw
    else if (key === 'delay' && within(raw, -2, 2)) out.delay = raw
    else if (
      key === 'after' &&
      (Array.isArray(raw) ? raw : [raw]).every((m) => typeof m === 'string' && MOMENT.test(m)) &&
      (!Array.isArray(raw) || raw.length <= 8)
    )
      out.after = raw
    else if ((key === 'select' || key === 'slot') && safe(raw, 100)) out[key] = raw
    else if (key === 'steps' && Array.isArray(raw) && raw.length <= 8)
      out.steps = raw.filter(isData).map((step) => {
        const s: Data = {}
        timingOf(step, s)
        if (step.to !== undefined && valuesOf(step.to)) s.to = valuesOf(step.to)
        if (typeof step.after === 'string' && MOMENT.test(step.after)) s.after = step.after
        if (within(step.delay, -2, 2)) s.delay = step.delay
        return s
      })
  }
  return out
}
const named = (input: unknown, each: (v: unknown) => Data | undefined, names = NAMED) =>
  Object.fromEntries(
    own(input).flatMap(([k, v]) => (names.test(k) && each(v) ? [[k, each(v)]] : [])),
  )
const partsOf = (input: unknown) => (isData(input) ? named(input, valuesOf) : undefined)
function componentOf(input: unknown): Data | undefined {
  if (!isData(input)) return undefined
  const out: Data = {}
  timingOf(input, out)
  for (const [key, raw] of own(input)) {
    if ((key === 'initial' || key === 'exit') && partsOf(raw)) out[key] = partsOf(raw)
    else if (key === 'targets' && isData(raw)) out.targets = named(raw, targetOf)
    else if (key === 'states' && isData(raw)) out.states = named(raw, partsOf, /^/)
    else if (key === 'resize' && typeof raw === 'boolean') out.resize = raw
    else if (key === 'swap' && (raw === 'sync' || raw === 'wait')) out.swap = raw
    else if (key === 'stagger' && staggerOk(raw)) out.stagger = raw
    else if ((key === 'chips' || key === 'items') && componentOf(raw)) out[key] = componentOf(raw)
    else if (key === 'when' && (raw === 'mount' || raw === 'visible')) out.when = raw
    else if (key === 'morph' && raw === 'trigger') out.morph = raw
    else if (key === 'exitOrder' && (raw === 'together' || raw === 'reverse')) out.exitOrder = raw
    else if (key === 'leaving' && (raw === 'pop' || raw === 'hold')) out.leaving = raw
  }
  return out
}
function roleOf(name: string, input: unknown): Data | undefined {
  if (name === 'content') return targetOf(input)
  if (!isData(input)) return undefined
  const out: Data = {}
  timingOf(input, out)
  for (const [key, raw] of own(input)) {
    const look =
      (['overlay', 'list', 'reveal'].includes(name) && (key === 'initial' || key === 'exit')) ||
      (name === 'overlay' && key === 'surface') ||
      (name === 'press' && (key === 'active' || key === 'hover'))
    if (look) {
      if (valuesOf(raw)) out[key] = valuesOf(raw)
    } else if (name === 'overlay' && key === 'morph') {
      if (raw === 'trigger') out.morph = raw
      else if (
        isData(raw) &&
        raw.from === 'trigger' &&
        Object.keys(raw).every((k) => k === 'from' || k === 'hide') &&
        (raw.hide === undefined || typeof raw.hide === 'boolean')
      )
        out.morph = { from: 'trigger', ...(raw.hide === undefined ? {} : { hide: raw.hide }) }
    } else if (
      name === 'overlay' &&
      key === 'exitOrder' &&
      (raw === 'together' || raw === 'reverse')
    )
      out.exitOrder = raw
    else if (name === 'overlay' && key === 'swap' && (raw === 'sync' || raw === 'wait'))
      out.swap = raw
    else if (name === 'overlay' && key === 'resize' && typeof raw === 'boolean') out.resize = raw
    else if (name === 'list' && key === 'stagger' && staggerOk(raw)) out.stagger = raw
    else if (name === 'list' && key === 'leaving' && (raw === 'pop' || raw === 'hold'))
      out.leaving = raw
    else if (name === 'list' && key === 'appear' && typeof raw === 'boolean') out.appear = raw
  }
  return out
}
function styleOf(input: unknown): Data {
  const out: Data = { version: 1 }
  if (!isData(input) || input.version !== 1) return out
  for (const [key, raw] of own(input)) {
    if (key === 'spring' && springOf(raw)) out.spring = springOf(raw)
    else if (key === 'filters' && isData(raw))
      out.filters = Object.fromEntries(
        own(raw).flatMap(([name, f]) => {
          if (!NAMED.test(name) || !isData(f)) return []
          const c = f.contrast
          return [
            [
              name,
              {
                ...(within(f.blur, 0, 50) ? { blur: f.blur } : {}),
                ...(Array.isArray(c) &&
                c.length === 2 &&
                within(c[0], -100, 100) &&
                within(c[1], -100, 100)
                  ? { contrast: [c[0], c[1]] }
                  : {}),
              },
            ],
          ]
        }),
      )
    else if (key === 'presets' && isData(raw)) out.presets = named(raw, targetOf)
    else if (key === 'valueSwap' && typeof raw === 'boolean') out.valueSwap = raw
    else if (['overlay', 'list', 'reveal', 'press', 'content'].includes(key) && roleOf(key, raw))
      out[key] = roleOf(key, raw)
    else if ((key === 'dialog' || key === 'menu') && componentOf(raw)) out[key] = componentOf(raw)
  }
  return out
}

interface Expected {
  style: Data
  unaccounted: string[]
  again: { issues: string[]; same: boolean }
}
const model = (input: Data): Expected => ({
  style: styleOf(input),
  unaccounted: [],
  again: { issues: [], same: true },
})

// Observations are data: a function kept in the style shows as its name.
const plainData = (v: unknown): unknown =>
  typeof v === 'function'
    ? '[function]'
    : Array.isArray(v)
      ? v.map(plainData)
      : isData(v)
        ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plainData(x)]))
        : v
function driver(input: Data, observe: (checkpoint: string, value: unknown) => void) {
  let result: { style: unknown; issues: string[] }
  warned.length = 0
  try {
    result = parseMotionStyle(input) as { style: unknown; issues: string[] }
    if (!isData(result) || !Array.isArray(result.issues)) throw new Error('no style and issues')
  } catch (error) {
    observe('threw', String(error))
    return
  }
  observe('threw', false)
  observe('style', plainData(result.style))
  // A development warning, once, naming every issue; none when there are none.
  observe('warned', {
    times: warned.length,
    all: result.issues.every((issue) => warned[0]?.includes(issue) ?? false),
    issues: result.issues.length > 0,
  })
  const unaccounted = leaves(input, '')
    .filter(([path]) => path !== 'version')
    .filter(([path, value]) => {
      const kept = at(result.style, path)
      return (
        !(kept.found && same(kept.value, value)) &&
        !result.issues.some((issue) => covers(issue, path))
      )
    })
    .map(([path]) => path)
  observe('unaccounted', unaccounted)
  try {
    const again = parseMotionStyle(result.style as never) as { style: unknown; issues: string[] }
    observe('again', { issues: again.issues, same: same(again.style, result.style) })
  } catch (error) {
    observe('again', `threw ${String(error)}`)
  }
}

// --- Histories. ---------------------------------------------------------------------------------

const constructed = [
  {
    name: 'a clean style',
    enters: ['clean'],
    build: (): Data => ({ version: 1, spring: 'snappy', list: { stagger: 0.5 } }),
  },
  {
    name: 'a step with a bad after and delay',
    enters: ['step dropped'],
    build: (): Data => ({
      version: 1,
      dialog: { targets: { body: { steps: [{ after: 'a b', delay: 9, foo: 1 }] } } },
    }),
  },
  {
    name: 'a timed value with keys it does not take',
    enters: ['timed extra'],
    build: (): Data => ({
      version: 1,
      overlay: { initial: { opacity: { value: 0, times: [0, 1], foo: 1 } } },
    }),
  },
  {
    name: 'a proto key from JSON',
    enters: ['forbidden'],
    build: (): Data => JSON.parse('{"version":1,"press":{"active":{"__proto__":1}}}') as Data,
  },
]
const hasKey = (
  input: unknown,
  test: (key: string, parent: Data, path: string) => boolean,
  path = '',
): boolean =>
  isData(input) &&
  Object.keys(input).some(
    (k) =>
      test(k, input, path) ||
      hasKey(input[k], test, `${path}.${k}`) ||
      (Array.isArray(input[k]) &&
        (input[k] as unknown[]).some((s) => hasKey(s, test, `${path}.${k}[]`))),
  )
function reached(input: Data) {
  return [
    ...(same(styleOf(input), input) ? ['clean'] : []),
    ...(hasKey(input, (k, _p, path) => path.endsWith('steps[]') && k !== 'to')
      ? ['step dropped']
      : []),
    ...(hasKey(input, (k, p) => 'value' in p && (k === 'times' || k === 'foo'))
      ? ['timed extra']
      : []),
    ...(hasKey(input, (k) => k === '__proto__') ? ['forbidden'] : []),
  ]
}

oracleProperty({
  id: 'motion-parse-accounted',
  law: {
    statement:
      'For every input, parseMotionStyle keeps exactly what the documented shape of a style allows (known keys, finite numbers in range, short strings with no url(), braces, comments or backslashes, names and moments by their pattern; a spring drops duration and easing) and never throws; every value in the input is either in the style at the same place and unchanged, or an issue names its place or a place above it; and the style parses again to itself with no issues.',
    authority:
      'parse.ts header: "Unknown keys, functions and out-of-range or unsafe values are dropped one by one and reported; it never throws"; parseMotionStyle: "Unsafe or unknown parts are dropped and listed in `issues`".',
    limits: 'No DOM: CSS and selector checks are not consulted. Steps are objects.',
  },
  owns: ['src/motion/parse.ts#parseMotionStyle'],
  histories: {
    arbitrary,
    states: ['clean', 'step dropped', 'timed extra', 'forbidden'],
    runs: 1500,
    fixedSeeds: [20261204],
    constructed,
  },
  resolve: (h: Data) => h,
  model,
  reached,
  driver,
  check: (_h, obs, owed) => {
    const seen = (c: string) => obs.find((o) => o.checkpoint === c)?.value
    return (
      differs('threw', 'accounted', seen('threw'), false) ??
      differs('style', 'kept', seen('style'), owed.style) ??
      differs('unaccounted', 'accounted', seen('unaccounted'), owed.unaccounted) ??
      differs('again', 'accounted', seen('again'), owed.again) ??
      differs(
        'warned',
        'accounted',
        seen('warned'),
        (() => {
          const w = seen('warned') as { issues: boolean } | undefined
          return { times: w?.issues ? 1 : 0, all: true, issues: w?.issues }
        })(),
      ) ??
      pass
    )
  },
  calibrations: [
    {
      name: 'a step delay lost without a word',
      law: 'accounted',
      history: { constructed: 'a step with a bad after and delay' },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'unaccounted'
            ? { ...o, value: ['dialog.targets.body.steps[0].delay'] }
            : o,
        ),
    },
    {
      name: 'an unsafe value kept',
      law: 'kept',
      history: { constructed: 'a timed value with keys it does not take' },
      corrupt: (trace) =>
        trace.map((o) =>
          o.checkpoint === 'style'
            ? {
                ...o,
                value: { version: 1, overlay: { initial: { opacity: { value: 'url(x)' } } } },
              }
            : o,
        ),
    },
  ],
})
