const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

// NaN and an invalid date have no order: like null, they're empty cells.
const isEmpty = (v: unknown) =>
  v == null ||
  (typeof v === 'number' && Number.isNaN(v)) ||
  (v instanceof Date && Number.isNaN(v.getTime()))

/** Orders two cell values: numbers and dates by value, the rest as text (false before true); empty last. */
export function compareCells(a: unknown, b: unknown): number {
  const emptyA = isEmpty(a)
  if (emptyA || isEmpty(b)) return emptyA === isEmpty(b) ? 0 : emptyA ? 1 : -1
  if (typeof a === 'number' && typeof b === 'number') return a - b
  if (a instanceof Date && b instanceof Date) return a.getTime() - b.getTime()
  return collator.compare(String(a), String(b))
}

/** A copy of `rows` sorted by `field`, empty cells last either way; equal values keep their order. */
export function sortRows<T>(rows: readonly T[], field: keyof T, dir: 'asc' | 'desc'): T[] {
  const direction = dir === 'asc' ? 1 : -1
  return [...rows].sort((a, b) => {
    const order = compareCells(a[field], b[field])
    // The direction flips values, never where the empty cells go.
    return isEmpty(a[field]) || isEmpty(b[field]) ? order : order * direction
  })
}
