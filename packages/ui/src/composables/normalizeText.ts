// Letters with no combining form that the root collator reads as their base letters.
const FOLD: Record<string, string> = {
  ł: 'l',
  ø: 'o',
  đ: 'd',
  ð: 'd',
  ħ: 'h',
  ß: 'ss',
  æ: 'ae',
  œ: 'oe',
}

/** @internal Not public API; used by vael-ui's own components and may change.
 * Diacritic- and case-insensitive normalization, for matching typed queries against labels. */
export function normalizeText(value: string): string {
  return (
    value
      .toLowerCase()
      // ŀ decomposes to l plus a middle dot, so it folds before NFKD.
      .replace(/ŀ/g, 'l')
      .normalize('NFKD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/[łøđðħßæœ]/g, (ch) => FOLD[ch]!)
  )
}
