<template>
  <!-- The root is the box you style and measure, so a parent's class and scoped styles land on
       the same element. The <ul> is display: contents: its rows lay out as the root's own
       children, with the root's gap, and the status nodes stay outside the list. -->
  <div
    ref="root"
    :class="rootPart.class"
    :style="rootPart.style"
    :data-motion="motionOff ? 'off' : undefined"
    :data-axis="axis"
    :data-invalid-drop="isGrabbed && !isValidDrop ? '' : undefined"
    :data-settling="isSettling ? '' : undefined"
    :data-pending="isPending ? '' : undefined"
    :data-drop-target="isForeignDropTarget ? '' : undefined"
    v-bind="attrs"
  >
    <ul class="ui-sortable-list">
      <!-- handle="item": the row itself is the handle. It's focusable for the keyboard, a press
           that moves past the threshold drags it, and a press that doesn't is a click on what's
           inside, as on a card. -->
      <li
        v-for="(item, index) in items"
        :key="keyOf(item)"
        data-sortable-item
        :data-value="keyOf(item)"
        :data-grabbed="isGrabbedItem(item) || undefined"
        :class="itemPart.class"
        :style="[itemPart.style, restingSize(item)]"
        :data-sortable-resting="isResting(item) || undefined"
        :tabindex="itemHandle && !disabled ? 0 : undefined"
        :aria-label="itemHandle ? labelOf(item) : undefined"
        :aria-roledescription="itemHandle ? 'sortable item' : undefined"
        :aria-describedby="itemHandle ? instructionsId : undefined"
        @pointerdown="itemHandle && onItemPointerdown($event, keyOf(item))"
        @keydown="itemHandle && onItemKeydown($event, keyOf(item))"
      >
        <button
          v-if="!itemHandle"
          type="button"
          :class="handlePart.class"
          :style="handlePart.style"
          :aria-label="labelOf(item)"
          aria-roledescription="sortable item"
          :aria-describedby="instructionsId"
          :aria-pressed="isGrabbedItem(item)"
          :disabled="disabled"
          @pointerdown="onHandlePointerdown($event, keyOf(item))"
          @keydown="onHandleKeydown($event, keyOf(item))"
        >
          <!-- A resting row's handle stays a tab stop with its name; its grip draws once it's near. -->
          <slot v-if="!isResting(item)" name="handle" :item="item">
            <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" fill="currentColor">
              <circle cx="6" cy="3" r="1.25" />
              <circle cx="10" cy="3" r="1.25" />
              <circle cx="6" cy="8" r="1.25" />
              <circle cx="10" cy="8" r="1.25" />
              <circle cx="6" cy="13" r="1.25" />
              <circle cx="10" cy="13" r="1.25" />
            </svg>
          </slot>
        </button>
        <div v-if="!isResting(item)" :class="contentPart.class" :style="contentPart.style">
          <slot name="item" :item="item" :index="index" :grabbed="isGrabbedItem(item)">{{
            labelOf(item)
          }}</slot>
        </div>
      </li>
    </ul>

    <!-- Both nodes stay mounted for the life of the list: a live region added
         to the DOM at announcement time is not reliably read out. -->
    <span :id="instructionsId" class="ui-sortable-status">{{
      messages.sortable.instructions
    }}</span>
    <span class="ui-sortable-status" role="status" aria-live="polite" aria-atomic="true">{{
      announcement
    }}</span>
  </div>
</template>

<!-- Flat drag-to-reorder list over useSortable. The handle is a real button and a real
     tab stop, not a decorative grip: pointer and keyboard drive the SAME grabbed state in
     the engine, so neither is a bolted-on second path. Reorders mutate the bound array in
     place (`moveTreeNode` semantics) and then emit — matching how removeTreeNode already
     lets a consumer edit `items` directly. Nesting is deliberately not exposed here; Tree
     owns that, over the same engine. -->
<script setup lang="ts" generic="T extends Record<string, any>">
import './Sortable.css'
import { withProviderDefaults } from '../../config'
import '../shared/tokens.css'
import '../../motion/timing.css'
import {
  computed,
  nextTick,
  onScopeDispose,
  shallowReactive,
  useAttrs,
  useId,
  useTemplateRef,
  watch,
} from 'vue'
import { useEventListener } from '@vueuse/core'
import { useComponentHaptic } from '../../composables/componentHaptic'
import { useClassMerge, resolveUiPart } from '../../classes'
import type { UiPartValue } from '../../classes'
import { useThemedUi } from '../../theme'
import { useStateMotion } from '../../motion/useStateMotion'
import { useMotionStyle } from '../../motion/context'
import type { SortableMotion } from '../../motion/types'
import { useMessages, sortableMessages } from '../../messages'
import { useSortable } from '../../composables/useSortable'
import { moveTreeNode } from '../../composables/useSortable'
import { findScrollParent } from '../../composables/sortableAutoScroll'
import type {
  DropPosition,
  FlatSortableRow,
  SortableAxis,
  SortableDropDetails,
  SortableGroupHandle,
} from '../../composables/useSortable'

defineOptions({ inheritAttrs: false })

const attrs = useAttrs()
/**
 * The list, in order. Sortable assigns a new array when a drop commits, so bind it with `v-model:items`.
 * @default []
 */
const items = defineModel<T[]>('items', { default: () => [] })

const rawProps = withDefaults(
  defineProps<{
    /**
     * Property that holds each item's stable identity. `value` matches `MenuItemData`, `SelectItemData` and `TreeNode`.
     * @default 'value'
     */
    itemKey?: keyof T
    /** Property to announce, and to render when you don't pass an `#item` slot. @default 'label' */
    labelKey?: keyof T
    /**
     * `'y'` reorders a column of rows; `'x'` reorders a row of items. Arrow keys follow the axis.
     * @default 'y'
     */
    axis?: SortableAxis
    /** Runs repeatedly while you drag; return `false` to mark the target invalid. Keep it cheap. */
    canDrop?: (details: SortableDropDetails) => boolean
    /** Async check at drop time. Return `false`, or a promise of `false`, to cancel. Pairs with `confirmAction().result`. */
    beforeDrop?: (details: SortableDropDetails) => boolean | Promise<boolean>
    /**
     * Scrolls the list, any scrollable ancestor, or the page while a drag nears its edge.
     * @default true
     */
    autoScroll?: boolean
    /**
     * For lists in a `group`: keeps the dragged row inside the part of the list it's over that's on
     * screen, so it never hangs past a fixed-height column. Leave it off for lists that grow with
     * their rows.
     * @default false
     */
    restrictToList?: boolean
    /** Turns off dragging, so rows stay static. @default false */
    disabled?: boolean
    /**
     * For long lists: only rows near the screen render their `#item` content; the others keep a
     * row of their measured size, so dragging, autoscroll and moving between grouped lists work as
     * before. The page or any scrolling box around the list can scroll it. `true`, or the size in
     * px to hold for a row not seen yet (its height, or its width with `axis="x"`).
     * @default false
     */
    virtualize?: boolean | number
    /**
     * What you drag by. `'button'` is the grip at the start of each row. `'item'` is the whole row,
     * as a board's cards: a press that moves drags it, one that doesn't is a click on what's inside.
     * From the keyboard, Space picks a row up and Enter opens it (a click on its content).
     * Rows then take a touch hold (`touchDragDelay`, 150 ms unset) so the list still scrolls.
     * @default 'button'
     */
    handle?: 'button' | 'item'
    /**
     * `'card'` draws each row as a card: a border, padding and a background. `'plain'` draws no
     * box, so rows look like your content; a held row lifts with a background and a shadow.
     * @default 'card'
     */
    variant?: 'card' | 'plain'
    /**
     * How it moves: its appearance, row by row (`{ initial: { item: { opacity: 0, y: 8 } }, stagger: 0.04 }`),
     * and its states (`{ states: { dragging: { root: { scale: '1.01' } } } }`). `false` skips the
     * built-in springs, so rows snap to their new slots. Use it when you drive the motion yourself.
     * @default true
     */
    motion?: SortableMotion
    /** Handle from `useSortableGroup()`. Lists that share it, `<Sortable>` or `useSortable()`, let items cross between them. */
    group?: SortableGroupHandle
    /** This list's identity within `group`. Unset, Sortable assigns one. */
    groupId?: string | number
    /** What follows the pointer. `'element'` moves the real item; `'clone'` floats a copy from the
     * start of the drag, for content that can't leave its layout. The original is the placeholder:
     * it moves to where the row will land and carries `data-sortable-source` (hidden by default;
     * style it to show it dimmed or outlined). The floating copy carries `data-sortable-preview`, to
     * style it apart from the rows in the list.
     * @default 'element' */
    previewMode?: 'element' | 'clone'
    /** Milliseconds a touch must hold a row still before a drag starts. Unset, drags start at once.
     * Set it only when `#item` or `#handle` content is also tappable; the built-in handle never needs it.
     * @default 0 */
    touchDragDelay?: number
    /** Class and style overrides for each part. */
    ui?: Partial<{
      root: UiPartValue
      item: UiPartValue
      /**
       * The grip button. To show it only while a row is hovered, use CSS rather than `motion`, and
       * keep it for the keyboard and touch:
       * `@media (hover: hover) { .ui-sortable-handle { opacity: 0 } .ui-sortable-item:is(:hover, :focus-within, [data-grabbed], [data-dragging], [data-sortable-preview]) .ui-sortable-handle { opacity: 1 } }`
       */
      handle: UiPartValue
      /** Wraps the `#item` slot beside the handle. */
      content: UiPartValue
    }>
  }>(),
  {
    itemKey: 'value' as never,
    labelKey: 'label' as never,
    axis: 'y',
    canDrop: undefined,
    beforeDrop: undefined,
    autoScroll: true,
    restrictToList: false,
    disabled: false,
    handle: 'button',
    variant: 'card',
    virtualize: false,
    motion: undefined,
    group: undefined,
    groupId: undefined,
    ui: undefined,
  },
)
const props = withProviderDefaults(rawProps, { motion: true })
const motionStyle = useMotionStyle()
const motionOff = computed(() => !props.motion)

const emit = defineEmits<{
  /** Fires after `items` changes order. Persist optimistically here; on failure, restore your own snapshot of `items`. */
  reorder: [value: string | number, to: DropPosition]
  /** Fires when `beforeDrop` throws or rejects, after Sortable reverts the move. */
  'drop-error': [error: unknown, details: SortableDropDetails]
  /** Fires when a row is picked up, by pointer or keyboard. */
  'drag-start': [value: string | number]
  /** Fires when the row is dropped or the drag is cancelled, before its rows settle. */
  'drag-end': [value: string | number]
}>()

defineSlots<{
  /** Row content. Unset, the row shows the item's `labelKey` value. */
  item(props: { item: T; index: number; grabbed: boolean }): unknown
  /** Replaces the default drag handle. */
  handle(props: { item: T }): unknown
}>()

const root = useTemplateRef<HTMLElement>('root')
const messages = useMessages({ sortable: sortableMessages })
const instructionsId = useId()

function keyOf(item: T): string | number {
  return item[props.itemKey as keyof T] as string | number
}
function labelOf(item: T): string {
  return String(item[(props.labelKey ?? props.itemKey) as keyof T] ?? '')
}

// Flat list: every row is a root-level sibling, so depth is always 0.
const rows = computed<FlatSortableRow[]>(() =>
  items.value.map((item) => ({ value: keyOf(item), depth: 0, parentValue: null })),
)

function elementFor(value: string | number): HTMLElement | null {
  return (
    root.value?.querySelector<HTMLElement>(
      `[data-sortable-item][data-value="${CSS.escape(String(value))}"]`,
    ) ?? null
  )
}

const haptic = useComponentHaptic()
const tick = () => haptic.impact('medium')
const {
  activeValue,
  isGrabbed,
  isSettling,
  isGrabbedValue,
  isValidDrop,
  isPending,
  isForeignDropTarget,
  announcement,
  onHandlePointerdown,
  onHandleKeydown,
  consumeSuppressedClick,
} = useSortable({
  rows,
  getElement: elementFor,
  container: () => root.value,
  axis: () => props.axis,
  nested: false,
  group: props.group,
  groupId: () => props.groupId,
  previewMode: () => props.previewMode ?? 'element',
  // A whole-row handle is also tappable content: a touch holds before it drags, so the list scrolls.
  touchDragDelay: () => props.touchDragDelay ?? (props.handle === 'item' ? 150 : 0),
  canDrop: (details) => props.canDrop?.(details) ?? true,
  beforeDrop: props.beforeDrop ? (details) => props.beforeDrop!(details) : undefined,
  onDropError: (error, details) => emit('drop-error', error, details),
  autoScroll: () => props.autoScroll,
  restrictToList: () => props.restrictToList,
  disabled: () => props.disabled,
  motion: () => props.motion !== false,
  // Yours, else the style's `sortable` key; unset, the rows keep their own bounce-free spring.
  spring: () =>
    ((typeof rawProps.motion === 'object' ? rawProps.motion.spring : undefined) ??
      motionStyle?.value?.sortable?.spring) as { damping: number; response: number } | undefined,
  labelOf: (value) => {
    const item = items.value.find((candidate) => keyOf(candidate) === value)
    return item ? labelOf(item) : String(value)
  },
  announce: (event) =>
    messages.value.sortable[
      event.kind === 'grab'
        ? 'grabbed'
        : event.kind === 'move'
          ? // Flat list: depth is always 0, so announcing a level would be noise.
            'moved'
          : event.kind === 'drop'
            ? 'dropped'
            : 'cancelled'
    ]
      .replace('{label}', event.label)
      .replace('{position}', String(event.position))
      .replace('{total}', String(event.total))
      .replace('{depth}', String(event.depth + 1)),
  onCommit: (value, to) => {
    // Same function Tree reorders through — a flat list is just a tree whose
    // nodes have no children, so the two can't drift apart. Copied first
    // because the bound array may be a shared constant.
    const next = [...items.value]
    if (!moveTreeNode(next, value, to, { getKey: keyOf, getChildren: () => undefined })) return
    // Moving the row in the DOM can drop the focus a keyboard drop left on its handle.
    const focused = document.activeElement as HTMLElement | null
    const handle = elementFor(value)?.querySelector<HTMLElement>('.ui-sortable-handle')
    items.value = next
    tick()
    emit('reorder', value, to)
    if (handle && focused === handle)
      void nextTick(() => {
        if (handle.isConnected && document.activeElement !== handle)
          handle.focus({ preventScroll: true })
      })
  },
})

const parts = useStateMotion({
  key: 'sortable',
  mainPart: 'root',
  motion: () => props.motion,
  root: () => root.value,
  selectors: {
    root: '.ui-sortable',
    item: '.ui-sortable-item',
    handle: '.ui-sortable-handle',
  },
  states: () => ({ dragging: isGrabbed.value, settling: isSettling.value }),
})

let draggedValue: string | number | null = null
watch(isGrabbed, (grabbed) => {
  if (grabbed) emit('drag-start', (draggedValue = activeValue.value!))
  else if (draggedValue != null) emit('drag-end', draggedValue)
  if (!grabbed) draggedValue = null
})

const itemHandle = computed(() => props.handle === 'item')

// virtualize: which rows render their content (near the screen), and each other row's last size.
const near = shallowReactive(new Set<string | number>())
const sizes = new Map<string | number, number>()
const ESTIMATE = 48
const virtual = computed(() => props.virtualize !== false && typeof window !== 'undefined')
// While a row is held or rows settle, nothing goes to rest: a size changing under a drag would move it.
const holding = computed(() => isGrabbed.value || isSettling.value)
function isResting(item: T): boolean {
  if (!virtual.value) return false
  const key = keyOf(item)
  return !near.has(key) && !isGrabbedValue(key)
}
function restingSize(item: T) {
  if (!isResting(item)) return undefined
  const size =
    sizes.get(keyOf(item)) ?? (typeof props.virtualize === 'number' ? props.virtualize : ESTIMATE)
  return props.axis === 'x' ? { inlineSize: `${size}px` } : { blockSize: `${size}px` }
}
let watcher: IntersectionObserver | undefined
let watched = new WeakSet<Element>()
let watcherRoot: Element | null = null
function onSight(entries: IntersectionObserverEntry[]) {
  // Each row's value by its `data-value`, built once: the first sighting reports every row.
  const byKey = new Map<string, string | number>()
  for (const item of items.value) {
    const value = keyOf(item)
    if (!byKey.has(String(value))) byKey.set(String(value), value)
  }
  for (const entry of entries) {
    const key = (entry.target as HTMLElement).dataset.value
    const value = key == null ? undefined : byKey.get(key)
    if (value === undefined) continue
    if (entry.isIntersecting) near.add(value)
    else if (!holding.value && near.has(value)) {
      // Its size as it leaves, kept for its resting row.
      const box = entry.boundingClientRect
      sizes.set(value, props.axis === 'x' ? box.width : box.height)
      near.delete(value)
    }
  }
}
// Before the first sighting, the first screens' worth render, so the list never opens blank.
if (virtual.value) for (const item of items.value.slice(0, 30)) near.add(keyOf(item))
// A row that arrives later (dropped in from another list, just added) renders whole at once:
// held at an estimate until it was seen, its content would come in a frame late and nudge it.
let known = new Set(items.value.map(keyOf))
watch(
  () => items.value,
  (now) => {
    const keys = new Set(now.map(keyOf))
    if (virtual.value) for (const key of keys) if (!known.has(key)) near.add(key)
    known = keys
  },
)
watch(
  [virtual, () => items.value, root],
  () => {
    if (!virtual.value || !root.value) {
      watcher?.disconnect()
      watcher = undefined
      return
    }
    // Rows a screen away render ahead, measured on what scrolls the list now: a column clips first.
    const scroller = findScrollParent(root.value, props.axis)
    const box = scroller === document.scrollingElement ? null : scroller
    if (watcher && box !== watcherRoot) {
      watcher.disconnect()
      watcher = undefined
      watched = new WeakSet()
    }
    watcherRoot = box
    watcher ??= new IntersectionObserver(onSight, { root: box, rootMargin: '100% 100%' })
    for (const row of root.value.querySelectorAll('[data-sortable-item]'))
      if (!watched.has(row)) {
        watched.add(row)
        watcher.observe(row)
      }
  },
  { flush: 'post', immediate: true },
)
onScopeDispose(() => watcher?.disconnect())
// A press on a field inside the row is for typing, not dragging.
const EDITABLE = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])'
function onItemPointerdown(event: PointerEvent, value: string | number) {
  if ((event.target as Element).closest(EDITABLE)) return
  onHandlePointerdown(event, value)
}
// Keys typed into content in the row are its own; the row's keys grab, move and drop it.
function onItemKeydown(event: KeyboardEvent, value: string | number) {
  if (event.target !== event.currentTarget && !isGrabbed.value) return
  // Enter on a row nothing holds opens it, as a click does (a card's task); Space picks it up.
  if (event.key === 'Enter' && !isGrabbed.value) {
    const content = (event.currentTarget as HTMLElement).querySelector<HTMLElement>(
      '.ui-sortable-content > *',
    )
    if (content) {
      event.preventDefault()
      content.click()
      return
    }
  }
  onHandleKeydown(event, value)
}
// After a drag, the browser's trailing click would open what the row holds: it stops here.
useEventListener(root, 'click', (event) => consumeSuppressedClick() && stopClick(event), {
  capture: true,
})
function stopClick(event: Event) {
  event.stopPropagation()
  event.preventDefault()
}
// A link or image inside the row would start the browser's own drag.
useEventListener(root, 'dragstart', (event) => itemHandle.value && event.preventDefault())

function isGrabbedItem(item: T): boolean {
  return isGrabbedValue(keyOf(item))
}

const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.sortable,
  () => props.ui,
)
const rootPart = computed(() =>
  resolveUiPart(cx, themedUi()?.root, 'ui-sortable', `ui-sortable--${props.variant}`),
)
// The variant is on each row too: a floating copy outside the list keeps its look.
const itemPart = computed(() =>
  resolveUiPart(cx, themedUi()?.item, 'ui-sortable-item', `ui-sortable-item--${props.variant}`),
)
const handlePart = computed(() => resolveUiPart(cx, themedUi()?.handle, 'ui-sortable-handle'))
const contentPart = computed(() => resolveUiPart(cx, themedUi()?.content, 'ui-sortable-content'))

defineExpose({
  /** Root element. */
  el: root,
  /** Whether an item is held, by pointer or keyboard. */
  isGrabbed,
  /** Whether rows are still gliding into place after a drop or cancel. The root also carries
   * `data-settling` then. A list that clips its overflow only while something is held would cut
   * a row off mid-glide, so keep the clipping off while this is true too. */
  isSettling,
  /** `false` while hovering a target that `canDrop` rejected. */
  isValidDrop,
  /** Whether an async `beforeDrop` is still deciding. */
  isPending,
  /** `group` only: whether a drag from another list is hovering this one. */
  isForeignDropTarget,
  /** Key of the item being dragged, or `null`. */
  activeValue,
  /** Its elements by part name, for your own animation; a repeated part is an array. */
  get parts() {
    return parts()
  },
})
</script>
