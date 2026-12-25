import { effectScope, watchEffect } from 'vue'
import type { Directive, DirectiveBinding } from 'vue'
import { useSortable } from '../composables/useSortable'
import type { FlatSortableRow, SortableAxis, SortableGroupHandle } from '../composables/useSortable'
import { isOwnPress } from '../composables/pointerOwner'
// After the render, as vdom's `updated`: a `v-if` above stops this before a stale value is read.
const POST = { flush: 'post' } as const

export interface DraggableOptions<T = unknown> {
  /** The array to reorder. Reordered in place on drop. */
  items: T[]
  /** `'y'` (default) reorders a column of rows; `'x'` reorders a row of items. */
  axis?: SortableAxis
  /** Turns off dragging. */
  disabled?: boolean
  /** CSS selector for the grab surface inside each child. Defaults to the whole child. */
  handle?: string
  /** Ms a touch pointer must hold a child still before a drag starts. Skip
   * this unless a child is also tappable for something else (selects,
   * activates) — a dedicated `handle` with no other purpose never needs it,
   * mouse/pen are unaffected either way. Default `0`. */
  touchDragDelay?: number
  /** Fires on a committed drop, with the old and new index — there's no stable
   * key here to identify the moved item by, only its position. */
  onReorder?: (from: number, to: number) => void
  /** Shares drag sessions with other lists passed the same handle — from `useSortableGroup()`. */
  group?: SortableGroupHandle
  /** This list's identity within `group`. Auto-assigned if omitted. */
  groupId?: string | number
}

export type DraggableValue<T = unknown> = T[] | DraggableOptions<T> | undefined

const state = new WeakMap<
  HTMLElement,
  { stop: () => void; update: (options: DraggableOptions) => boolean }
>()

function normalize<T>(value: DraggableValue<T> | null | undefined): DraggableOptions<T> | null {
  if (!value) return null
  return Array.isArray(value) ? { items: value } : value
}

// A row with no box of its own (`display: contents`, as a ContextMenu or Tooltip wrapping a card
// is) is dragged by the first element inside it that has one: that's what's on screen, and what
// can be measured, copied and moved.
function boxOf(row: HTMLElement): HTMLElement {
  let el = row
  while (getComputedStyle(el).display === 'contents' && el.firstElementChild instanceof HTMLElement)
    el = el.firstElementChild
  return el
}

// Rows only: not the drag preview, nor a decorative layer such as Tabs' hover indicator. Read once
// per task: the engine asks for rows one by one, and each read would walk every child's style.
const rowsOf = new WeakMap<HTMLElement, HTMLElement[]>()
function childrenOf(container: HTMLElement): HTMLElement[] {
  let rows = rowsOf.get(container)
  if (!rows) {
    rowsOf.set(container, (rows = readChildren(container)))
    queueMicrotask(() => rowsOf.delete(container))
  }
  return rows
}
function readChildren(container: HTMLElement): HTMLElement[] {
  return Array.from(container.children)
    .filter(
      (child): child is HTMLElement =>
        child instanceof HTMLElement &&
        !child.hasAttribute('data-sortable-preview') &&
        !child.hasAttribute('data-leaving') &&
        child.getAttribute('aria-hidden') !== 'true',
    )
    .map(boxOf)
}

/**
 * Container-level sugar for "make this list draggable". Runs the same
 * `useSortable` engine `<Sortable>` and `Tree` do — springs, drag preview and
 * commit semantics are identical by construction rather than by convention.
 *
 * Rows are addressed by position, since a plain array of anything has no key
 * to go on. That is the trade: no keyboard path and no announcements, because
 * there is no stable identity or label to announce. Reach for `<Sortable>`
 * when you need those, which is most of the time.
 */
function start(el: HTMLElement, value: DraggableValue): void {
  stop(el)
  const resolved = normalize(value)
  if (!resolved || resolved.disabled) return
  let options = resolved

  const scope = effectScope(true)
  scope.run(() => {
    // Read from the page each time: rows come and go with other lists too (a card dropped in from
    // another list, or taken out to one), not only with this list's own reorders.
    const rows = (): FlatSortableRow[] =>
      childrenOf(el).map((_, index) => ({ value: index, depth: 0, parentValue: null }))

    const engine = useSortable({
      rows,
      getElement: (value) => childrenOf(el)[value as number] ?? null,
      container: () => el,
      axis: () => options.axis ?? 'y',
      disabled: () => options.disabled ?? false,
      dragPreview: true,
      touchDragDelay: () => options.touchDragDelay ?? 0,
      group: options.group,
      groupId: () => options.groupId,
      onCommit: (from, to) => {
        const source = from as number
        const [moved] = options.items.splice(source, 1)
        options.items.splice(
          Math.min(Math.max(to.index, 0), options.items.length),
          0,
          moved as never,
        )
        options.onReorder?.(source, to.index)
      },
    })

    function onPointerdown(event: PointerEvent) {
      const target = event.target as HTMLElement | null
      if (!target) return
      if (options.handle && !target.closest(options.handle)) return
      const index = childrenOf(el).findIndex((child) => child.contains(target))
      if (index === -1 || isOwnPress(event, el)) return
      engine.onHandlePointerdown(event, index)
    }

    function onClickCapture(event: MouseEvent) {
      if (!engine.consumeSuppressedClick()) return
      event.preventDefault()
      event.stopPropagation()
    }

    el.addEventListener('pointerdown', onPointerdown)
    el.addEventListener('click', onClickCapture, true)
    state.set(el, {
      stop: () => {
        el.removeEventListener('pointerdown', onPointerdown)
        el.removeEventListener('click', onClickCapture, true)
        scope.stop()
      },
      // A drop often hands back a new array. The row still landing, and the click that ends its
      // drag, belong to this engine: it takes the new options on. Rows changing under a held one,
      // or another group, start over.
      update(next) {
        if (next.group !== options.group || next.groupId !== options.groupId) return false
        if (engine.isGrabbed.value && next.items !== options.items) return false
        options = next
        return true
      },
    })
  })
}

/** Carries on with `value`, or starts over when it can't. */
function update(el: HTMLElement, value: DraggableValue): void {
  const next = normalize(value)
  if (!next || next.disabled || !state.get(el)?.update(next)) start(el, value)
}

function stop(el: HTMLElement): void {
  state.get(el)?.stop()
  state.delete(el)
}

/** `v-draggable="items"`, or `v-draggable="{ items, axis, handle, disabled }"`. */
export const vDraggable: Directive<HTMLElement, DraggableValue> = {
  mounted(el, binding) {
    start(el, binding.value)
  },
  updated(el, binding) {
    update(el, binding.value)
  },
  unmounted(el) {
    stop(el)
  },
}

export function vDraggableVapor(el: HTMLElement, binding: DirectiveBinding<DraggableValue>): void
export function vDraggableVapor(el: HTMLElement, value?: () => DraggableValue): () => void
export function vDraggableVapor(
  el: HTMLElement,
  value?: (() => DraggableValue) | DirectiveBinding<DraggableValue>,
): (() => void) | void {
  watchEffect(() => {
    update(el, typeof value === 'function' ? value() : value?.value)
  }, POST)
  return () => stop(el)
}
