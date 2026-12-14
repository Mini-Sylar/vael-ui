type Key = string | number

/** How many pages `total` rows fill at `rows` a page; no paging (`rows` 0) is one page. */
export function pageCount(total: number, rows: number): number {
  return rows ? Math.max(1, Math.ceil(total / rows)) : 1
}

/** The page shown: `page` kept within 1 and `count`. */
export function clampPage(page: number, count: number): number {
  return Math.min(Math.max(page, 1), count)
}

/** The rows on page `page` (1-based, already clamped) at `perPage` a page; all of them with no paging. */
export function pageRows<T>(rows: readonly T[], perPage: number, page: number): T[] {
  if (!perPage) return rows as T[]
  const start = (page - 1) * perPage
  return rows.slice(start, start + perPage)
}

/** Whether every key and whether any key is in `chosen`. */
export function selectAllState(
  keys: ReadonlySet<Key>,
  chosen: ReadonlySet<Key>,
): { all: boolean; some: boolean } {
  let count = 0
  if (chosen.size <= keys.size) {
    for (const key of chosen) if (keys.has(key)) count++
  } else {
    for (const key of keys) if (chosen.has(key)) count++
  }
  return { all: keys.size > 0 && count === keys.size, some: count > 0 }
}

/** `chosen` after the select-all box: every key added, or every key removed when all are in. */
export function toggleAll(keys: ReadonlySet<Key>, chosen: ReadonlySet<Key>): Set<Key> {
  const on = !selectAllState(keys, chosen).all
  const next = new Set(chosen)
  for (const key of keys) {
    if (on) next.add(key)
    else next.delete(key)
  }
  return next
}

/** Columns in `order`, then any not in it in their own order; fields `order` doesn't know are skipped. */
export function orderColumns<C extends { field: F }, F>(
  columns: readonly C[],
  order: readonly F[],
): C[] {
  if (order.length === 0) return columns as C[]
  const byField = new Map(columns.map((column) => [column.field, column]))
  // A field named twice is drawn at its first mention only.
  const ordered = [...new Set(order)].map((field) => byField.get(field)).filter(Boolean) as C[]
  for (const column of columns) if (!order.includes(column.field)) ordered.push(column)
  return ordered
}

/** `fields` with `field` moved to `toIndex` (clamped), or null when it isn't there. */
export function moveField<F>(fields: readonly F[], field: F, toIndex: number): F[] | null {
  const from = fields.indexOf(field)
  if (from === -1) return null
  const next = [...fields]
  const [moved] = next.splice(from, 1)
  next.splice(Math.min(Math.max(toIndex, 0), next.length), 0, moved!)
  return next
}
