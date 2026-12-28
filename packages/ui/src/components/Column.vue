<template>
  <i ref="markerEl" class="ui-column-marker" style="display: none" aria-hidden="true"></i>
</template>

<!-- Hidden marker: enables DataTable to read column's DOM position; props/slots exposed via getters for reactivity -->
<script setup lang="ts" generic="T extends Record<string, any>">
import { onBeforeUnmount, useSlots, useTemplateRef } from 'vue'
import type { VNodeChild } from 'vue'
import { createSlotRelay } from '../composables/useSlotRelay'
import { useSlotPresence } from '../composables/dom'
import { useDataTableContext } from '../composables/useDataTableContext'
import type { RegisteredColumn } from '../composables/useDataTableContext'
import type { UiPartValue } from '../classes'

defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    /** Row key this column reads its values from. */
    field: keyof T
    /** Header text. Falls back to `field`. */
    label?: string
    /** Makes the header a button that cycles ascending, descending and unsorted. */
    sortable?: boolean
    /** Column width as a CSS length. Numbers are pixels. */
    width?: string | number
    /** Least width as a CSS length, for a column that shares the rest of the room. Numbers are pixels. */
    minWidth?: string | number
    /**
     * Takes the room the other columns leave, and no more: a long value (an email that doesn't
     * wrap) ends in an ellipsis instead of widening the table past its container. Give it a
     * `minWidth` too, so a narrow table scrolls instead of squeezing it away. @default false
     */
    fill?: boolean
    /** Unset, inherits DataTable's `resizableColumns`; `true` or `false` overrides it for this column. */
    resizable?: boolean
    /** Unset, inherits DataTable's `reorderableColumns`; `false` pins this column in place. */
    reorderable?: boolean
    /** Puts the row's expand toggle at the start of this column's cells, under this column's
     * header, in place of a column of its own. Needs DataTable's `#expansion` slot. */
    expander?: boolean
    /**
     * This column's cells name their row (`role="rowheader"`), as a person's name does in a
     * planner of people by day: a screen reader reads it with every cell in the row. @default false
     */
    rowHeader?: boolean
    /**
     * Classes and styles for this column alone, added to the table's `th` and `td`: a class or
     * `{ class, style }`. `td` may be a function of the row, for a cell whose look depends on its
     * row and column (today's column, a full day, a cell that won't take a drop).
     */
    ui?: { th?: UiPartValue; td?: UiPartValue | ((row: T) => UiPartValue) }
    /** Type-inference anchor only. Bind it (`<Column :data="items">`) so other props infer against `T`. */
    data?: T[]
  }>(),
  {
    resizable: undefined,
    reorderable: undefined,
  },
)

defineSlots<{
  /** Custom cell content for each row. */
  cell?: (p: { row: T; value: T[keyof T] }) => any
  /** Replaces the header content, including the sort button of a `sortable` column. */
  header?: (p: { column: RegisteredColumn<T> }) => any
}>()

const slots = useSlots()
const ctx = useDataTableContext<T>()
const markerEl = useTemplateRef<HTMLElement>('markerEl')

// The table renders these through <component :is>. A bare Vapor slot there counts as a vdom
// component under vaporInteropPlugin and prints as "[object Text]".
const cellRelay = createSlotRelay<{ row: T; value: T[keyof T] }>(
  (relayProps) => slots.cell?.(relayProps) as VNodeChild,
  ['row', 'value'],
)
const headerRelay = createSlotRelay<{ column: RegisteredColumn<T> }>(
  (relayProps) => slots.header?.(relayProps) as VNodeChild,
  ['column'],
)

// The table reads these getters; this keeps them current when a slot is added or removed later.
const hasSlot = useSlotPresence(slots)

const columnDef: RegisteredColumn<T> = {
  get field() {
    return props.field
  },
  get label() {
    return props.label
  },
  get sortable() {
    return props.sortable
  },
  get width() {
    return props.width
  },
  get minWidth() {
    return props.minWidth
  },
  get fill() {
    return props.fill
  },
  get reorderable() {
    return props.reorderable
  },
  get expander() {
    return props.expander
  },
  get rowHeader() {
    return props.rowHeader
  },
  get ui() {
    return props.ui
  },
  get resizable() {
    return props.resizable
  },
  get cellSlot() {
    return slots.cell
  },
  get headerSlot() {
    return slots.header
  },
  get cellRelay() {
    return hasSlot('cell') ? cellRelay : undefined
  },
  get headerRelay() {
    return hasSlot('header') ? headerRelay : undefined
  },
  get el() {
    return markerEl.value
  },
}

ctx.registerColumn(columnDef)
onBeforeUnmount(() => ctx.unregisterColumn(columnDef))
</script>
