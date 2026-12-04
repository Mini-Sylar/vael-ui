import { normalizeText } from './normalizeText'

type Value = string | number

/** An option as the cascade reads it. */
export interface CascadeNode {
  label: string
  value: Value
  disabled?: boolean
  children?: readonly CascadeNode[]
}

/** A row and where it sits: its root-to-row values and the options above it. */
export interface CascadeRow<N> {
  item: N
  path: Value[]
  ancestors: N[]
}

/** A row in the levels: whether it's on a selected path, and its own level when it has one. */
export interface CascadeEntry<N> extends CascadeRow<N> {
  onPath: boolean
  children?: CascadeEntry<N>[]
}

const hasChildren = (item: CascadeNode) => !!item.children && item.children.length > 0

/** The first leaf for each of `values`, in tree order, with its path; values no leaf has are skipped. */
export function findLeaves<N extends CascadeNode>(
  items: readonly N[],
  values: Iterable<Value>,
): CascadeRow<N>[] {
  const pending = new Set(values)
  const out: CascadeRow<N>[] = []
  const walk = (level: readonly N[], path: Value[], ancestors: N[]) => {
    for (const item of level) {
      if (pending.size === 0) return
      const next = [...path, item.value]
      if (hasChildren(item)) walk(item.children as N[], next, [...ancestors, item])
      else if (pending.has(item.value)) {
        pending.delete(item.value)
        out.push({ item, path: next, ancestors })
      }
    }
  }
  walk(items, [], [])
  return out
}

/** The levels, each row marked when a selected path runs through it. */
export function cascadeLevels<N extends CascadeNode>(
  items: readonly N[],
  paths: readonly Value[][],
  parentPath: Value[] = [],
  ancestors: N[] = [],
): CascadeEntry<N>[] {
  // The rest of each selected path, by the value it takes at this level.
  const restByHead = new Map<Value, Value[][]>()
  for (const path of paths) {
    if (path.length === 0) continue
    const rest = restByHead.get(path[0]!)
    if (rest) rest.push(path.slice(1))
    else restByHead.set(path[0]!, [path.slice(1)])
  }
  return items.map((item) => {
    const path = [...parentPath, item.value]
    const rest = restByHead.get(item.value)
    return {
      item,
      path,
      ancestors,
      onPath: !!rest,
      children: hasChildren(item)
        ? cascadeLevels(item.children as N[], rest ?? [], path, [...ancestors, item])
        : undefined,
    }
  })
}

/** The default search: every word of `query` is in the labels along the row's path, case and
 * accents aside. */
export function textMatcher(
  query: string,
): (item: CascadeNode, ancestors: CascadeNode[]) => boolean {
  const words = normalizeText(query).split(/\s+/).filter(Boolean)
  return (item, ancestors) => {
    const text = normalizeText([...ancestors, item].map((node) => node.label).join(' '))
    return words.every((word) => text.includes(word))
  }
}

/** Every leaf that `matches`, in tree order. A disabled branch hides its leaves, since they can't
 * be reached in the levels either. */
export function searchLeaves<N extends CascadeNode>(
  items: readonly N[],
  matches: (item: N, ancestors: N[]) => boolean,
): CascadeRow<N>[] {
  const out: CascadeRow<N>[] = []
  const walk = (level: readonly N[], path: Value[], ancestors: N[]) => {
    for (const item of level) {
      const next = [...path, item.value]
      if (hasChildren(item)) {
        if (!item.disabled) walk(item.children as N[], next, [...ancestors, item])
      } else if (matches(item, ancestors)) out.push({ item, path: next, ancestors })
    }
  }
  walk(items, [], [])
  return out
}

/** The value after picking a leaf: the leaf alone, or with `multiple` the list with it toggled. */
export function pickValue(
  selected: readonly Value[],
  value: Value,
  multiple: boolean,
): Value | Value[] {
  if (!multiple) return value
  const next = [...selected]
  const at = next.indexOf(value)
  if (at === -1) next.push(value)
  else next.splice(at, 1)
  return next
}
