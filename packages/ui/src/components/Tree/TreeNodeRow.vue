<template>
  <!-- The depth sits on the branch, so its rows and your guide lines read it there. -->
  <div :class="ctx.branchPart.class" :style="[indentStyle(depth), ctx.branchPart.style]">
    <!-- A pinned copy (a large tree's sticky row) is for the eye only: the real row stays in the
         list, so the copy is hidden from screen readers and can't take focus. -->
    <div
      :role="pinned ? undefined : 'treeitem'"
      :tabindex="pinned ? undefined : -1"
      :data-tree-value="pinned ? undefined : String(node.value)"
      :data-tree-pinned="pinned || undefined"
      :aria-hidden="pinned || undefined"
      :class="[part.class, (isSticky() || pinned) && 'ui-tree-row--sticky']"
      :style="[part.style, isSticky() ? stickyStyle() : undefined]"
      :aria-level="pinned ? undefined : depth + 1"
      :aria-setsize="pinned ? undefined : setSize"
      :aria-posinset="pinned ? undefined : posInSet"
      :aria-expanded="hasChildren() && !pinned ? expanded : undefined"
      :aria-disabled="(!pinned && node.disabled) || undefined"
      :aria-selected="
        !pinned && (ctx.selectionMode === 'single' || ctx.selectionMode === 'multiple')
          ? checked
            ? 'true'
            : 'false'
          : undefined
      "
      :aria-checked="!pinned && ctx.selectionMode === 'checkbox' ? ariaChecked() : undefined"
      :aria-roledescription="ctx.reorderable && !pinned ? ctx.roleDescription : undefined"
      :data-dragging="dragging || undefined"
      :data-drop-into="dropInto || undefined"
      :data-drop-edge="dropEdge"
      @click="ctx.onRowClick(node, $event)"
      @pointerdown="ctx.onRowPointerdown?.(node, $event)"
    >
      <span
        v-if="ctx.selectionMode === 'single' && checked"
        class="ui-tree-row-highlight"
        aria-hidden="true"
      />
      <!-- One on every row, so its stagger index is its row's. -->
      <span
        v-if="ctx.showLines"
        :class="ctx.linePart.class"
        :style="[lineStyle, ctx.linePart.style]"
        :data-elbow="depth ? (lines?.endsWith('0') ? 'last' : 'mid') : undefined"
        :data-leaf="(!hasChildren() && !ctx.ownRows) || undefined"
        :data-first="(flat ? posInSet === 1 : first) || undefined"
        :data-open="opensLines || undefined"
        :data-flat="flat || undefined"
        aria-hidden="true"
      />
      <slot
        name="node"
        :node="node"
        :depth="depth"
        :expanded="expanded"
        :checked="checked"
        :indeterminate="indeterminate"
        :disabled="!!node.disabled"
        :toggle-expand="() => ctx.toggleExpand(node)"
        :toggle-select="() => ctx.activateNode(node)"
        :find-node="ctx.findNode"
        :find-parent="ctx.findParent"
        :remove-node="ctx.removeNode"
      />
    </div>
    <!-- A sibling below: its line runs past this row and its open rows, outside their fold.
         After the row, so it draws in on its row's beat. -->
    <span
      v-if="ctx.showLines && ctx.showLines !== 'elbows' && !flat && lines?.endsWith('1')"
      :class="ctx.runPart.class"
      :style="ctx.runPart.style"
      data-motion-joins=""
      aria-hidden="true"
    />
    <!-- A closing block stays while it folds shut (useFold). With forceMount it's always there and
         `data-state` is yours to animate. -->
    <div
      v-if="!flat && hasChildren() && (ctx.forceMount || expanded || folding)"
      v-show="!ctx.forceMount || expanded"
      ref="rowsEl"
      :class="ctx.groupPart.class"
      :style="ctx.groupPart.style"
      :data-state="expanded ? 'open' : 'closed'"
      :data-folding="folding ? '' : undefined"
    >
      <!-- v-memo, as in Tree.vue: the relayed slot is dynamic. -->
      <TreeNodeRow
        v-for="(child, index) in visibleChildren"
        :key="String(child.value)"
        v-memo="[child, depth, childLines(index), index === 0]"
        :node="child"
        :depth="depth + 1"
        :lines="childLines(index)"
        :first="index === 0"
      >
        <template #node="scope">
          <slot name="node" v-bind="scope" />
        </template>
      </TreeNodeRow>
    </div>
  </div>
</template>

<!-- Recursive per-node renderer, one real DOM level per tree level — what
     lets stickyScroll use native `position: sticky` instead of a JS-measured
     overlay. The #node slot is relayed at every level so Tree.vue's own
     <slot name="node"> stays the one place fallback content is defined. -->
<script setup lang="ts">
import { computed, inject, useTemplateRef } from 'vue'
import { treeRowContextKey } from './treeTypes'
import type { TreeNode } from './Tree.vue'
import TreeNodeRow from './TreeNodeRow.vue'
import { useFold } from '../../composables/useFold'

const props = defineProps<{
  node: TreeNode
  depth: number
  /** Just this row, placed by a large tree's flat list; its children are rows of their own. */
  flat?: boolean
  /** This row among its siblings, for a flat list, where the DOM doesn't say it. */
  setSize?: number
  posInSet?: number
  /** A copy pinned over a large tree's list for sticky scroll. */
  pinned?: boolean
  /** With `showLines`: for each level from 1 to its own, whether the row there has a sibling below. */
  lines?: string
  /** The first of a folder's rows, nested: its parent draws the gap above it. */
  first?: boolean
}>()

defineSlots<{
  node(props: {
    node: TreeNode
    depth: number
    expanded: boolean
    checked: boolean
    indeterminate: boolean
    disabled: boolean
    toggleExpand: () => void
    toggleSelect: () => void
    findNode: (value: string | number) => TreeNode | undefined
    findParent: (value: string | number) => TreeNode | null
    removeNode: (value: string | number) => boolean
  }): unknown
}>()

const ctx = inject(treeRowContextKey)!

const hasChildren = () => !!props.node.children && props.node.children.length > 0
// Tree-wide state is read through per-row computeds, so a change re-renders only the rows it affects.
const expanded = computed(() => hasChildren() && ctx.isExpanded(props.node))
const checked = computed(() => ctx.isCheckedNode(props.node))
const indeterminate = computed(() => ctx.isIndeterminateNode(props.node))
const ariaChecked = () => (indeterminate.value ? 'mixed' : checked.value ? 'true' : 'false')
const part = computed(() =>
  ctx.nodePart(props.node, ctx.selectionMode !== 'checkbox' && checked.value),
)
const dragging = computed(() => ctx.draggedValues.has(props.node.value))
const dropInto = computed(() => ctx.dropIntoValue === props.node.value)
const dropEdge = computed(() =>
  ctx.dropEdge?.value === props.node.value ? ctx.dropEdge.side : undefined,
)
const rowsEl = useTemplateRef<HTMLElement>('rowsEl')
const { folding } = useFold({
  scheduler: ctx.fold,
  el: () => rowsEl.value,
  open: () => expanded.value,
  motion: () => ctx.rowMotion && !ctx.forceMount && !props.flat,
  spring: () => ctx.foldSpring,
})

// Reuses the previous array when unchanged, so a filter keystroke skips untouched folders.
const visibleChildren = computed<readonly TreeNode[]>((previous) => {
  const next = props.node.children?.filter((child) => ctx.isVisible(child)) ?? []
  if (previous?.length === next.length && next.every((child, index) => child === previous[index]))
    return previous
  return next
})
const childLines = (index: number) =>
  ctx.showLines
    ? (props.lines ?? '') + (index < visibleChildren.value.length - 1 ? '1' : '0')
    : undefined
// Where a level's line runs, its middle under the chevron of the row it hangs from.
const LINE_WIDTH = 'var(--ui-tree-line-width, 1px)'
const lineX = (level: number) =>
  `calc(var(--ui-tree-line-start, 0.875rem) + ${level} * var(--ui-tree-indent, 1.25rem))`
const LINE_COLOR = 'var(--ui-tree-line-color, var(--ui-border-strong))'
const PAINT = `linear-gradient(${LINE_COLOR}, ${LINE_COLOR})`
// A flat row with rows of its own under it: its line runs down to them. Nested, the first child
// reaches up instead, so the line folds with it.
const opensLines = computed(
  () => props.flat && expanded.value && props.node.children!.some((child) => ctx.isVisible(child)),
)
// A flat row's lines passing through: an ancestor's down to its next sibling, and its own down to
// its first child. Nested, those are the branches' runs. Its elbow is the span's own CSS.
const lineStyle = computed(() => {
  if (!props.flat || ctx.showLines === 'elbows') return undefined
  const lines = props.lines ?? ''
  const at: string[] = []
  const size: string[] = []
  for (let level = 1; level < lines.length; level++) {
    if (lines[level - 1] !== '1') continue
    at.push(`${lineX(level - 1)} 0`)
    size.push(`${LINE_WIDTH} 100%`)
  }
  if (opensLines.value) {
    // From under its chevron down to its first child's elbow, through the gap below.
    at.push(`${lineX(props.depth)} 100%`)
    size.push(`${LINE_WIDTH} calc(var(--tree-line-mid) + var(--tree-line-below) - 0.625rem)`)
  }
  if (!at.length) return undefined
  return {
    backgroundImage: Array(at.length).fill(PAINT).join(),
    backgroundPosition: at.join(),
    backgroundSize: size.join(),
  }
})
// Native sticky for the nested rows only: a flat list pins copies instead.
const isSticky = () =>
  !props.flat &&
  !props.pinned &&
  ctx.stickyScroll &&
  hasChildren() &&
  props.depth < ctx.maxStickyDepth
const stickyStyle = () => ({
  position: 'sticky' as const,
  top: `calc(var(--ui-tree-row-height) * ${props.depth})`,
})

function indentStyle(depth: number) {
  return depth > 0 ? { '--ui-tree-depth': depth } : undefined
}
</script>
