import { computed, toValue } from 'vue'
import type { ComputedRef, MaybeRefOrGetter } from 'vue'

export interface UseNumberFormatOptions {
  locale?: MaybeRefOrGetter<string | undefined>
  mode?: MaybeRefOrGetter<'decimal' | 'currency' | 'percent' | undefined>
  currency?: MaybeRefOrGetter<string | undefined>
  minFractionDigits?: MaybeRefOrGetter<number | undefined>
  maxFractionDigits?: MaybeRefOrGetter<number | undefined>
  useGrouping?: MaybeRefOrGetter<boolean | undefined>
  /** Literal affix rendered outside Intl (e.g. a unit label Intl has no
   * concept of) — stripped on parse, concatenated on format. */
  prefix?: MaybeRefOrGetter<string | undefined>
  suffix?: MaybeRefOrGetter<string | undefined>
}

export interface UseNumberFormatReturn {
  /** The `Intl.NumberFormat` options built from `mode`, `currency`, fraction digits and grouping. */
  formatOptions: ComputedRef<Intl.NumberFormatOptions>
  /** `null`/`NaN` → `''`. Always the full localized+affixed string. */
  format: (value: number | null) => string
  /** `null` for anything that isn't a complete, unambiguous number — including legal in-progress typing states (use `isPartial` to tell those apart from garbage). */
  parse: (text: string) => number | null
  /** True for legal mid-typing states (`''`, `'-'`, `'1.'`, `'.'`, …) that
   * `parse` correctly returns `null` for but must not be rejected. */
  isPartial: (text: string) => boolean
}

// Shared by every field with the same locale and options: a formatter is slow to create.
const formatters = new Map<string, Intl.NumberFormat>()
function cachedFormat(locale: string | undefined, options: Intl.NumberFormatOptions) {
  const key = `${locale}|${JSON.stringify(options)}`
  let formatter = formatters.get(key)
  if (!formatter) formatters.set(key, (formatter = new Intl.NumberFormat(locale, options)))
  return formatter
}

export function useNumberFormat(options: UseNumberFormatOptions = {}): UseNumberFormatReturn {
  const baseOptions = computed<Intl.NumberFormatOptions>(() => {
    const mode = toValue(options.mode) ?? 'decimal'
    const opts: Intl.NumberFormatOptions = {
      style: mode,
      useGrouping: toValue(options.useGrouping) ?? true,
    }
    if (mode === 'currency') opts.currency = toValue(options.currency) ?? 'USD'
    const minFD = toValue(options.minFractionDigits)
    const maxFD = toValue(options.maxFractionDigits)
    if (minFD !== undefined) opts.minimumFractionDigits = minFD
    if (maxFD !== undefined) opts.maximumFractionDigits = maxFD
    return opts
  })

  const locale = computed(() => toValue(options.locale))
  const formatter = computed(() => cachedFormat(locale.value, baseOptions.value))
  const structureFormatter = computed(() =>
    cachedFormat(locale.value, {
      ...baseOptions.value,
      minimumFractionDigits: 1,
      maximumFractionDigits: 6,
    }),
  )

  const structure = computed(() => {
    const nf = structureFormatter.value
    const parts = nf.formatToParts(-1234.56)
    let group = ''
    let decimal = '.'
    let minusSign = '-'
    const literals: string[] = []
    for (const part of parts) {
      if (part.type === 'group') group = part.value
      else if (part.type === 'decimal') decimal = part.value
      else if (part.type === 'minusSign') minusSign = part.value
      else if (
        part.value &&
        (part.type === 'currency' ||
          part.type === 'percentSign' ||
          part.type === 'literal' ||
          part.type === 'unit')
      ) {
        literals.push(part.value)
      }
    }
    // Map locale digit glyphs to ASCII equivalents.
    const digitMap = new Map<string, string>()
    for (let d = 0; d <= 9; d++) {
      digitMap.set(nf.formatToParts(d).find((p) => p.type === 'integer')!.value[0]!, String(d))
    }
    // Longest first, so a space inside "$ US" isn't taken out before the currency is.
    literals.sort((a, b) => b.length - a.length)
    return { group, decimal, minusSign, literals, digitMap }
  })

  function translateDigits(text: string, digitMap: Map<string, string>): string {
    return Array.from(text)
      .map((ch) => digitMap.get(ch) ?? ch)
      .join('')
  }

  // Compared trimmed, as the text is: "Σ " typed alone is the prefix.
  function stripAffixes(text: string): string {
    let s = text.trim()
    const prefix = toValue(options.prefix)?.trim()
    const suffix = toValue(options.suffix)?.trim()
    if (prefix && s.startsWith(prefix)) s = s.slice(prefix.length)
    if (suffix && s.endsWith(suffix)) s = s.slice(0, s.length - suffix.length)
    return s.trim()
  }

  function format(value: number | null): string {
    if (value === null || value === undefined || Number.isNaN(value)) return ''
    const prefix = toValue(options.prefix) ?? ''
    const suffix = toValue(options.suffix) ?? ''
    return `${prefix}${formatter.value.format(value)}${suffix}`
  }

  function parse(text: string): number | null {
    const { group, decimal, minusSign, literals, digitMap } = structure.value
    let s = translateDigits(stripAffixes(text), digitMap)
    for (const literal of literals) s = s.split(literal).join('')

    // Spaces and bidi marks a person or the locale puts in ("1 234", "‏-١٢").
    s = s.replace(/[\s\p{Cf}]/gu, '')
    // One leading minus, the locale's or ASCII: "1-2" and "--5" aren't numbers.
    const minus = [minusSign.replace(/\p{Cf}/gu, ''), '-'].find((m) => m && s.startsWith(m))
    const negative = !!minus
    if (minus) s = s.slice(minus.length)

    if (group === '.' && decimal !== '.') {
      // Locale group char is ASCII decimal point (de-DE, etc.): treat single . as decimal
      const parts = s.split('.')
      if (parts.length === 2 && /^\d{1,2}$/.test(parts[1]!)) s = parts.join('.')
      // Otherwise every dot starts a group of three: "1.000.0" isn't a number.
      else if (parts.slice(1).every((part) => /^\d{3}(?!\d)/.test(part))) s = parts.join('')
      else return null
    } else {
      s = s.split(group).join('')
    }
    s = s.split(decimal).join('.')
    // Anything left but digits and one point isn't a number ("12a", "12e3").
    if (!/^\d*\.?\d*$/.test(s) || !/\d/.test(s)) return null

    // A percent moves the point rather than dividing: 1.1% is 0.011, not 0.011000000000000001.
    const n = Number((toValue(options.mode) ?? 'decimal') === 'percent' ? `${s}e-2` : s)
    return negative ? -n : n
  }

  function isPartial(text: string): boolean {
    const { group, decimal, minusSign, literals, digitMap } = structure.value
    let body = translateDigits(stripAffixes(text), digitMap)
    for (const literal of literals) body = body.split(literal).join('')
    body = body.replace(/[\s\p{Cf}]/gu, '')
    // A literal being typed, before or after the number: "C" and "CH" on the way to "CHF".
    const begun = (end: boolean) =>
      Math.max(
        0,
        ...literals.map((literal) => {
          const word = literal.replace(/[\s\p{Cf}]/gu, '')
          for (let k = word.length; k > 0; k--) {
            const start = word.slice(0, k)
            if (end ? body.endsWith(start) : body.startsWith(start)) return k
          }
          return 0
        }),
      )
    body = body.slice(begun(false))
    body = body.slice(0, body.length - begun(true))

    if (body.startsWith(minusSign)) body = body.slice(minusSign.length)
    else if (body.startsWith('-')) body = body.slice(1)

    body = body.split(group).join('').split(decimal).join('.')
    return /^\d*\.?\d*$/.test(body)
  }

  return { formatOptions: baseOptions, format, parse, isPartial }
}
