import type {
  SelectGroupData,
  SelectGroupSlotData,
  SelectChoice,
  SelectListSection,
} from '../components/internal/SelectListBody.vue'

/** An entry with an `items` array and no `value` is a group; anything else is an option. */
export function isGroup<T extends SelectChoice>(
  entry: T | SelectGroupData<T>,
): entry is SelectGroupData<T> {
  return Array.isArray((entry as SelectGroupData<T>).items) && !('value' in entry)
}

/** Every option, groups flattened, for selection and lookups. */
export function flattenOptions<T extends SelectChoice>(
  entries: ReadonlyArray<T | SelectGroupData<T>>,
): T[] {
  return entries.flatMap((entry) => (isGroup(entry) ? [...entry.items] : [entry]))
}

/** The options that match, in order, plus each group's run of them; a group with no match drops out. */
export function groupSections<T extends SelectChoice>(
  entries: ReadonlyArray<T | SelectGroupData<T>>,
  matches: (item: T) => boolean,
): { items: T[]; sections: SelectListSection<T>[] } {
  const items: T[] = []
  const sections: SelectListSection<T>[] = []
  for (const entry of entries) {
    const start = items.length
    if (isGroup(entry)) {
      items.push(...entry.items.filter(matches))
      if (items.length > start) {
        const group = entry as SelectGroupSlotData<T>
        sections.push({ label: entry.label, group, start, end: items.length })
      }
    } else if (matches(entry)) {
      items.push(entry)
      const last = sections.at(-1)
      if (last && last.label === undefined && last.end === start) last.end = items.length
      else sections.push({ start, end: items.length })
    }
  }
  return { items, sections }
}

/**
 * Before a pick: the picked row and the rows picked now keep the CSS tick (`data-tick`), so it
 * draws in or fades out; the rest of a long list styles none. Rows under the pointer already do.
 */
export function holdTicks(listboxId: string, index: number): void {
  if (typeof document === 'undefined') return
  const row = document.getElementById(`${listboxId}-opt-${index}`)
  const list = row?.parentElement?.closest('[role="listbox"]')
  if (!row || !list) return
  for (const picked of list.querySelectorAll('[role="option"][data-selected]'))
    picked.setAttribute('data-tick', '')
  if (row.hasAttribute('data-tick') || row.matches(':hover')) return
  row.setAttribute('data-tick', '')
  // The tick's resting style lands now, so the pick transitions from it.
  void getComputedStyle(row, '::after').opacity
}
