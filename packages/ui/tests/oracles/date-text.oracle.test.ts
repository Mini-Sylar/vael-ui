/**
 * This oracle owns the promise that DatePicker reads back the text it shows: whatever date, month,
 * year or time it displays in any locale, typed or edited back in, reads as that same value. It is
 * checked on what `parseDateText` (and `splitDateRange` for a range) returns. It owns those two in
 * `src/composables/dateText.ts`.
 *
 * ```ts
 * parseDateText('9 jan. 1999', { locale: 'sv' }) // → 1999-01-09: sv writes 1999-01-09 in numbers, day first beside a name
 * parseDateText('9 בינו׳ 1999', { locale: 'he' }) // → 1999-01-09: the month carries a prefix and a geresh
 * parseDateText('9 ene 2024, 12:05 a. m.', { locale: 'es', time: true }) // → 2024-01-09 00:05
 * parseDateText('2024(e)ko eka. 15(a), 12:30', { locale: 'eu', time: true }) // → 12:30, not 00:30
 * ```
 *
 * A locale's own words are where it goes wrong. The reader split text at spaces and punctuation, so
 * a month with a prefix or two words ("בינו׳", "de gen.", "Meán Fómhair"), a weekday joined to a day
 * ("日金曜日"), a day period with dots ("a. m.", "π.μ.") or a letter between hour and minute
 * ("12 h 05") didn't read; Basque's "(a)" after a day was taken for AM.
 *
 * For every locale, every date from 1977 to 2075 and every time, the
 * text DatePicker shows (a medium date, a month and year, a year, a date and time in either clock, a
 * time alone, a range) and the locale's short, long, full and default dates read back as the value
 * shown: the day, the month's 1st, January 1st, or the time on the given day. A medium date whose
 * month is cut to a start no other month shares ("Sept", "juil") reads as that month.
 *
 * The model is the value itself: Intl writes the text, and the date written is the answer.
 *
 * DatePicker writes every locale's dates in the Gregorian calendar its grid shows (fa, th, ar-SA
 * too), with the locale's own digits and month names.
 *
 * Limits: years 1977 to 2075, inside the two-digit window of 2026.
 */
import fc from 'fast-check'
import { differs, oracleProperty, pass } from '@tanstack/oracles'
import { parseDateText, splitDateRange } from '../../src/composables/dateText'

const ALL = [
  'en-US',
  'en-GB',
  'de',
  'fr',
  'es',
  'it',
  'pt-BR',
  'nl',
  'sv',
  'pl',
  'ru',
  'uk',
  'cs',
  'tr',
  'ja',
  'zh-CN',
  'zh-TW',
  'ko',
  'ar-EG',
  'he',
  'hi',
  'vi',
  'id',
  'fi',
  'da',
  'nb',
  'hu',
  'el',
  'ro',
  'bg',
  'hr',
  'sr',
  'sk',
  'lt',
  'lv',
  'et',
  'ca',
  'eu',
  'gl',
  'ms',
  'bn',
  'ta',
  'mr',
  'ur',
  'sw',
  'af',
  'zu',
  'is',
  'ga',
  'cy',
  'kk',
  'ka',
  'hy',
  'az',
  'uz',
  'mn',
  'km',
  'lo',
  'my',
  'am',
  'ne',
  'si',
  'fil',
  'es-MX',
  'fr-CA',
  'de-CH',
  'en-IN',
  'en-ZA',
  'zh-HK',
  'pt-PT',
  'sq',
  'mk',
  'bs',
  'sl',
  'be',
  'te',
  'kn',
  'ml',
  'gu',
  'pa',
  'as',
  'yo',
  'ig',
  'ti',
  'ckb',
  'dz',
  'bo',
  'fa',
  'th',
  'ps',
]
const LOCALES = [...ALL, 'ar-SA', 'th-TH']
const KINDS = [
  'medium',
  'short',
  'long',
  'full',
  'numeric',
  'month view',
  'year view',
  'date and time',
  'time alone',
  'range',
  'shortened',
] as const
type Kind = (typeof KINDS)[number]

interface History {
  locale: string
  kind: Kind
  hour12: boolean
  year: number
  month: number
  day: number
  hour: number
  minute: number
  /** A range's end, this many days after its start. */
  span: number
}
interface Plan {
  history: History
  text: string
  date: Date
  end: Date
}

const REFERENCE = 2026
function resolve(h: History): Plan {
  const last = new Date(h.year, h.month + 1, 0).getDate()
  const date = new Date(h.year, h.month, Math.min(h.day, last), h.hour, h.minute)
  const end = new Date(date.getFullYear(), date.getMonth(), date.getDate() + h.span)
  const f = (o: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(h.locale, { calendar: 'gregory', ...o })
  const time = f({ hour: 'numeric', minute: '2-digit', hour12: h.hour12 })
  const medium = f({ dateStyle: 'medium' })
  const text = {
    medium: () => medium.format(date),
    short: () => f({ dateStyle: 'short' }).format(date),
    long: () => f({ dateStyle: 'long' }).format(date),
    full: () => f({ dateStyle: 'full' }).format(date),
    numeric: () => f({}).format(date),
    'month view': () => f({ month: 'long', year: 'numeric' }).format(date),
    'year view': () => f({ year: 'numeric' }).format(date),
    'date and time': () => `${medium.format(date)}, ${time.format(date)}`,
    'time alone': () => time.format(date),
    range: () => `${medium.format(date)} – ${medium.format(end)}`,
    shortened: () => shortened(h.locale, date),
  }[h.kind]()
  return { history: h, text, date, end }
}

// The medium date with its month cut to the shortest start no other month's name shares ("janu").
const LATIN = new Set([
  'en-US',
  'en-GB',
  'de',
  'fr',
  'es',
  'it',
  'nl',
  'sv',
  'pl',
  'pt-BR',
  'da',
  'fi',
  'cs',
  'tr',
  'id',
])
function shortened(locale: string, date: Date): string {
  const medium = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', calendar: 'gregory' })
  if (!LATIN.has(locale)) return medium.format(date)
  const clean = (t: string) => t.toLocaleLowerCase(locale).replace(/\./g, '')
  const names = Array.from({ length: 12 }, (_, m) =>
    (['long', 'short'] as const).flatMap((month) =>
      [{ month }, { day: 'numeric', month }].map((o) =>
        clean(
          new Intl.DateTimeFormat(locale, o as Intl.DateTimeFormatOptions)
            .formatToParts(new Date(2000, m, 1))
            .find((p) => p.type === 'month')!.value,
        ),
      ),
    ),
  )
  const parts = medium.formatToParts(date)
  const full = names[date.getMonth()]![0]!
  for (let n = 3; n < full.length; n++) {
    const start = full.slice(0, n)
    const owners = names.filter((list) => list.some((name) => name.startsWith(start)))
    const exact = names.some((list) => list.includes(start))
    if (owners.length === 1 && !exact)
      return parts.map((p) => (p.type === 'month' ? start : p.value)).join('')
  }
  return medium.format(date)
}

// --- The model: the value the text was written from. ---------------------------------------------

const BASE = new Date(2020, 0, 1, 8, 15)
const stamp = (d: Date) =>
  `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`
function model({ history: h, date, end }: Plan): { read: string[] } {
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
  switch (h.kind) {
    case 'month view':
      return { read: [stamp(new Date(date.getFullYear(), date.getMonth(), 1))] }
    case 'year view':
      return { read: [stamp(new Date(date.getFullYear(), 0, 1))] }
    case 'date and time':
      return { read: [stamp(date)] }
    case 'time alone':
      return { read: [stamp(new Date(2020, 0, 1, date.getHours(), date.getMinutes()))] }
    case 'range':
      return { read: [stamp(day(date)), stamp(day(end))] }
    default:
      return { read: [stamp(day(date))] }
  }
}

// --- The driver: DatePicker's readOne for each kind. ---------------------------------------------

const attempt = <R>(run: () => R): R | { threw: string } => {
  try {
    return run()
  } catch (error) {
    return { threw: String(error) }
  }
}
function driver(plan: Plan, observe: (checkpoint: string, value: unknown) => void) {
  const { locale, kind } = plan.history
  const read = (text: string) => {
    const date = parseDateText(text, {
      locale,
      referenceYear: REFERENCE,
      view: kind === 'month view' ? 'month' : kind === 'year view' ? 'year' : 'date',
      time: kind === 'time alone' ? 'only' : kind === 'date and time',
      base: BASE,
    })
    // The contract is Date or null: undefined is a different answer.
    return date === undefined ? 'undefined' : date ? stamp(date) : null
  }
  observe(
    'read',
    attempt(() => (kind === 'range' ? splitDateRange(plan.text).map(read) : [read(plan.text)])),
  )
}
const seen = (obs: readonly { checkpoint: string; value: unknown }[], at: string) =>
  obs.find((o) => o.checkpoint === at)?.value

// --- Histories. -----------------------------------------------------------------------------------

const arbitrary: fc.Arbitrary<History> = fc.record({
  locale: fc.constantFrom(...LOCALES),
  kind: fc.constantFrom(...KINDS),
  hour12: fc.boolean(),
  year: fc.integer({ min: 1977, max: 2075 }),
  month: fc.integer({ min: 0, max: 11 }),
  day: fc.integer({ min: 1, max: 31 }),
  hour: fc.integer({ min: 0, max: 23 }),
  minute: fc.integer({ min: 0, max: 59 }),
  span: fc.integer({ min: 0, max: 400 }),
})
const at = (
  locale: string,
  kind: Kind,
  year: number,
  month: number,
  day: number,
  hour = 9,
  minute = 30,
  hour12 = false,
): History => ({
  locale,
  kind,
  hour12,
  year,
  month,
  day,
  hour,
  minute,
  span: 10,
})
const constructed = [
  { name: 'sv, a month name', enters: ['month word'], build: () => at('sv', 'medium', 1999, 0, 9) },
  {
    name: 'he, a prefixed month',
    enters: ['month word'],
    build: () => at('he', 'medium', 1999, 0, 9),
  },
  { name: 'ca, "de gen."', enters: ['month word'], build: () => at('ca', 'long', 2024, 0, 9) },
  {
    name: 'ga, a two-word month',
    enters: ['month word'],
    build: () => at('ga', 'long', 1999, 8, 9),
  },
  { name: 'ja, a full date', enters: ['month word'], build: () => at('ja', 'full', 1999, 0, 1) },
  {
    name: 'el, a month and year',
    enters: ['month word'],
    build: () => at('el', 'month view', 2024, 0, 1),
  },
  { name: 'zu, a short date', enters: [], build: () => at('zu', 'short', 2024, 9, 1) },
  {
    name: 'es, a. m.',
    enters: ['day period'],
    build: () => at('es', 'date and time', 2024, 0, 9, 0, 5, true),
  },
  {
    name: 'fr-CA, 12 h 05',
    enters: ['day period'],
    build: () => at('fr-CA', 'time alone', 2024, 0, 9, 12, 5, true),
  },
  {
    name: 'eu, (a) after the day',
    enters: [],
    build: () => at('eu', 'date and time', 2024, 5, 15, 12, 30),
  },
  {
    name: 'sq, p.d. is morning',
    enters: ['day period'],
    build: () => at('sq', 'time alone', 2024, 0, 9, 9, 0, true),
  },
  { name: 'lv, a year', enters: [], build: () => at('lv', 'year view', 2024, 0, 1) },
  { name: 'en-US, a range', enters: [], build: () => at('en-US', 'range', 2024, 0, 9) },
  {
    name: 'fa, a Gregorian date',
    enters: ['month word'],
    build: () => at('fa', 'medium', 1999, 0, 1),
  },
  { name: 'th, a Gregorian short date', enters: [], build: () => at('th', 'short', 2042, 0, 1) },
  {
    name: 'en-US, "Sept"',
    enters: ['shortened'],
    build: () => at('en-US', 'shortened', 2024, 8, 9),
  },
  { name: 'fr, "juil"', enters: ['shortened'], build: () => at('fr', 'shortened', 2024, 6, 9) },
]
const histories = {
  arbitrary,
  states: ['month word', 'day period', 'shortened'],
  runs: 600,
  fixedSeeds: [20261204],
  constructed,
}
const reached = (plan: Plan) => [
  ...(plan.history.kind === 'shortened' && LATIN.has(plan.history.locale) ? ['shortened'] : []),
  ...(/\p{L}/u.test(plan.text.replace(/\d/g, '')) &&
  !['numeric', 'short', 'year view', 'time alone'].includes(plan.history.kind)
    ? ['month word']
    : []),
  ...(plan.history.hour12 &&
  (plan.history.kind === 'date and time' || plan.history.kind === 'time alone')
    ? ['day period']
    : []),
]

// --- The law. -------------------------------------------------------------------------------------

oracleProperty({
  id: 'date-text-reads-what-it-shows',
  law: {
    statement:
      'For every locale, written in the Gregorian calendar the grid shows, every date from 1977 to 2075 and every time, the text DatePicker shows (medium date, month and year, year, date and time in either clock, time alone, range) and the short, long, full and default dates read back as the value shown; a month cut to a start no other month shares reads as that month.',
    authority:
      'dateText.ts, parseDateText: "Reads a typed date in the locale\'s own field order …, with any separators, a month name or a leading four-digit year"; monthOf: "A unique start of a month name: sept, janu"; "`true` reads an optional time after the date; `\'only\'` reads a time alone"; DatePicker shows its value with Intl in `locale` and the Gregorian calendar of its grid, and reads what is typed back through it.',
    limits:
      'Years 1977 to 2075, inside the two-digit window of 2026; months cut short only in Latin-script locales.',
  },
  owns: ['src/composables/dateText.ts#parseDateText', 'src/composables/dateText.ts#splitDateRange'],
  histories,
  resolve,
  model,
  reached,
  driver,
  check: (_plan, obs, expected) =>
    differs('read', 'read back', seen(obs, 'read'), expected.read) ?? pass,
  calibrations: [
    {
      name: 'a month name not read',
      law: 'read back',
      history: { constructed: 'sv, a month name' },
      corrupt: (trace) => trace.map((o) => (o.checkpoint === 'read' ? { ...o, value: [null] } : o)),
    },
  ],
})
