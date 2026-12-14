// Reads a date typed in the active locale, for DatePicker's input. No date library: Intl supplies
// the field order, month names and the literal words a formatted date may hold.

/** @internal What a typed date names: a day, a month (its 1st) or a year (January 1st). */
export type DateTextView = 'date' | 'month' | 'year'

/** @internal */
export interface DateTextOptions {
  /** BCP-47 locale; unset, the runtime default. */
  locale?: string
  /** @default 'date' */
  view?: DateTextView
  /** `true` reads an optional time after the date; `'only'` reads a time alone. */
  time?: boolean | 'only'
  /** Gives the day for `time: 'only'`, and the time when a date is typed without one. */
  base?: Date | null
  /** Two-digit years land within 50 years of this one. Unset, the current year. */
  referenceYear?: number
}

type Field = 'day' | 'month' | 'year'

interface LocaleData {
  /** Numeric orders with their year's width: the default, and the short style's when it differs (zu: 2000-11-22, 11/22/00). */
  orders: { fields: Field[]; yearDigits: number }[]
  /** The order beside a month name, which can differ from the numeric one (sv: 2000-11-22, 22 nov. 2000). */
  wordOrder: Field[]
  months: string[][]
  words: Set<string>
  am: Set<string>
  pm: Set<string>
  timeSeps: Set<string>
}

const SAMPLE = new Date(2000, 10, 22, 21, 30)
const WORD = /[\p{L}\p{M}]+/gu
const cache = new Map<string, LocaleData>()

function fold(text: string, locale: string | undefined): string {
  return text.toLocaleLowerCase(locale).replace(/\./g, ' ')
}

function localeData(locale: string | undefined): LocaleData {
  const cached = cache.get(locale ?? '')
  if (cached) return cached
  // The Gregorian calendar of Calendar's grid, in the locale's own digits and month names.
  const format = (options?: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { calendar: 'gregory', ...options })
  const words = new Set<string>()
  const addWords = (text: string) => {
    for (const word of text.match(WORD) ?? []) words.add(fold(word, locale))
  }

  const orderOf = (options?: Intl.DateTimeFormatOptions) => {
    const parts = format(options).formatToParts(SAMPLE)
    const fields = parts
      .map((part) => part.type)
      .filter((type): type is Field => type === 'day' || type === 'month' || type === 'year')
    return { fields, yearDigits: parts.find((p) => p.type === 'year')?.value.length ?? 4 }
  }
  const orders = [orderOf(), orderOf({ dateStyle: 'short' })].filter(
    (o, i, all) => i === 0 || o.fields.join() !== all[0]!.fields.join(),
  )
  const wordOrder = orderOf({ dateStyle: 'long' }).fields

  // Month names as they stand alone and beside a day (some languages inflect them).
  const months: string[][] = Array.from({ length: 12 }, () => [])
  for (const month of ['long', 'short'] as const) {
    // Greek names a month differently beside a year (Ιανουάριος 2024) than beside a day.
    for (const options of [
      { month },
      { day: 'numeric', month },
      { month, year: 'numeric' },
    ] as const) {
      const formatter = format(options)
      for (let i = 0; i < 12; i++) {
        const value =
          formatter.formatToParts(new Date(2000, i, 1)).find((p) => p.type === 'month')?.value ?? ''
        // "6月" is a number and a literal word, read like a numeric month.
        if (/\d/.test(value)) addWords(value)
        else if (value && !months[i]!.includes(fold(value, locale).trim())) {
          months[i]!.push(fold(value, locale).trim())
        }
      }
    }
  }
  for (const dateStyle of ['full', 'long', 'medium', 'short'] as const) {
    for (const part of format({ dateStyle }).formatToParts(SAMPLE)) {
      if (part.type !== 'month') addWords(part.value)
    }
  }
  for (const weekday of ['long', 'short'] as const) {
    const formatter = format({ weekday })
    for (let i = 0; i < 7; i++) addWords(formatter.format(new Date(2000, 0, 2 + i)))
  }
  // A full date's weekday can be spelled or joined differently (km, "日金曜日" in ja).
  for (let i = 0; i < 7; i++) {
    for (const part of format({ dateStyle: 'full' }).formatToParts(new Date(2000, 0, 2 + i))) {
      if (part.type !== 'month') addWords(part.value)
    }
  }

  const period = (hour: number) =>
    format({ hour: 'numeric', hour12: true })
      .formatToParts(new Date(2000, 0, 1, hour))
      .find((p) => p.type === 'dayPeriod')?.value
  const am = new Set(['am', 'a'])
  const pm = new Set(['pm', 'p'])
  const amText = period(9)
  const pmText = period(21)
  // Kept with their letters joined, as readTime reads them: "a. m." is "am".
  const joined = (text: string) => (fold(text, locale).match(WORD) ?? []).join('')
  if (amText) am.add(joined(amText))
  if (pmText) pm.add(joined(pmText))

  // The separator after the hour, in both clocks (as: 21:30, 9.30 PM).
  const timeSeps = new Set([':'])
  for (const hour12 of [false, true]) {
    const parts = format({ hour: 'numeric', minute: '2-digit', hour12 }).formatToParts(SAMPLE)
    const sep = parts[parts.findIndex((p) => p.type === 'hour') + 1]?.value.trim()
    if (sep) timeSeps.add(sep)
  }

  // The literal words of DatePicker's own month, year and time texts ("2024. g.", "ཆུ་ཚོད་").
  for (const options of [
    { year: 'numeric' },
    { month: 'long', year: 'numeric' },
    { hour: 'numeric', minute: '2-digit', hour12: true },
    { hour: 'numeric', minute: '2-digit', hour12: false },
  ] as const) {
    for (const part of format(options).formatToParts(SAMPLE)) {
      if (part.type === 'literal') addWords(part.value)
    }
  }

  const data = { orders, wordOrder, months, words, am, pm, timeSeps }
  cache.set(locale ?? '', data)
  return data
}

let digitMap: Map<string, string> | undefined
// A digit of any numbering system Intl knows, as 0–9.
function digitOf(ch: string): string {
  if (!digitMap) {
    digitMap = new Map()
    const systems = Intl.supportedValuesOf?.('numberingSystem') ?? []
    for (const numberingSystem of systems) {
      try {
        const format = new Intl.NumberFormat('en', { numberingSystem, useGrouping: false })
        for (let d = 0; d < 10; d++) {
          const shown = format.format(d)
          if ([...shown].length === 1) digitMap.set(shown, String(d))
        }
      } catch {}
    }
  }
  return digitMap.get(ch) ?? ch
}

function monthOf(word: string, data: LocaleData): number | undefined {
  const exact = data.months.findIndex((names) => names.includes(word))
  if (exact >= 0) return exact
  if (data.words.has(word) || word.length < 3) return undefined
  // A unique start of a month name: "sept", "janu".
  const matches = data.months.flatMap((names, i) =>
    names.some((name) => name.startsWith(word)) ? [i] : [],
  )
  return matches.length === 1 ? matches[0] : undefined
}

function expandYear(short: number, reference: number): number {
  let year = reference - (reference % 100) + short
  if (year > reference + 50) year -= 100
  else if (year <= reference - 50) year += 100
  return year
}

// Whether every run of letters splits into the locale's literal words ("сарын" is "сар" + "ын").
function lettersKnown(text: string, words: Set<string>): boolean {
  return (text.match(WORD) ?? []).every((run) => {
    const ends = [true, ...Array<boolean>(run.length).fill(false)]
    for (let end = 1; end <= run.length; end++) {
      for (let start = 0; start < end && !ends[end]; start++) {
        ends[end] = ends[start]! && words.has(run.slice(start, end))
      }
    }
    return ends[run.length]
  })
}

// The month a text names, found whole wherever it sits ("בינו׳", "de gen", "meán fómhair"), or as a
// unique start of one ("sept"); the text is returned without it.
function findMonth(text: string, data: LocaleData): { month?: number; rest: string } | null {
  const names = data.months
    .flatMap((list, month) => list.map((name) => ({ name, month })))
    .sort((a, b) => b.name.length - a.name.length)
  for (const { name, month } of names) {
    for (let at = text.indexOf(name); at >= 0; at = text.indexOf(name, at + 1)) {
      const rest = `${text.slice(0, at)} ${text.slice(at + name.length)}`
      if (lettersKnown(rest, data.words)) return { month, rest }
    }
  }
  if (lettersKnown(text, data.words)) return { rest: text }
  const unknown = (text.match(WORD) ?? []).filter((run) => !lettersKnown(run, data.words))
  const month = unknown.length === 1 ? monthOf(unknown[0]!, data) : undefined
  return month === undefined ? null : { month, rest: text }
}

function readDate(
  input: string,
  data: LocaleData,
  locale: string | undefined,
  view: DateTextView,
  reference: number,
): Date | null {
  const text = fold(input, locale)
  const found =
    view !== 'year' ? findMonth(text, data) : lettersKnown(text, data.words) ? { rest: text } : null
  if (!found) return null
  const nums = found.rest.match(/\d+/g) ?? []
  const keep = (f: Field) =>
    (view === 'date' || f !== 'day') && (found.month === undefined || f !== 'month')
  // The order whose year is as wide as the one typed goes first: zu reads 10/1/24 as Oct 1, 2024.
  const fits = (o: { fields: Field[]; yearDigits: number }) =>
    nums[o.fields.filter(keep).indexOf('year')]?.length === o.yearDigits
  const orders =
    view === 'year'
      ? [['year'] as Field[]]
      : found.month === undefined
        ? [...data.orders].sort((a, b) => Number(fits(b)) - Number(fits(a))).map((o) => o.fields)
        : [data.wordOrder]
  for (const order of orders) {
    const date = dateOf(nums, order.filter(keep), found.month, reference)
    if (date) return date
  }
  return null
}

function dateOf(
  nums: string[],
  order: Field[],
  monthWord: number | undefined,
  reference: number,
): Date | null {
  let fields = order
  // A leading four-digit year reads year first, as in ISO yyyy-mm-dd.
  if (nums[0]?.length === 4 && fields[0] !== 'year' && fields.includes('year')) {
    fields = (['year', 'month', 'day'] as const).filter((f) => fields.includes(f))
  }
  if (nums.length !== fields.length) return null

  let year = NaN
  let month = monthWord ?? 0
  let day = 1
  for (let i = 0; i < fields.length; i++) {
    const text = nums[i]!
    const value = Number(text)
    if (fields[i] === 'year') {
      if (text.length !== 2 && text.length !== 4) return null
      year = text.length === 2 ? expandYear(value, reference) : value
    } else if (text.length > 2) return null
    else if (fields[i] === 'month') month = value - 1
    else day = value
  }
  if (!(year >= 1) || month < 0 || month > 11) return null
  const date = new Date(2000, 0, 1)
  date.setFullYear(year, month, day)
  // A day the month lacks (0, Apr 31, Feb 29 off a leap year) rolls into another month.
  return date.getMonth() === month ? date : null
}

interface TimeRead {
  hour: number
  minute: number
  /** The text without the time and its day period. */
  rest: string
}

// Only spaces, dots, apostrophes or a Tibetan tsheg may sit inside or before a day period.
const PERIOD_GAP = /^[\s.'’\u0F0B]*$/

// The last h:mm (or h:mm:ss) in the text, with a day period right before or after it ("12:05 a. m.", "午後9:30").
function readTime(text: string, data: LocaleData, locale?: string): TimeRead | null {
  const nums = [...text.matchAll(/\d+/g)].map((m) => ({
    text: m[0],
    start: m.index,
    end: m.index + m[0].length,
  }))
  const sep = (a: (typeof nums)[number], b: (typeof nums)[number]) =>
    data.timeSeps.has(text.slice(a.end, b.start).trim())
  const [a, b, c] = [nums.at(-3), nums.at(-2), nums.at(-1)]
  if (!b || !c || !sep(b, c) || c.text.length !== 2) return null
  // Seconds are read past, never kept.
  const seconds = !!a && sep(a, b) && b.text.length === 2
  const [hourText, minuteText] = seconds ? [a!.text, b.text] : [b.text, c.text]
  if (hourText.length > 2) return null
  let hour = Number(hourText)
  const minute = Number(minuteText)
  if (minute > 59 || (seconds && Number(c.text) > 59)) return null

  let start = (seconds ? a! : b).start
  let end = c.end
  let period: 'am' | 'pm' | undefined
  const periodOf = (word: string) =>
    data.am.has(word) ? ('am' as const) : data.pm.has(word) ? ('pm' as const) : undefined
  // Words after the time, then before it, joined as they're read ("a. m." is "am"), past literal
  // words between ("12:05 ч. am").
  const scan = (
    runs: RegExpExecArray[],
    gap: (i: number) => string,
    join: (a: string, b: string) => string,
  ) => {
    for (let first = 0; first < runs.length; first++) {
      // The longest match wins: "p. d." is Albanian AM, not the "p" of PM.
      let best: { found: 'am' | 'pm'; last: number } | null = null
      for (let i = first, word = ''; i < runs.length && PERIOD_GAP.test(gap(i)); i++) {
        word = join(word, fold(runs[i]![0], locale))
        const found = periodOf(word)
        if (found) best = { found, last: i }
      }
      if (best) return best
      if (!PERIOD_GAP.test(gap(first))) return null
      if (!data.words.has(fold(runs[first]![0], locale))) return null
    }
    return null
  }
  const after = [...text.slice(c.end).matchAll(WORD)]
  const late = scan(
    after,
    (i) =>
      text.slice(
        c.end + (i ? after[i - 1]!.index + after[i - 1]![0].length : 0),
        c.end + after[i]!.index,
      ),
    (a, b) => a + b,
  )
  if (late)
    [period, end] = [late.found, c.end + after[late.last]!.index + after[late.last]![0].length]
  else {
    const before = [...text.slice(0, start).matchAll(WORD)].reverse()
    const early = scan(
      before,
      (i) => text.slice(before[i]!.index + before[i]![0].length, i ? before[i - 1]!.index : start),
      (a, b) => b + a,
    )
    if (early) [period, start] = [early.found, before[early.last]!.index]
  }
  if (period) {
    if (hour < 1 || hour > 12) return null
    hour = (hour % 12) + (period === 'pm' ? 12 : 0)
  } else if (hour > 23) return null
  return { hour, minute, rest: `${text.slice(0, start)} ${text.slice(end)}` }
}

/**
 * @internal Reads a typed date in the locale's own field order (month/day/year in en-US,
 * day/month/year in en-GB and de, year/month/day in ja), with any separators, a month name or
 * a leading four-digit year (`2024-06-15`). Days and months take one or two digits; years two
 * or four. Returns `null` when the text isn't one valid date.
 */
export function parseDateText(input: string, options: DateTextOptions = {}): Date | null {
  const { locale, view = 'date', time, base } = options
  const data = localeData(locale)
  // Any script's digits read as 0–9 ("۱۴", "༡", "١٢").
  const text = input.trim().replace(/\p{Nd}/gu, digitOf)
  if (!text) return null
  const reference = options.referenceYear ?? new Date().getFullYear()

  if (time) {
    const read = readTime(text, data, locale)
    if (time === 'only') {
      if (!read || /\d/.test(read.rest) || !lettersKnown(fold(read.rest, locale), data.words)) {
        return null
      }
      const out = new Date(base ?? new Date())
      out.setHours(read.hour, read.minute, 0, 0)
      return out
    }
    const day = read && readDate(read.rest, data, locale, view, reference)
    if (day) {
      day.setHours(read.hour, read.minute, 0, 0)
      return day
    }
  }
  const day = readDate(text, data, locale, view, reference)
  if (day && time && base) day.setHours(base.getHours(), base.getMinutes(), 0, 0)
  return day
}

/** @internal Splits "start – end" at its dash (an en or em dash, or a spaced hyphen). */
export function splitDateRange(text: string): string[] {
  return text.split(/\s*[–—]\s*|\s+-\s+/)
}

/** @internal A range value as DatePicker holds it. */
export interface DateTextRange {
  start: Date | null
  end: Date | null
}
type DateValue = Date | DateTextRange | null
const isRange = (value: DateValue): value is DateTextRange =>
  value != null && typeof value === 'object' && 'start' in value

/** @internal What DatePicker reads a typed value with. */
export interface TypedValueOptions {
  locale?: string
  view: DateTextView
  range: boolean
  time: boolean | 'only'
  /** The current value: its time fills a date typed without one. */
  model: DateValue
  minDate?: Date
  maxDate?: Date
  disabledDates?: Date[] | ((date: Date) => boolean)
}

/** @internal The typed value: `null` for empty text, `undefined` when the picker wouldn't accept it. */
export function readTypedValue(
  text: string,
  o: TypedValueOptions,
): Date | DateTextRange | null | undefined {
  const readOne = (part: string) => {
    const date = parseDateText(part, {
      locale: o.locale,
      view: o.view,
      time: o.time,
      base: isRange(o.model) ? null : o.model,
    })
    if (!date || o.time === 'only') return date
    return isDateUnavailable(date, o.view, o.minDate, o.maxDate, o.disabledDates) ? null : date
  }
  if (!text.trim()) return null
  if (!o.range) return readOne(text) ?? undefined
  const [startText = '', endText = '', ...extra] = splitDateRange(text.trim())
  if (extra.length) return undefined
  const start = readOne(startText)
  // A missing end, or the "…" shown while it's unset, leaves the range open.
  const openEnd = /^(…|\.\.\.)?$/.test(endText.trim())
  const end = openEnd ? null : readOne(endText)
  if (!start || (!openEnd && !end)) return undefined
  return end && end < start ? { start: end, end: start } : { start, end }
}

/** @internal Whether two DatePicker values hold the same dates and times. */
export function sameDateValue(a: DateValue, b: DateValue): boolean {
  const time = (d: Date | null | undefined) => d?.getTime() ?? null
  if (isRange(a) || isRange(b)) {
    return (
      isRange(a) && isRange(b) && time(a.start) === time(b.start) && time(a.end) === time(b.end)
    )
  }
  return time(a) === time(b)
}

/**
 * @internal Whether Calendar would refuse `date`: a day outside `minDate`/`maxDate` or in
 * `disabledDates`, or a month or year wholly outside the bounds.
 */
export function isDateUnavailable(
  date: Date,
  view: DateTextView,
  minDate?: Date,
  maxDate?: Date,
  disabledDates?: Date[] | ((date: Date) => boolean),
): boolean {
  const dayOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const start =
    view === 'year'
      ? new Date(date.getFullYear(), 0, 1)
      : view === 'month'
        ? new Date(date.getFullYear(), date.getMonth(), 1)
        : dayOf(date)
  const end =
    view === 'year'
      ? new Date(date.getFullYear(), 11, 31)
      : view === 'month'
        ? new Date(date.getFullYear(), date.getMonth() + 1, 0)
        : start
  if (minDate && end < dayOf(minDate)) return true
  if (maxDate && start > dayOf(maxDate)) return true
  if (view !== 'date' || !disabledDates) return false
  if (typeof disabledDates === 'function') return disabledDates(start)
  return disabledDates.some((d) => dayOf(d).getTime() === start.getTime())
}
