/**
 * This oracle owns what DatePicker makes of numbers a person types: a date in the locale's own field
 * order or as yyyy-mm-dd, with an optional h:mm (and seconds and a day period), reads as that date
 * when every part is in range and as nothing otherwise. It is checked on what `parseDateText`
 * returns, and owns it in `src/composables/dateText.ts`.
 *
 * ```ts
 * parseDateText('31/4/2024', { locale: 'en-GB' }) // → null: April has 30 days
 * parseDateText('2024-06-15', { locale: 'en-US' }) // → 2024-06-15: a leading four-digit year reads first
 * parseDateText('6/15/24 13:05 PM', { locale: 'en-US', time: true }) // → null: a 12-hour clock stops at 12
 * parseDateText('6/15/24', { locale: 'en-US', time: true, base }) // → 2024-06-15 at base's time
 * ```
 *
 * For a locale whose numeric and short dates share a field order, any day, month and year (one, two,
 * three or four digits each, in or out of range), any separator, and any time with or without
 * seconds and a day period: the text reads as the date and time it names when days and months take
 * one or two digits, years two or four, the day exists in that month, the hour fits its clock and
 * minutes and seconds are two digits under 60; otherwise it reads as nothing. A date typed without a
 * time takes the base's time; a two-digit year lands within 50 years of the reference.
 *
 * The model builds the answer from the drawn numbers alone; Intl gives only the locale's field order
 * and its day-period words, which are the law's own terms.
 *
 * Limits: numeric text only (month names are the other oracle's); locales whose short and default
 * orders agree.
 */
import fc from 'fast-check'
import { differs, oracleProperty, pass } from '@tanstack/oracles'
import { parseDateText } from '../../src/composables/dateText'

const LOCALES = ['en-US', 'en-GB', 'de', 'fr', 'nl', 'ja', 'zh-CN', 'ko', 'sv', 'pl', 'hu'].filter(
  (l) => order(l, {}).join() === order(l, { dateStyle: 'short' }).join(),
)
function order(locale: string, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat(locale, options)
    .formatToParts(new Date(2000, 10, 22))
    .map((p) => p.type)
    .filter((t) => t === 'day' || t === 'month' || t === 'year')
}

type View = 'date' | 'month' | 'year'
interface History {
  locale: string
  view: View
  /** `'only'` types a time alone; `true` lets a time follow the date. */
  time: false | true | 'only'
  iso: boolean
  sep: string
  day: number
  dayPad: number
  month: number
  monthPad: number
  year: number
  yearPad: number
  clock: null | {
    hour: number
    hourPad: number
    minute: number
    minutePad: number
    seconds: number | null
    period: null | 'am' | 'pm'
  }
  junk: boolean
  /** The year two-digit years land within 50 years of. */
  reference: number
}
interface Plan {
  history: History
  text: string
}

const BASE = new Date(2020, 0, 1, 8, 15)
const pad = (n: number, w: number) => String(n).padStart(w, '0')
// A field's typed width: its digits plus the extra leading zeros drawn.
const w = (n: number, extra: number) => String(n).length + extra

function periodWord(locale: string, p: 'am' | 'pm') {
  return new Intl.DateTimeFormat(locale, { hour: 'numeric', hour12: true })
    .formatToParts(new Date(2000, 0, 1, p === 'am' ? 9 : 21))
    .find((x) => x.type === 'dayPeriod')!.value
}
type Field = 'day' | 'month' | 'year'
// The date's numbers as typed, in the order typed.
function typedFields(h: History): [Field, string][] {
  const parts = {
    day: pad(h.day, w(h.day, h.dayPad)),
    month: pad(h.month, w(h.month, h.monthPad)),
    // An ISO year is four digits.
    year: pad(h.year, h.iso ? 4 : w(h.year, h.yearPad)),
  }
  return ((h.iso ? ['year', 'month', 'day'] : order(h.locale, {})) as Field[])
    .filter((f) => (h.view === 'date' || f !== 'day') && (h.view !== 'year' || f === 'year'))
    .map((f) => [f, parts[f]])
}
function resolve(h: History): Plan {
  let text =
    h.time === 'only'
      ? ''
      : typedFields(h)
          .map(([, t]) => t)
          .join(h.iso ? '-' : h.sep)
  if (h.clock && h.time) {
    const c = h.clock
    const t = `${pad(c.hour, w(c.hour, c.hourPad))}:${pad(c.minute, w(c.minute, c.minutePad))}${c.seconds === null ? '' : `:${pad(c.seconds, 2)}`}`
    text = `${text} ${c.period ? `${t} ${periodWord(h.locale, c.period)}` : t}`.trim()
  }
  return { history: h, text: h.junk ? `${text} zzq` : text }
}

// --- The model: the law, computed from the drawn numbers. -----------------------------------------

const stamp = (d: Date) =>
  `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()} ${d.getHours()}:${pad(d.getMinutes(), 2)}`
function model({ history: h }: Plan): { read: string | null } {
  if (h.junk) return { read: null }
  let hm: [number, number] = [BASE.getHours(), BASE.getMinutes()]
  if (h.clock && h.time) {
    const c = h.clock
    const okClock = c.period ? c.hour >= 1 && c.hour <= 12 : c.hour <= 23
    if (
      w(c.hour, c.hourPad) > 2 ||
      w(c.minute, c.minutePad) !== 2 ||
      c.minute > 59 ||
      (c.seconds ?? 0) > 59 ||
      !okClock
    )
      return { read: null }
    hm = [c.period ? (c.hour % 12) + (c.period === 'pm' ? 12 : 0) : c.hour, c.minute]
  } else if (h.time === 'only') return { read: null }
  if (h.time === 'only') return { read: stamp(new Date(2020, 0, 1, ...hm)) }
  const typed = typedFields(h)
  // The documented rule: a leading four-digit number is the year, then month and day.
  if (typed[0]![1].length === 4 && typed[0]![0] !== 'year' && typed.some(([f]) => f === 'year')) {
    const ymd = (['year', 'month', 'day'] as Field[]).filter((f) => typed.some(([g]) => g === f))
    typed.forEach((t, i) => (t[0] = ymd[i]!))
  }
  const text = (f: Field) => typed.find(([g]) => g === f)?.[1]
  const yearText = text('year')!
  const two = (t: string) => t.length === 1 || t.length === 2
  if (yearText.length !== 2 && yearText.length !== 4) return { read: null }
  let year = Number(yearText)
  if (yearText.length === 2) {
    // The one year ending in these digits in the window (reference − 50, reference + 50].
    year = h.reference - 49
    while (year % 100 !== Number(yearText)) year++
  }
  if (year < 1) return { read: null }
  const monthText = text('month') ?? '1'
  const dayText = text('day') ?? '1'
  const month = Number(monthText)
  const day = Number(dayText)
  if (!two(monthText) || month < 1 || month > 12) return { read: null }
  if (!two(dayText) || day < 1) return { read: null }
  const last =
    new Date(2001, month, 0).getDate() +
    (month === 2 && year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 1 : 0)
  if (day > last) return { read: null }
  const d = new Date(2000, 0, 1, ...(h.time ? hm : [0, 0]))
  d.setFullYear(year, month - 1, day)
  return { read: stamp(d) }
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
  const h = plan.history
  observe(
    'read',
    attempt(() => {
      const d = parseDateText(plan.text, {
        locale: h.locale,
        view: h.view,
        time: h.time,
        base: BASE,
        referenceYear: h.reference,
      })
      // The contract is Date or null: undefined is a different answer.
      return d === undefined ? 'undefined' : d ? stamp(d) : null
    }),
  )
}
const seen = (obs: readonly { checkpoint: string; value: unknown }[], at: string) =>
  obs.find((o) => o.checkpoint === at)?.value

// --- Histories. -----------------------------------------------------------------------------------

const width = fc.integer({ min: 0, max: 3 })
const arbitrary: fc.Arbitrary<History> = fc.record({
  locale: fc.constantFrom(...LOCALES),
  view: fc.constantFrom<View>('date', 'date', 'month', 'year'),
  time: fc.constantFrom<History['time']>(false, true, true, 'only'),
  iso: fc.boolean(),
  sep: fc.constantFrom('/', '-', '.', ' ', '. '),
  day: fc.integer({ min: 0, max: 32 }),
  dayPad: width,
  month: fc.integer({ min: 0, max: 13 }),
  monthPad: width,
  year: fc.oneof(
    fc.integer({ min: 0, max: 99 }),
    fc.integer({ min: 100, max: 999 }),
    fc.integer({ min: 1900, max: 2100 }),
  ),
  yearPad: width,
  clock: fc.option(
    fc.record({
      hour: fc.integer({ min: 0, max: 25 }),
      hourPad: width,
      minute: fc.integer({ min: 0, max: 61 }),
      minutePad: width,
      seconds: fc.option(fc.integer({ min: 0, max: 61 })),
      period: fc.constantFrom(null, 'am' as const, 'pm' as const),
    }),
  ),
  junk: fc.constantFrom(false, false, false, false, true),
  reference: fc.constantFrom(2026, 2026, 1960, 2049, 2080, 2150),
})
const typed = (over: Partial<History>): History => ({
  locale: 'en-US',
  view: 'date',
  time: false,
  iso: false,
  sep: '/',
  day: 15,
  dayPad: 0,
  month: 6,
  monthPad: 0,
  year: 2024,
  yearPad: 0,
  clock: null,
  junk: false,
  reference: 2026,
  ...over,
})
const clock = (
  hour: number,
  minute: number,
  more: Partial<NonNullable<History['clock']>> = {},
) => ({
  hour,
  hourPad: 2 - String(hour).length,
  minute,
  minutePad: 2 - String(minute).length,
  seconds: null,
  period: null,
  ...more,
})
const constructed = [
  {
    name: 'en-GB, 31 April',
    enters: ['refused'],
    build: () => typed({ locale: 'en-GB', day: 31, month: 4 }),
  },
  {
    name: 'en-US, 29 Feb 2023',
    enters: ['refused'],
    build: () => typed({ day: 29, month: 2, year: 2023 }),
  },
  { name: 'en-US, 29 Feb 2000', enters: [], build: () => typed({ day: 29, month: 2, year: 2000 }) },
  {
    name: 'en-US, month 13',
    enters: ['refused'],
    build: () => typed({ month: 13 }),
  },
  {
    name: 'de, a three-digit day',
    enters: ['refused'],
    build: () => typed({ locale: 'de', sep: '.', dayPad: 1 }),
  },
  {
    name: 'en-US, a three-digit year',
    enters: ['refused'],
    build: () => typed({ year: 202 }),
  },
  { name: 'en-US, year 0000', enters: ['refused'], build: () => typed({ year: 0, yearPad: 3 }) },
  { name: 'en-GB, iso', enters: [], build: () => typed({ locale: 'en-GB', iso: true }) },
  { name: 'en-US, two-digit year 76', enters: [], build: () => typed({ year: 76 }) },
  { name: 'en-US, two-digit year 77', enters: [], build: () => typed({ year: 77 }) },
  {
    name: 'en-US, 13:05 PM',
    enters: ['refused', 'clock'],
    build: () => typed({ time: true, clock: clock(13, 5, { period: 'pm' }) }),
  },
  {
    name: 'en-US, 12:05 AM',
    enters: ['clock'],
    build: () => typed({ time: true, clock: clock(12, 5, { period: 'am' }) }),
  },
  {
    name: 'en-US, 0:05 AM',
    enters: ['refused', 'clock'],
    build: () => typed({ time: true, clock: clock(0, 5, { period: 'am', hourPad: 0 }) }),
  },
  {
    name: 'de, 24:00',
    enters: ['refused', 'clock'],
    build: () => typed({ locale: 'de', sep: '.', time: true, clock: clock(24, 0) }),
  },
  {
    name: 'de, 23:60',
    enters: ['refused', 'clock'],
    build: () => typed({ locale: 'de', sep: '.', time: true, clock: clock(23, 60) }),
  },
  {
    name: 'de, seconds 60',
    enters: ['refused', 'clock'],
    build: () =>
      typed({ locale: 'de', sep: '.', time: true, clock: clock(10, 30, { seconds: 60 }) }),
  },
  {
    name: 'de, seconds 59',
    enters: ['clock'],
    build: () =>
      typed({ locale: 'de', sep: '.', time: true, clock: clock(10, 30, { seconds: 59 }) }),
  },
  {
    name: 'en-US, a three-digit hour',
    enters: ['refused', 'clock'],
    build: () => typed({ time: true, clock: clock(9, 30, { hourPad: 2 }) }),
  },
  {
    name: 'en-US, a one-digit minute',
    enters: ['refused', 'clock'],
    build: () => typed({ time: true, clock: clock(9, 5, { minutePad: 0 }) }),
  },
  { name: 'en-US, no time takes the base', enters: [], build: () => typed({ time: true }) },
  {
    name: 'ja, time alone, 午後',
    enters: ['clock'],
    build: () => typed({ locale: 'ja', time: 'only', clock: clock(9, 30, { period: 'pm' }) }),
  },
  {
    name: 'en-US, time alone, none typed',
    enters: ['refused'],
    build: () => typed({ time: 'only' }),
  },
  {
    name: 'en-US, time alone, 25:00',
    enters: ['refused', 'clock'],
    build: () => typed({ time: 'only', clock: clock(25, 0) }),
  },
  { name: 'en-US, a stray word', enters: ['refused'], build: () => typed({ junk: true }) },
  {
    name: 'en-US, month view',
    enters: [],
    build: () => typed({ view: 'month', month: 12 }),
  },
  { name: 'en-US, year view', enters: [], build: () => typed({ view: 'year' }) },
]
const reached = (plan: Plan) => {
  const m = model(plan)
  return [
    ...(m.read === null ? ['refused'] : []),
    ...(plan.history.clock && plan.history.time ? ['clock'] : []),
  ]
}

oracleProperty({
  id: 'date-text-typed-numbers',
  law: {
    statement:
      'Numbers typed in the locale order or as yyyy-mm-dd, with an optional h:mm[:ss] and day period, read as the date and time they name when every part is in range and has the allowed width, and as nothing otherwise; a date without a time takes the base time.',
    authority:
      'dateText.ts, parseDateText: "Days and months take one or two digits; years two or four. Returns `null` when the text isn\'t one valid date"; DateTextOptions.base: "the time when a date is typed without one"; referenceYear: "Two-digit years land within 50 years of this one"; Intl dayPeriod words for the 12-hour clock.',
    limits: 'Numeric text only; locales whose short and default field orders agree.',
  },
  owns: ['src/composables/dateText.ts#parseDateText'],
  histories: {
    arbitrary,
    states: ['refused', 'clock'],
    runs: 800,
    fixedSeeds: [20261204],
    constructed,
  },
  resolve,
  model,
  reached,
  driver,
  check: (_plan, obs, expected) =>
    differs('read', 'reads what it names', seen(obs, 'read'), expected.read) ?? pass,
  calibrations: [
    {
      name: 'April 31 accepted',
      law: 'reads what it names',
      history: { constructed: 'en-GB, 31 April' },
      corrupt: (trace) =>
        trace.map((o) => (o.checkpoint === 'read' ? { ...o, value: '2024-5-1 0:00' } : o)),
    },
  ],
})
