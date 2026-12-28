const formatters = new Map<string, Intl.NumberFormat>()

/** @internal One formatter per locale and options for the whole page: each is slow to create. */
export function cachedNumberFormat(
  locale: string | undefined,
  options: Intl.NumberFormatOptions = {},
): Intl.NumberFormat {
  const key = `${locale}|${JSON.stringify(options)}`
  let formatter = formatters.get(key)
  if (!formatter) formatters.set(key, (formatter = new Intl.NumberFormat(locale, options)))
  return formatter
}
