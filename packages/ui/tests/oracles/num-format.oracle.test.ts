/**
 * This oracle owns the promise that InputNumber reads back the text it shows: whatever number it
 * formats, in any locale, mode, currency, fraction digits, grouping and affixes, parses as the number
 * the text names, and typing that text one character at a time is never refused. It is checked on
 * `parse` and `isPartial` from `useNumberFormat`, and owns `src/composables/useNumberFormat.ts`.
 *
 * ```ts
 * const { format, parse } = useNumberFormat({ mode: 'percent', maxFractionDigits: 1 })
 * parse(format(0.011)) // '1.1%' → 0.011, not 0.011000000000000001
 * ```
 *
 * A percent was divided by 100 in floating point, so "1.1%" put 0.011000000000000001 in the model.
 *
 * For any locale, mode (decimal, percent, currency), currency, fraction digits, grouping, prefix and
 * suffix, and any value: `format(v)` is the prefix, Intl's text for those options and the suffix (null
 * and NaN format as nothing), `parse(format(v))` is the double nearest the decimal the text shows (moved
 * two places for a percent), and every prefix of `format(v)` typed a digit, separator, sign or currency
 * letter at a time (a literal or affix whole) is a partial or a full number, as InputNumber's
 * `beforeinput` gate asks.
 *
 * The model reads the shown number from Intl's own `formatToParts` (sign, integer, fraction), with
 * digits of any numbering system mapped to 0–9.
 *
 * Limits: values whose shown text is exactly zero compare without sign; an affix typed letter by letter is
 * not checked.
 */
import fc from 'fast-check'
import { differs, oracleProperty, pass } from '@tanstack/oracles'
import { useNumberFormat } from '../../src/composables/useNumberFormat'

const LOCALES = [
  'en-US',
  'en-GB',
  'en-IN',
  'de',
  'de-CH',
  'fr',
  'fr-CH',
  'fr-CA',
  'es',
  'it',
  'pt-BR',
  'nl',
  'sv',
  'fi',
  'nb',
  'pl',
  'ru',
  'cs',
  'tr',
  'ja',
  'zh-CN',
  'ko',
  'ar-EG',
  'ar',
  'fa',
  'he',
  'hi',
  'bn',
  'mr',
  'ne',
  'th',
  'vi',
  'hu',
  'el',
  'bg',
  'lt',
  'et',
  'ur',
  'ps',
  'my',
  'km',
  'sw',
  'is',
  'kk',
  'ka',
  'hy',
  'si',
  'am',
  'ckb',
  'dz',
  'bo',
  'as',
]
const CURRENCIES = ['USD', 'EUR', 'JPY', 'CHF', 'GBP', 'INR', 'MAD', 'BHD', 'KWD', 'AED']
type Mode = 'decimal' | 'percent' | 'currency'
interface History {
  locale: string
  mode: Mode
  currency: string
  /** [min, max] fraction digits, or none. */
  digits: [number, number] | null
  grouping: boolean
  prefix: string
  suffix: string
  value: number
}
interface Plan {
  history: History
  options: Parameters<typeof useNumberFormat>[0]
}
function resolve(h: History): Plan {
  return {
    history: h,
    options: {
      locale: h.locale,
      mode: h.mode,
      currency: h.mode === 'currency' ? h.currency : undefined,
      minFractionDigits: h.digits?.[0],
      maxFractionDigits: h.digits?.[1],
      useGrouping: h.grouping,
      prefix: h.prefix || undefined,
      suffix: h.suffix || undefined,
    },
  }
}

// --- The model: the number Intl's own parts show. -------------------------------------------------

const DIGITS = new Map<string, string>()
for (const numberingSystem of Intl.supportedValuesOf('numberingSystem')) {
  try {
    const f = new Intl.NumberFormat('en', { numberingSystem, useGrouping: false })
    for (let d = 0; d < 10; d++)
      if ([...f.format(d)].length === 1) DIGITS.set(f.format(d), String(d))
  } catch {}
}
function model({ history: h }: Plan): { read: number; text: string } {
  const nf = new Intl.NumberFormat(h.locale, {
    style: h.mode,
    currency: h.mode === 'currency' ? h.currency : undefined,
    minimumFractionDigits: h.digits?.[0],
    maximumFractionDigits: h.digits?.[1],
    useGrouping: h.grouping,
  })
  const parts = nf.formatToParts(h.value)
  const ascii = (t: string) => t.replace(/\p{Nd}/gu, (c) => DIGITS.get(c)!)
  const int = parts
    .filter((p) => p.type === 'integer')
    .map((p) => ascii(p.value))
    .join('')
  const frac = parts
    .filter((p) => p.type === 'fraction')
    .map((p) => ascii(p.value))
    .join('')
  const sign = parts.some((p) => p.type === 'minusSign') ? '-' : ''
  const read = Number(`${sign}${int}${frac ? `.${frac}` : ''}${h.mode === 'percent' ? 'e-2' : ''}`)
  return { read: read + 0, text: `${h.prefix}${nf.format(h.value)}${h.suffix}` }
}

// --- The driver. ----------------------------------------------------------------------------------

const attempt = <R>(run: () => R): R | { threw: string } => {
  try {
    return run()
  } catch (error) {
    return { threw: String(error) }
  }
}
function driver(plan: Plan, observe: (checkpoint: string, value: unknown) => void) {
  const f = useNumberFormat(plan.options)
  const text = f.format(plan.history.value)
  observe('text', text)
  // `formatOptions` are the Intl options the text was written with; null and NaN write nothing.
  observe(
    'options',
    new Intl.NumberFormat(plan.history.locale, f.formatOptions.value).format(plan.history.value),
  )
  observe('empty', [f.format(null), f.format(Number.NaN)])
  observe(
    'read',
    attempt(() => (f.parse(text) ?? NaN) + 0),
  )
  // Typed one character at a time through digits, separators and signs; a currency, a literal or an
  // affix arrives whole.
  const h = plan.history
  const parts = new Intl.NumberFormat(h.locale, {
    style: h.mode,
    currency: h.mode === 'currency' ? h.currency : undefined,
    minimumFractionDigits: h.digits?.[0],
    maximumFractionDigits: h.digits?.[1],
    useGrouping: h.grouping,
  }).formatToParts(h.value)
  const SINGLE = new Set([
    'integer',
    'fraction',
    'group',
    'decimal',
    'minusSign',
    'plusSign',
    'percentSign',
    // A currency code is typed a letter at a time ("C", "CH", "CHF").
    'currency',
  ])
  const tokens = [
    h.prefix,
    ...parts.flatMap((p) => (SINGLE.has(p.type) ? [...p.value] : [p.value])),
    h.suffix,
  ]
    .filter(Boolean)
    // An invisible bidi mark (RLM) arrives with what follows it.
    .reduce<string[]>((out, t) => {
      if (out.length && /^\p{Cf}+$/u.test(out.at(-1)!)) out[out.length - 1] += t
      else out.push(t)
      return out
    }, [])
  const refused = tokens
    .map((_, i) => tokens.slice(0, i + 1).join(''))
    .find((typed) => !f.isPartial(typed) && f.parse(typed) === null)
  observe('refused', refused ?? null)
}
const seen = (obs: readonly { checkpoint: string; value: unknown }[], at: string) =>
  obs.find((o) => o.checkpoint === at)?.value

// --- Histories. -----------------------------------------------------------------------------------

const arbitrary: fc.Arbitrary<History> = fc.record({
  locale: fc.constantFrom(...LOCALES),
  mode: fc.constantFrom<Mode>('decimal', 'percent', 'currency'),
  currency: fc.constantFrom(...CURRENCIES),
  digits: fc.option(fc.tuple(fc.integer({ min: 0, max: 3 }), fc.integer({ min: 3, max: 6 }))),
  grouping: fc.boolean(),
  prefix: fc.constantFrom('', '~', 'Σ '),
  suffix: fc.constantFrom('', ' kg', '/h'),
  value: fc.oneof(
    fc.double({ min: -1e9, max: 1e9, noNaN: true }),
    fc.integer({ min: -100000, max: 100000 }).map(
      (n) => n / 1000,
      (v) => {
        if (typeof v !== 'number' || !Number.isInteger(v * 1000)) throw new Error('not thousandths')
        return Math.round(v * 1000)
      },
    ),
  ),
})
const at = (over: Partial<History>): History => ({
  locale: 'en-US',
  mode: 'decimal',
  currency: 'USD',
  digits: null,
  grouping: true,
  prefix: '',
  suffix: '',
  value: 1234.5,
  ...over,
})
const constructed = [
  {
    name: 'en-US, 1.1%',
    enters: ['percent'],
    build: () => at({ mode: 'percent', digits: [0, 3], value: 0.011 }),
  },
  {
    name: 'de, -1.234,5',
    enters: ['comma decimal'],
    build: () => at({ locale: 'de', value: -1234.5 }),
  },
  {
    name: 'fr, € with spaces',
    enters: ['comma decimal'],
    build: () => at({ locale: 'fr', mode: 'currency', currency: 'EUR', value: 1234567.89 }),
  },
  {
    name: 'ar-EG, Arabic digits',
    enters: ['other digits'],
    build: () => at({ locale: 'ar-EG', value: -12.5 }),
  },
  {
    name: 'de-CH, CHF',
    enters: [],
    build: () => at({ locale: 'de-CH', mode: 'currency', currency: 'CHF', value: 1234.5 }),
  },
  { name: 'en-US, kg suffix', enters: [], build: () => at({ suffix: ' kg', value: 12.5 }) },
  {
    name: 'fr-CA, $ US',
    enters: ['comma decimal'],
    build: () => at({ locale: 'fr-CA', mode: 'currency', value: -1234.5 }),
  },
]
const reached = (plan: Plan) => {
  const decimal = new Intl.NumberFormat(plan.history.locale)
    .formatToParts(1.5)
    .find((p) => p.type === 'decimal')?.value
  return [
    ...(plan.history.mode === 'percent' ? ['percent'] : []),
    ...(decimal && decimal !== '.' ? ['comma decimal'] : []),
    ...(/[^\d]/.test(new Intl.NumberFormat(plan.history.locale).format(1).replace(/\s/g, ''))
      ? ['other digits']
      : []),
  ]
}

oracleProperty({
  id: 'num-format-reads-what-it-shows',
  law: {
    statement:
      'For any locale, mode, currency, fraction digits, grouping, affixes and value, format(v) is the prefix, the Intl text for those options (`formatOptions`) and the suffix, and null or NaN format as nothing; parse(format(v)) is the double nearest the decimal the text shows (moved two places for a percent), and every prefix of format(v), typed a digit, separator, sign or currency letter at a time, is a partial or a full number.',
    authority:
      'useNumberFormat: `format` "`null`/`NaN` → `\'\'`. Always the full localized+affixed string", `formatOptions` "The `Intl.NumberFormat` options built from `mode`, `currency`, fraction digits and grouping"; `parse` "`null` for anything that isn\'t a complete, unambiguous number", `isPartial` "True for legal mid-typing states"; InputNumber: "beforeinput gates keystrokes via useNumberFormat.isPartial/parse"; Intl.NumberFormat formatToParts gives the shown sign, integer and fraction.',
    limits: 'A shown zero compares without sign; an affix typed letter by letter is not checked.',
  },
  owns: ['src/composables/useNumberFormat.ts#useNumberFormat'],
  histories: {
    arbitrary,
    states: ['percent', 'comma decimal', 'other digits'],
    runs: 800,
    fixedSeeds: [20261204],
    constructed,
  },
  resolve,
  model,
  reached,
  driver,
  check: (_plan, obs, expected) =>
    differs('text', 'writes what Intl writes', seen(obs, 'text'), expected.text) ??
    differs(
      'options',
      'writes what Intl writes',
      `${_plan.history.prefix}${seen(obs, 'options')}${_plan.history.suffix}`,
      expected.text,
    ) ??
    differs('empty', 'writes what Intl writes', seen(obs, 'empty'), ['', '']) ??
    differs('read', 'reads what it shows', seen(obs, 'read'), expected.read) ??
    differs('refused', 'typing is never refused', seen(obs, 'refused'), null) ??
    pass,
  calibrations: [
    {
      name: 'percent divided in floating point',
      law: 'reads what it shows',
      history: { constructed: 'en-US, 1.1%' },
      corrupt: (trace) =>
        trace.map((o) => (o.checkpoint === 'read' ? { ...o, value: 1.1 / 100 } : o)),
    },
  ],
})

// --- A second law: numbers a person types. --------------------------------------------------------

type Junk = null | 'letter' | 'inner minus' | 'exponent' | 'doubled minus' | 'bad group'
interface Typed {
  locale: string
  mode: Mode
  sign: null | 'ascii' | 'locale'
  int: number
  grouped: boolean
  /** Fraction digits, two wide when `wide` or over 9. */
  frac: number | null
  wide: boolean
  /** The locale's decimal, or an ASCII point. */
  ascii: boolean
  affixes: boolean
  junk: Junk
  at: number
}
const symbols = (locale: string) => {
  const parts = new Intl.NumberFormat(locale).formatToParts(-12345.6)
  const of = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return { group: of('group'), decimal: of('decimal'), minus: of('minusSign') }
}
const PLAIN = LOCALES.filter((l) => /^\d$/.test(new Intl.NumberFormat(l).format(1)))
const fracText = (t: Typed) =>
  t.frac === null ? null : String(t.frac).padStart(t.wide || t.frac > 9 ? 2 : 1, '0')
function typedText(t: Typed): string {
  const { group, decimal, minus } = symbols(t.locale)
  const frac = fracText(t)
  const int = t.grouped ? String(t.int).replace(/\B(?=(\d{3})+(?!\d))/g, group) : String(t.int)
  // A point beside dot grouping ("1.000.5") is ambiguous: the locale's decimal there.
  const point = t.ascii && !(t.grouped && group === '.' && t.int > 999) ? '.' : decimal
  let body = `${int}${frac === null ? '' : `${point}${frac}`}`
  if (t.junk === 'letter')
    body = `${body.slice(0, t.at % (body.length + 1))}x${body.slice(t.at % (body.length + 1))}`
  if (t.junk === 'inner minus') body = `${body.slice(0, 1)}-${body.slice(1)}`
  if (t.junk === 'exponent') body = `${body}e3`
  // Dot grouping then a short group: "1.000.0" is no number.
  if (t.junk === 'bad group' && group === '.' && t.int > 999)
    body = `${String(t.int).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}.${t.int % 10}`
  const sign = t.sign === 'ascii' ? '-' : t.sign === 'locale' ? minus : ''
  const text = `${t.junk === 'doubled minus' ? '-' : ''}${sign}${body}`
  return t.affixes ? `~${text} kg` : text
}
function typedModel(t: Typed): { read: number | null; refused: boolean } {
  // A "doubled" minus with no sign is a single leading minus.
  const lone = t.junk === 'doubled minus' && !t.sign
  // A short group only breaks dot grouping; elsewhere the text is untouched.
  const harmless = t.junk === 'bad group' && (symbols(t.locale).group !== '.' || t.int < 1000)
  // "1.000.0" is on the way to "1.000.000": not a number yet, but not refused.
  if (t.junk && !lone && !harmless) return { read: null, refused: t.junk !== 'bad group' }
  const frac = fracText(t)
  const n = Number(`${t.int}${frac === null ? '' : `.${frac}`}${t.mode === 'percent' ? 'e-2' : ''}`)
  return { read: (t.sign || lone ? -n : n) + 0, refused: false }
}
const typedArbitrary: fc.Arbitrary<Typed> = fc.record({
  locale: fc.constantFrom(...PLAIN),
  mode: fc.constantFrom<Mode>('decimal', 'percent'),
  sign: fc.constantFrom(null, 'ascii' as const, 'locale' as const),
  int: fc.integer({ min: 1, max: 99999999 }),
  grouped: fc.boolean(),
  frac: fc.option(fc.integer({ min: 0, max: 99 })),
  wide: fc.boolean(),
  ascii: fc.boolean(),
  affixes: fc.boolean(),
  junk: fc.constantFrom<Junk>(
    null,
    null,
    null,
    'letter',
    'inner minus',
    'exponent',
    'doubled minus',
    'bad group',
  ),
  at: fc.nat(20),
})
const typed = (over: Partial<Typed>): Typed => ({
  locale: 'en-US',
  mode: 'decimal',
  sign: null,
  int: 12,
  grouped: false,
  frac: null,
  wide: false,
  ascii: false,
  affixes: false,
  junk: null,
  at: 2,
  ...over,
})
oracleProperty({
  id: 'num-format-reads-typed-numbers',
  law: {
    statement:
      'A typed number (an optional leading minus, digits with or without the locale grouping, the locale decimal or a point, the affixes) reads as that number; a letter, a minus inside or doubled, an exponent, or a short group after dot grouping ("1.000.0") reads as nothing, and InputNumber refuses the keystroke (a short group, on the way to a longer number, is let through).',
    authority:
      'useNumberFormat `parse`: "`null` for anything that isn\'t a complete, unambiguous number"; InputNumber: "beforeinput gates keystrokes via useNumberFormat.isPartial/parse".',
    limits:
      'Locales with ASCII digits; one or two fraction digits after an ASCII point, which a locale grouping with dots reads as a decimal; no point beside dot grouping.',
  },
  owns: ['src/composables/useNumberFormat.ts#useNumberFormat'],
  histories: {
    arbitrary: typedArbitrary,
    states: ['junk', 'grouped'],
    runs: 600,
    fixedSeeds: [20261204],
    constructed: [
      { name: 'en-US, 12a', enters: ['junk'], build: () => typed({ junk: 'letter' }) },
      { name: 'en-US, 1-2', enters: ['junk'], build: () => typed({ junk: 'inner minus' }) },
      { name: 'en-US, 12e3', enters: ['junk'], build: () => typed({ junk: 'exponent' }) },
      {
        name: 'de, 1.000.0',
        enters: ['junk'],
        build: () => typed({ locale: 'de', int: 1000, junk: 'bad group' }),
      },
      {
        name: 'en-US, --12',
        enters: ['junk'],
        build: () => typed({ sign: 'ascii', junk: 'doubled minus' }),
      },
      {
        name: 'sv, −1 234,5',
        enters: ['grouped'],
        build: () => typed({ locale: 'sv', sign: 'locale', int: 1234, grouped: true, frac: 5 }),
      },
      {
        name: 'de, 1.234,5',
        enters: ['grouped'],
        build: () => typed({ locale: 'de', int: 1234, grouped: true, frac: 5 }),
      },
      {
        name: 'de, 1.5 typed with a point',
        enters: [],
        build: () => typed({ locale: 'de', int: 1, frac: 5, ascii: true }),
      },
    ],
  },
  resolve: (t: Typed) => ({ t, text: typedText(t) }),
  model: ({ t }) => typedModel(t),
  reached: ({ t }) => [
    ...(t.junk ? ['junk'] : []),
    ...(t.grouped && t.int > 999 ? ['grouped'] : []),
  ],
  driver: ({ t, text }, observe) => {
    const f = useNumberFormat({
      locale: t.locale,
      mode: t.mode,
      prefix: t.affixes ? '~' : undefined,
      suffix: t.affixes ? ' kg' : undefined,
    })
    observe(
      'read',
      attempt(() => {
        const n = f.parse(text)
        return n === null ? null : n + 0
      }),
    )
    observe('refused', !f.isPartial(text) && f.parse(text) === null)
  },
  check: (_plan, obs, expected) =>
    differs('read', 'reads the typed number', seen(obs, 'read'), expected.read) ??
    differs('refused', 'refuses what is not a number', seen(obs, 'refused'), expected.refused) ??
    pass,
  calibrations: [
    {
      name: 'stray letters dropped',
      law: 'reads the typed number',
      history: { constructed: 'en-US, 12a' },
      corrupt: (trace) => trace.map((o) => (o.checkpoint === 'read' ? { ...o, value: 12 } : o)),
    },
  ],
})
