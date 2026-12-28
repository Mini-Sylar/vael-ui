import type { InjectionKey } from 'vue'
import type { UiPartStyle } from '../../classes'
import type { FoldScheduler, FoldSpring } from '../../composables/useFold'
import type { TreeNode, TreeSelectionMode } from './Tree.vue'

export interface TreeRowContext {
  selectionMode: TreeSelectionMode
  motion: boolean
  /** motion, but off for the update a search or an arrow key causes, and on very large trees. */
  rowMotion: boolean
  /** Runs every folder's fold in this tree (useFold). */
  fold: FoldScheduler
  /** The spring folders open on: the tree's `motion`, then the app's style. */
  foldSpring: FoldSpring
  stickyScroll: boolean
  maxStickyDepth: number
  isExpanded: (node: TreeNode) => boolean
  isCheckedNode: (node: TreeNode) => boolean
  isIndeterminateNode: (node: TreeNode) => boolean
  toggleExpand: (node: TreeNode) => void
  activateNode: (node: TreeNode) => void
  onRowClick: (node: TreeNode, event: MouseEvent) => void
  isVisible: (node: TreeNode) => boolean
  nodePart: (node: TreeNode, selected: boolean) => { class: string; style: UiPartStyle | undefined }
  branchPart: { class: string; style: UiPartStyle | undefined }
  groupPart: { class: string; style: UiPartStyle | undefined }
  showLines: boolean | 'connectors' | 'guides' | 'elbows'
  ownRows: boolean
  linePart: { class: string; style: UiPartStyle | undefined }
  runPart: { class: string; style: UiPartStyle | undefined }
  findNode: (value: string | number) => TreeNode | undefined
  findParent: (value: string | number) => TreeNode | null
  removeNode: (value: string | number) => boolean
  forceMount: boolean
  reorderable: boolean
  /** Role description of a row you can drag, from the `tree.roleDescription` message. */
  roleDescription: string
  dragValue: string | number | null
  /** Whole dragged block: a folder hides its descendants with it. */
  draggedValues: ReadonlySet<string | number>
  dropIntoValue: string | number | null
  /** Which row the insertion line sits on, and which side of it. */
  dropEdge: { value: string | number | null; side: 'before' | 'after' } | null
  onRowPointerdown?: (node: TreeNode, event: PointerEvent) => void
}
export const treeRowContextKey: InjectionKey<TreeRowContext> = Symbol('treeRowContext')
