type Value = string | number

/** A node as checkbox selection reads it. */
export interface CheckTreeNode {
  value: Value
  children?: readonly CheckTreeNode[]
  disabled?: boolean
}

export interface NodeCheckState {
  checked: boolean
  indeterminate: boolean
}

/** Leaves under a node: all of them and the enabled ones, each with how many are checked. */
interface LeafCount {
  all: number
  allOn: number
  enabled: number
  enabledOn: number
}

/**
 * Every node's checked and indeterminate state, derived from the checked leaf values. A folder
 * counts its enabled leaves, the ones a click changes, so a click and the state shown agree; one
 * with no enabled leaf counts all of them.
 */
export function treeCheckStates(
  items: readonly CheckTreeNode[],
  checked: ReadonlySet<Value>,
): Map<Value, NodeCheckState> {
  const map = new Map<Value, NodeCheckState>()
  function visit(node: CheckTreeNode): LeafCount {
    if (!node.children || node.children.length === 0) {
      const on = checked.has(node.value)
      map.set(node.value, { checked: on, indeterminate: false })
      const enabled = node.disabled ? 0 : 1
      return { all: 1, allOn: +on, enabled, enabledOn: enabled && +on }
    }
    const count: LeafCount = { all: 0, allOn: 0, enabled: 0, enabledOn: 0 }
    for (const child of node.children) {
      const c = visit(child)
      count.all += c.all
      count.allOn += c.allOn
      count.enabled += c.enabled
      count.enabledOn += c.enabledOn
    }
    const [total, on] = count.enabled ? [count.enabled, count.enabledOn] : [count.all, count.allOn]
    map.set(node.value, { checked: on === total, indeterminate: on > 0 && on < total })
    return count
  }
  for (const node of items) visit(node)
  return map
}

function collectLeaves(node: CheckTreeNode, out: CheckTreeNode[]) {
  if (!node.children || node.children.length === 0) {
    out.push(node)
    return
  }
  for (const child of node.children) collectLeaves(child, out)
}

/** The checked leaf values after `node`'s checkbox is turned on or off: its enabled leaves follow. */
export function toggleTreeCheck(
  node: CheckTreeNode,
  checked: ReadonlySet<Value>,
  on: boolean,
): Set<Value> {
  const leaves: CheckTreeNode[] = []
  collectLeaves(node, leaves)
  const next = new Set(checked)
  for (const leaf of leaves) {
    if (leaf.disabled) continue
    if (on) next.add(leaf.value)
    else next.delete(leaf.value)
  }
  return next
}
