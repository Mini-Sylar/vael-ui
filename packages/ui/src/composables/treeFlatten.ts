type Value = string | number

/** A node as the flat list reads it. */
export interface FlattenNode {
  value: Value
  children?: readonly FlattenNode[]
}

/** A row of the flat list: its node, level and place among its shown siblings. */
export interface FlatTreeRow<N> {
  node: N
  value: Value
  depth: number
  parentValue: Value | null
  hasChildren: boolean
  /** How many siblings show, itself included: `aria-setsize`. */
  setSize: number
  /** Its place among them from 1: `aria-posinset`. */
  posInSet: number
}

/** The tree's rows depth first: only nodes `shown` keeps, and a folder's rows only while `open`. */
export function flattenTree<N extends FlattenNode>(
  nodes: readonly N[],
  shown: (node: N) => boolean,
  open: (node: N) => boolean,
  depth = 0,
  parentValue: Value | null = null,
  out: FlatTreeRow<N>[] = [],
): FlatTreeRow<N>[] {
  const siblings = nodes.filter(shown)
  siblings.forEach((node, index) => {
    const hasChildren = !!node.children && node.children.length > 0
    out.push({
      node,
      value: node.value,
      depth,
      parentValue,
      hasChildren,
      setSize: siblings.length,
      posInSet: index + 1,
    })
    if (hasChildren && open(node))
      flattenTree(node.children as N[], shown, open, depth + 1, node.value, out)
  })
  return out
}
