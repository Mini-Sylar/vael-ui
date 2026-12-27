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
    :data-invalid-drop="(isGrabbed && !isValidDrop) || isForeignInvalid ? '' : undefined"
    :data-settling="isSettling ? '' : undefined"
    :data-pending="isPending ? '' : undefined"
    :data-drop-target="isForeignDropTarget ? '' : undefined"
    v-bind="attrs"
  >
    <!-- Your list motion: rows added, removed or moved outside a drag come and go on the motion
         system. Only then a TransitionGroup, which measures every row on each render. -->
    <TransitionGroup
      v-if="listMotion"
      tag="ul"
      class="ui-sortable-list"
      v-bind="listMotion.transition"
    >
      <template v-for="entry in entries" :key="entry.key">
        <!-- virtualize: a run of rows away from the screen is one empty <li> of their size. -->
        <li
          v-if="entry.gap !== undefined"
          class="ui-sortable-spacer"
          data-sortable-spacer
          aria-hidden="true"
          :style="spanStyle(entry.gap)"
        />
        <!-- handle="item": the row itself is the handle. It's focusable for the keyboard, a press
             that moves past the threshold drags it, and a press that doesn't is a click on what's
             inside, as on a card. -->
        <li
          v-else
          data-sortable-item
          :data-value="entry.key"
          :data-grabbed="isGrabbedValue(entry.key) || undefined"
          :class="itemPart.class"
          :style="[itemPart.style, entry.rest ? spanStyle(entry.size) : undefined]"
          :data-sortable-resting="entry.rest || undefined"
          :aria-setsize="virtual ? items.length : undefined"
          :aria-posinset="virtual ? entry.index + 1 : undefined"
          :tabindex="itemHandle && !disabled ? 0 : undefined"
          :aria-label="itemHandle ? labelOf(entry.item) : undefined"
          :aria-roledescription="itemHandle ? messages.sortable.roleDescription : undefined"
          :aria-describedby="itemHandle ? instructionsId : undefined"
          @pointerdown="itemHandle && onItemPointerdown($event, entry.key)"
          @keydown="itemHandle && onItemKeydown($event, entry.key)"
        >
          <!-- A row held only for a drag (resting) is its <li> alone. -->
          <template v-if="!entry.rest">
            <button
              v-if="handle === 'button'"
              type="button"
              :class="uiParts.handle.class"
              :style="uiParts.handle.style"
              :aria-label="labelOf(entry.item)"
              :aria-roledescription="messages.sortable.roleDescription"
              :aria-describedby="instructionsId"
              :aria-pressed="isGrabbedValue(entry.key)"
              :disabled="disabled"
              @pointerdown="onHandlePointerdown($event, entry.key)"
              @keydown="onHandleKeydown($event, entry.key)"
            >
              <slot name="handle" :item="entry.item">
                <svg
                  viewBox="0 0 16 16"
                  width="12"
                  height="12"
                  aria-hidden="true"
                  fill="currentColor"
                >
                  <circle cx="6" cy="3" r="1.25" />
                  <circle cx="10" cy="3" r="1.25" />
                  <circle cx="6" cy="8" r="1.25" />
                  <circle cx="10" cy="8" r="1.25" />
                  <circle cx="6" cy="13" r="1.25" />
                  <circle cx="10" cy="13" r="1.25" />
                </svg>
              </slot>
            </button>
            <div :class="uiParts.content.class" :style="uiParts.content.style">
              <slot
                name="item"
                :item="entry.item"
                :index="entry.index"
                :grabbed="isGrabbedValue(entry.key)"
                :handle-attrs="
                  handle === 'custom' ? handleAttrsFor(entry.item, entry.key) : undefined
                "
                >{{ labelOf(entry.item) }}</slot
              >
            </div>
          </template>
        </li>
      </template>
    </TransitionGroup>
    <ul v-else class="ui-sortable-list">
      <template v-for="entry in entries" :key="entry.key">
        <!-- virtualize: a run of rows away from the screen is one empty <li> of their size. -->
        <li
          v-if="entry.gap !== undefined"
          class="ui-sortable-spacer"
          data-sortable-spacer
          aria-hidden="true"
          :style="spanStyle(entry.gap)"
        />
        <!-- handle="item": the row itself is the handle. It's focusable for the keyboard, a press
             that moves past the threshold drags it, and a press that doesn't is a click on what's
             inside, as on a card. -->
        <li
          v-else
          data-sortable-item
          :data-value="entry.key"
          :data-grabbed="isGrabbedValue(entry.key) || undefined"
          :class="itemPart.class"
          :style="[itemPart.style, entry.rest ? spanStyle(entry.size) : undefined]"
          :data-sortable-resting="entry.rest || undefined"
          :aria-setsize="virtual ? items.length : undefined"
          :aria-posinset="virtual ? entry.index + 1 : undefined"
          :tabindex="itemHandle && !disabled ? 0 : undefined"
          :aria-label="itemHandle ? labelOf(entry.item) : undefined"
          :aria-roledescription="itemHandle ? messages.sortable.roleDescription : undefined"
          :aria-describedby="itemHandle ? instructionsId : undefined"
          @pointerdown="itemHandle && onItemPointerdown($event, entry.key)"
          @keydown="itemHandle && onItemKeydown($event, entry.key)"
        >
          <!-- A row held only for a drag (resting) is its <li> alone. -->
          <template v-if="!entry.rest">
            <button
              v-if="handle === 'button'"
              type="button"
              :class="uiParts.handle.class"
              :style="uiParts.handle.style"
              :aria-label="labelOf(entry.item)"
              :aria-roledescription="messages.sortable.roleDescription"
              :aria-describedby="instructionsId"
              :aria-pressed="isGrabbedValue(entry.key)"
              :disabled="disabled"
              @pointerdown="onHandlePointerdown($event, entry.key)"
              @keydown="onHandleKeydown($event, entry.key)"
            >
              <slot name="handle" :item="entry.item">
                <svg
                  viewBox="0 0 16 16"
                  width="12"
                  height="12"
                  aria-hidden="true"
                  fill="currentColor"
                >
                  <circle cx="6" cy="3" r="1.25" />
                  <circle cx="10" cy="3" r="1.25" />
                  <circle cx="6" cy="8" r="1.25" />
                  <circle cx="10" cy="8" r="1.25" />
                  <circle cx="6" cy="13" r="1.25" />
                  <circle cx="10" cy="13" r="1.25" />
                </svg>
              </slot>
            </button>
            <div :class="uiParts.content.class" :style="uiParts.content.style">
              <slot
                name="item"
                :item="entry.item"
                :index="entry.index"
                :grabbed="isGrabbedValue(entry.key)"
                :handle-attrs="
                  handle === 'custom' ? handleAttrsFor(entry.item, entry.key) : undefined
                "
                >{{ labelOf(entry.item) }}</slot
              >
            </div>
          </template>
        </li>
      </template>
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
import type { ElementAttrs } from '../../attrs'
import { useModelProp } from '../../composables/useModelProp'
import { useListeners } from '../../composables/listen'
import { FOCUSABLE_SELECTOR, getFocusable, INNER_CONTROL } from '../../composables/dom'
import { inBatches } from '../../composables/listScroll'
import './Sortable.css'
import { withProviderDefaults } from '../../config'
import '../shared/tokens.css'
import '../../motion/timing.css'
import {
  computed,
  getCurrentInstance,
  nextTick,
  onBeforeUnmount,
  onScopeDispose,
  shallowReactive,
  shallowRef,
  TransitionGroup,
  useAttrs,
  useId,
  useTemplateRef,
  watch,
} from 'vue'
import { useComponentHaptic } from '../../composables/componentHaptic'
import { useClassMerge, resolveUiPart } from '../../classes'
import type { UiPartValue } from '../../classes'
import { useThemedUi } from '../../theme'
import { useStateMotion } from '../../motion/useStateMotion'
import { useMotionStyle } from '../../motion/context'
import { useComponentList } from '../../motion/useMotion'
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
import { isOwnPress } from '../../composables/pointerOwner'

defineOptions({ inheritAttrs: false })

const attrs = useAttrs()

const rawProps = withDefaults(
  defineProps<
    {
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
       * For long lists: only the rows on screen, and a little past it, render; the others are empty
       * space of their measured size, so the scrollbar stays true and dragging, autoscroll and moving
       * between grouped lists work as before. The page or any scrolling box around the list can scroll
       * it. `true`, or the size in px to hold for a row not seen yet (its height, or its width with
       * `axis="x"`). Rows that wrap onto more lines, as a grid, all render.
       * @default false
       */
      virtualize?: boolean | number
      /**
       * What you drag by. `'button'` is the grip at the start of each row. `'item'` is the whole row,
       * as a board's cards: a press that moves drags it, one that doesn't is a click on what's inside.
       * From the keyboard, Space picks a row up and Enter opens it (a click on its content).
       * Rows then take a touch hold (`touchDragDelay`, 150 ms unset) so the list still scrolls.
       * `'custom'` draws no grip: bind `#item`'s `handleAttrs` on a button of your own, anywhere in
       * the row, and it works as the built-in one.
       * @default 'button'
       */
      handle?: 'button' | 'item' | 'custom'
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
        /** Each row. It carries `data-value`, its key (`itemKey`) as text, for your own lookups. */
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
    } & {
      /**
       * The list, in order. Sortable assigns a new array when a drop commits, so bind it with `v-model:items`.
       * @default []
       */
      items?: T[]
      /** Read to tell a `v-model:items` from a starting value. */
      'onUpdate:items'?: (value: T[]) => void
    } & /* @vue-ignore */ ElementAttrs<
        'disabled' | 'onDragEnd' | 'onDragStart' | 'onDragend' | 'onDragstart'
      >
  >(),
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
const items = useModelProp<T[]>(
  rawProps,
  'items',
  (value) => emit('update:items', value),
  () => [],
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
  /** Fires when `items` changes (`v-model:items`). */
  'update:items': [value: T[]]
  /**
   * Fires when a row is opened: a click on it that isn't a drag and isn't on a control inside it
   * (a button, a link, a field), or Enter on a row that isn't picked up.
   */
  activate: [value: string | number, event: MouseEvent]
}>()

defineSlots<{
  /** Row content. Unset, the row shows the item's `labelKey` value. */
  item(props: {
    item: T
    index: number
    grabbed: boolean
    /** With `handle="custom"`: bind on your own `<button>` to make it the grip. */
    handleAttrs?: Record<string, unknown>
  }): unknown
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

// Each row's element by its `data-value`, read in one pass and again once the rows re-render: a
// grab looks up every row, and a selector per row walked the whole list each time.
let rowEls: Map<string, HTMLElement> | null = null
function elementFor(value: string | number): HTMLElement | null {
  if (!root.value) return null
  if (!rowEls) {
    rowEls = new Map()
    for (const el of root.value.querySelectorAll<HTMLElement>(':scope > ul > [data-sortable-item]'))
      rowEls.set(el.dataset.value!, el)
  }
  const el = rowEls.get(String(value))
  return el?.isConnected ? el : null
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
  isForeignInvalid,
  announcement,
  onHandlePointerdown,
  onHandleKeydown,
  consumeSuppressedClick,
} = useSortable({
  rows,
  getElement: elementFor,
  __prepare: () => prepare(),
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
    // Moving the row in the DOM drops the focus a keyboard drop left on it, or on its handle.
    const active = document.activeElement as HTMLElement | null
    const focused = elementFor(value)?.contains(active) ? active : null
    items.value = next
    tick()
    emit('reorder', value, to)
    if (focused)
      void nextTick(() => {
        if (focused.isConnected && document.activeElement !== focused)
          focused.focus({ preventScroll: true })
      })
  },
})

// Yours (an object, or a shared style): rows that come and go outside a drag glide, as DataTable's do.
// Quiet while a drag, a drop or its settle moves them (Sortable animates those).
let calm = true
const busy = computed(() => isGrabbed.value || isSettling.value || isForeignDropTarget.value)
watch(
  busy,
  (now) => {
    if (now) calm = false
    // Two frames on: the drop's own render and the rows it moved have landed.
    else requestAnimationFrame(() => requestAnimationFrame(() => (calm = !busy.value)))
  },
  { flush: 'sync' },
)
const listMotion =
  (typeof rawProps.motion === 'object' ||
    motionStyle?.value?.sortable ||
    motionStyle?.value?.list) &&
  props.motion !== false
    ? useComponentList(() => rawProps.motion, {
        key: 'sortable',
        part: 'item',
        name: 'Sortable',
        quiet: (el) =>
          !calm || firstFill || (virtual.value && (!itemsChanged || (!!el && onlyInView(el)))),
      })
    : undefined
// Virtual: rows that only scroll into or out of the window stay still; a change to `items` moves.
// A list filling from empty is a load, not an add: it shows as it is.
let itemsChanged = false
let firstFill = false
if (listMotion)
  watch(
    // The length too: `items.push(…)` keeps the array.
    [() => props.items, () => props.items?.length ?? 0],
    ([, now], [, was]) => {
      firstFill = !was && now > 1
      itemsChanged = true
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          itemsChanged = false
          firstFill = false
        }),
      )
    },
    { flush: 'sync' },
  )

const parts = useStateMotion({
  key: 'sortable',
  list: true,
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
  else endDrag()
})
function endDrag() {
  if (draggedValue != null) emit('drag-end', draggedValue)
  draggedValue = null
}
// A drop can take this list away with it, before the watcher runs.
onBeforeUnmount(endDrag)

const itemHandle = computed(() => props.handle === 'item')

// virtualize: rows in `range` (on screen and a little past it) render; each run of the others is
// one spacer of their summed size. While a drag needs them all, the others are bare resting <li>s.
type RowEntry = { key: string | number; item: T; index: number; rest: boolean; size: number }
type Entry = (RowEntry & { gap?: undefined }) | { key: string; gap: number }
const ESTIMATE = 48
const virtual = computed(() => props.virtualize !== false)
const estimate = computed(() =>
  typeof props.virtualize === 'number' ? props.virtualize : ESTIMATE,
)
const sizes = new Map<string | number, number>()
const sizeOf = (key: string | number) => sizes.get(key) ?? estimate.value
// The server can't measure, so it sends a screenful, and hydration starts from the same rows. A fresh
// vdom mount measures before anything paints: none until then. (Vapor has no instance to ask.)
const instance = getCurrentInstance()
const unserved = typeof window !== 'undefined' && !!instance && !instance.vnode?.el
const range = shallowRef({
  start: 0,
  end: unserved || !items.value.length ? 0 : Math.ceil(640 / estimate.value),
})
// Rendered whatever the range: a row just added (its content would come in a tick late and nudge
// it), the row holding focus, and the first and last rows.
const fresh = shallowReactive(new Set<string | number>())
const focused = shallowRef<string | number | null>(null)
// The root's gap, and whether its rows wrap (a grid isn't windowed: every row renders).
const gapSize = shallowRef(0)
const wraps = shallowRef(false)
// While a row is held or rows settle, nothing goes to rest: a size changing under a drag would move it.
const holding = computed(() => isGrabbed.value || isSettling.value)
// A drag measures every row: asked for just before one starts, and kept until it ends.
const wanted = shallowRef(false)
const whole = computed(() => holding.value || wanted.value || !!props.group?.__active.value)
const windowed = computed(() => virtual.value && !wraps.value)
const entryCache = new Map<string | number, RowEntry>()
function rowEntry(item: T, index: number, rest: boolean): RowEntry {
  const key = keyOf(item)
  const size = rest ? sizeOf(key) : 0
  const cached = entryCache.get(key)
  if (
    cached?.item === item &&
    cached.index === index &&
    cached.rest === rest &&
    cached.size === size
  )
    return cached
  const entry = { key, item, index, rest, size }
  entryCache.set(key, entry)
  return entry
}
const entries = computed<Entry[]>(() => {
  const list = items.value
  if (!windowed.value) return list.map((item, index) => rowEntry(item, index, false))
  const { start, end } = range.value
  const all = whole.value
  const gap = gapSize.value
  const anyFresh = fresh.size > 0
  const focus = focused.value
  // The first and last rows stay, so Tab and Shift+Tab from outside reach them as in a whole list.
  const last = list.length - 1
  const out: Entry[] = []
  let run = 0
  let count = 0
  const flush = () => {
    if (count) out.push({ key: `\0gap${out.length}`, gap: run + (count - 1) * gap })
    run = count = 0
  }
  for (let index = 0; index < list.length; index++) {
    const item = list[index]!
    const key = keyOf(item)
    const shown =
      (index >= start && index < end) ||
      index === 0 ||
      index === last ||
      (anyFresh && fresh.has(key)) ||
      focus === key
    if (shown || all) {
      flush()
      out.push(rowEntry(item, index, !shown))
    } else {
      run += sizeOf(key)
      count++
    }
  }
  flush()
  if (entryCache.size > list.length * 2) entryCache.clear()
  return out
})
function spanStyle(size: number) {
  return props.axis === 'x' ? { inlineSize: `${size}px` } : { blockSize: `${size}px` }
}
// Each row's key by its `data-value`.
const keyByText = computed(() => {
  const map = new Map<string, string | number>()
  for (const item of items.value) {
    const key = keyOf(item)
    if (!map.has(String(key))) map.set(String(key), key)
  }
  return map
})
function prepare(): boolean {
  if (!windowed.value || whole.value || !entries.value.some((entry) => entry.gap !== undefined))
    return true
  wanted.value = true
  // A press that never became a drag lets them go again.
  setTimeout(() => holding.value || (wanted.value = false))
  return false
}
watch(holding, (held) => held || (wanted.value = false))

// Through its list: `v-hover-indicator` puts a highlight before it.
const firstRow = (el: HTMLElement) => el.querySelector(':scope > ul')?.firstElementChild

let scroller: HTMLElement | null = null
let readEmpty = false
let rtl = false
function readLayout() {
  const el = root.value
  // Not laid out: its style reads empty, and an empty flex-wrap would count as wrapping.
  if (!el || !el.getClientRects().length) return
  const style = getComputedStyle(el)
  const x = props.axis === 'x'
  gapSize.value = parseFloat(x ? style.columnGap : style.rowGap) || 0
  wraps.value = style.display.includes('grid') || style.flexWrap !== 'nowrap'
  rtl = x && style.direction === 'rtl'
  scroller = findScrollParent(el, props.axis)
  // An empty list overflows nothing, so its scroller is read again once rows are in.
  readEmpty = !firstRow(el)
}
// Positions along the axis, growing from the list's start (right to left in a RTL row).
function startOf(box: DOMRect) {
  return props.axis === 'x' ? (rtl ? -box.right : box.left) : box.top
}
// `measure` false on scroll: a row's size changes only with the rows or a resize, both seen elsewhere.
function update(measure = true) {
  const el = root.value
  if (!windowed.value || !el) return
  const first = firstRow(el)
  // Not laid out (a page KeepAlive holds, a closed panel): every row would read 0 and all render.
  if (!first || !el.getClientRects().length) return
  if (readEmpty) readLayout()
  const x = props.axis === 'x'
  if (measure && !holding.value)
    for (const row of el.querySelectorAll<HTMLElement>(
      ':scope > ul > [data-sortable-item]:not([data-sortable-resting])',
    )) {
      const key = keyByText.value.get(row.dataset.value!)
      if (key === undefined) continue
      const box = row.getBoundingClientRect()
      sizes.set(key, x ? box.width : box.height)
    }
  // What's on screen: the scroller's box, within the window.
  let lo = 0
  let hi = x ? innerWidth : innerHeight
  if (scroller && scroller !== document.scrollingElement) {
    const box = scroller.getBoundingClientRect()
    lo = Math.max(lo, x ? box.left : box.top)
    hi = Math.min(hi, x ? box.right : box.bottom)
  }
  if (rtl) [lo, hi] = [-hi, -lo]
  const overscan = Math.max(estimate.value, (hi - lo) / 4)
  const origin = startOf(first.getBoundingClientRect())
  const from = lo - overscan - origin
  const to = hi + overscan - origin
  const list = items.value
  const gap = gapSize.value
  let start = list.length
  let end = list.length
  let at = 0
  for (let index = 0; index < list.length; index++) {
    if (at >= to) {
      end = index
      break
    }
    const size = sizeOf(keyOf(list[index]!))
    if (start === list.length && at + size > from) start = index
    at += size + gap
  }
  if (start > end) start = end
  else if (start < end) ({ start, end } = inBatches(start, end, list.length))
  // Mid-drag the range only grows: no row goes to rest under it.
  if (holding.value) {
    start = Math.min(start, range.value.start)
    end = Math.max(end, range.value.end)
  } else if (fresh.size)
    for (const key of fresh) {
      const index = list.findIndex((item) => keyOf(item) === key)
      if (index < start || index >= end) fresh.delete(key)
    }
  if (start !== range.value.start || end !== range.value.end) range.value = { start, end }
}
// Rows that render with a size other than the one held for them move the range: measured again
// until it holds, within the same flush, so the first paint is one screen and a little more.
let passes = 0
watch(
  entries,
  () => {
    rowEls = null
    keepFocus()
    if (!windowed.value || passes++ > 8) return
    if (passes === 1) void Promise.resolve().then(() => (passes = 0))
    if (process.env.NODE_ENV !== 'production') warnUnwindowed()
    update()
  },
  { flush: 'post' },
)
// Dev only: rows worth several screens rendered at once means the window failed open.
let warned = false
function warnUnwindowed() {
  if (warned || whole.value) return
  const screen = props.axis === 'x' ? innerWidth : innerHeight
  let count = 0
  let size = 0
  for (const entry of entries.value) {
    if (entry.gap !== undefined || entry.rest) continue
    count++
    size += sizeOf(entry.key)
  }
  if (count <= 30 || size <= screen * 3) return
  warned = true
  // oxlint-disable-next-line no-console -- dev-only, stripped in production
  console.warn(
    `[vael-ui] Sortable: virtualize rendered ${count} rows (about ${Math.round(size)}px), far more than the screen holds. Check that the list sits in a box that scrolls, or in the page.`,
    root.value,
  )
}
// A row that arrives later (dropped in from another list, just added) renders whole at once.
let known = new Set(items.value.map(keyOf))
// The keys before the latest change to `items`.
let previous = known
// A row whose item was there before and after the change only came into or went out of the
// window (a drop puts the long list's resting rows back into spacers): it doesn't move.
function onlyInView(el: Element) {
  const key = keyByText.value.get((el as HTMLElement).dataset.value ?? '')
  return key !== undefined && previous.has(key)
}
watch([() => items.value, () => items.value.length], ([now]) => {
  const keys = new Set(now.map(keyOf))
  // Only rows landing on screen: the rest would mount and go in the same flush (a filter's 1000).
  const { start, end } = range.value
  if (virtual.value)
    for (let index = start; index < end && index < now.length; index++) {
      const key = keyOf(now[index]!)
      if (!known.has(key)) fresh.add(key)
    }
  previous = known
  known = keys
})
function onScroll(event: Event) {
  const target = event.target
  if (target === document || (target instanceof Node && target.contains(root.value))) update(false)
}
const relayout = () => (readLayout(), update())
// A frame later: rendering rows from inside the observer's callback would resize what it watches.
let resizeFrame = 0
const onResize = () =>
  (resizeFrame ||= requestAnimationFrame(() => ((resizeFrame = 0), relayout())))
let resizes: ResizeObserver | undefined
watch(
  [windowed, virtual, root, () => props.axis],
  () => {
    // No window on the server: nothing to listen to.
    if (typeof window === 'undefined') return
    resizes?.disconnect()
    removeEventListener('scroll', onScroll, true)
    removeEventListener('resize', relayout)
    if (!virtual.value || !root.value) return
    readLayout()
    addEventListener('scroll', onScroll, { capture: true, passive: true })
    addEventListener('resize', relayout, { passive: true })
    resizes ??= new ResizeObserver(onResize)
    resizes.observe(root.value)
    if (scroller && scroller !== document.scrollingElement) resizes.observe(scroller)
    update()
  },
  { flush: 'post', immediate: true },
)
onScopeDispose(() => {
  resizes?.disconnect()
  if (typeof window === 'undefined') return
  cancelAnimationFrame(resizeFrame)
  removeEventListener('scroll', onScroll, true)
  removeEventListener('resize', relayout)
})
// The row holding focus stays rendered while it scrolls away, so focus isn't lost.
// A press on a field inside the row is for typing, and one on a slider is the slider's.
function onItemPointerdown(event: PointerEvent, value: string | number) {
  // Any input, a checkbox too: sorting starts from the row around it.
  if ((event.target as Element).closest('input')) return
  if (isOwnPress(event, event.currentTarget as Element)) return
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
// The focused row left `items`: focus goes to the row now in its place (else the one before),
// not to the page.
let lastFocus: { row: HTMLElement; index: number; target: Element } | null = null
function keepFocus() {
  const last = lastFocus
  if (!last || last.row.isConnected) return
  lastFocus = null
  const active = document.activeElement
  if (active && active !== document.body && active.isConnected) return
  const rows = root.value?.querySelectorAll<HTMLElement>(':scope > * > [data-sortable-item]')
  const row = rows?.[Math.min(last.index, rows.length - 1)]
  if (!row) return
  // Focus was in the row's content: the same control in the new row, not its grip.
  const was = last.target.closest('.ui-sortable-content')
  const content = was && row.querySelector('.ui-sortable-content')
  if (content) {
    const at = [...was.querySelectorAll(FOCUSABLE_SELECTOR)].indexOf(last.target)
    const twin = content.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)[at]
    const same = twin && !twin.matches(':disabled') ? twin : getFocusable(content)[0]
    if (same) return same.focus({ preventScroll: true })
  }
  const target = itemHandle.value ? row : row.querySelector<HTMLElement>('.ui-sortable-handle')
  ;(target && !target.matches(':disabled') ? target : row).focus({ preventScroll: true })
}
// After a drag, the browser's trailing click would open what the row holds: it stops here.
function stopClick(event: Event) {
  event.stopPropagation()
  event.preventDefault()
}
useListeners(root, {
  focusin: (event: FocusEvent) => {
    const row = (event.target as Element).closest<HTMLElement>('[data-sortable-item]')
    if (row?.parentElement?.parentElement === root.value)
      lastFocus = {
        row,
        index: [...row.parentElement!.children].indexOf(row),
        target: event.target as Element,
      }
    if (!virtual.value) return
    focused.value = row ? (keyByText.value.get(row.dataset.value!) ?? null) : null
  },
  focusout: (event: FocusEvent) => {
    const next = event.relatedTarget as Node | null
    if (!next || !root.value?.contains(next)) focused.value = null
  },
  click: [(event: MouseEvent) => consumeSuppressedClick() && stopClick(event), { capture: true }],
  // A link or image inside the row would start the browser's own drag.
  dragstart: (event: DragEvent) => itemHandle.value && event.preventDefault(),
})

// A click that ended a drag never gets here: the capture listener above stops it.
useListeners(root, {
  click: (event: MouseEvent) => {
    const target = event.target as Element
    const row = target.closest<HTMLElement>('[data-sortable-item]')
    if (!row || row.parentElement?.parentElement !== root.value) return
    const control = target.closest(INNER_CONTROL)
    if (control && row.contains(control)) return
    const key = keyByText.value.get(row.dataset.value!)
    if (key !== undefined) emit('activate', key, event)
  },
})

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
// Parts that follow only the theme and `ui`, resolved in one pass.
const uiParts = computed(() => {
  const ui = themedUi()
  return {
    handle: resolveUiPart(cx, ui?.handle, 'ui-sortable-handle'),
    content: resolveUiPart(cx, ui?.content, 'ui-sortable-content'),
  }
})

// `handle="custom"`: the built-in grip's attributes and handlers, for a button of your own.
function handleAttrsFor(item: T, key: string | number) {
  return {
    type: 'button',
    class: uiParts.value.handle.class,
    style: uiParts.value.handle.style,
    'aria-label': labelOf(item),
    'aria-roledescription': messages.value.sortable.roleDescription,
    'aria-describedby': instructionsId,
    'aria-pressed': isGrabbedValue(key),
    disabled: props.disabled,
    onPointerdown: (event: PointerEvent) => onHandlePointerdown(event, key),
    onKeydown: (event: KeyboardEvent) => onHandleKeydown(event, key),
  }
}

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
