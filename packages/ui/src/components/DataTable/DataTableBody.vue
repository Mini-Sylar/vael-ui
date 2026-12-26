<template>
  <tbody :role="roles.group" v-if="loading" :class="tbodyPart.class" :style="tbodyPart.style">
    <tr v-if="customLoading" :role="roles.row" :class="trPart().class" :style="trPart().style">
      <td
        :role="roles.cell"
        :class="tdPart('ui-datatable-td--loading').class"
        :style="tdPart().style"
        :colspan="colCount"
      >
        <slot name="loading" />
      </td>
    </tr>
    <!-- No #loading: rows shaped like the ones on their way, a bar in each column's own cell. -->
    <template v-else>
      <tr
        v-for="n in loadingRows"
        :key="n"
        :role="roles.row"
        :class="trPart('ui-datatable-tr--placeholder').class"
        :style="trPart().style"
        :data-striped="n % 2 === 0 || undefined"
        aria-hidden="true"
      >
        <td
          v-if="selectColumnRendered"
          :role="roles.cell"
          :class="
            tdPart('ui-datatable-td--select', frozenColumns > 0 && 'ui-datatable-td--frozen').class
          "
          :style="[tdPart().style, utilityFrozenStyle('select')]"
        >
          <span class="ui-datatable-placeholder ui-datatable-placeholder--box" />
        </td>
        <td
          v-if="expansionColumnRendered"
          :role="roles.cell"
          :class="
            tdPart('ui-datatable-td--expand', frozenColumns > 0 && 'ui-datatable-td--frozen').class
          "
          :style="[tdPart().style, utilityFrozenStyle('expand')]"
        >
          <!-- The toggle's room, so the column is as wide as it will be. -->
          <span class="ui-datatable-placeholder-room" />
        </td>
        <td
          v-for="(col, colIndex) in columns"
          :key="String(col.field)"
          :role="roles.cell"
          :class="
            tdPart(
              isFrozenColumn(colIndex) && 'ui-datatable-td--frozen',
              colIndex === frozenColumns - 1 && 'ui-datatable-td--frozen-end',
            ).class
          "
          :style="[tdPart().style, columnStyle(col), columnFrozenStyle(colIndex)]"
        >
          <span
            class="ui-datatable-placeholder"
            :style="{
              inlineSize: `${PLACEHOLDER_WIDTHS[(n + colIndex) % PLACEHOLDER_WIDTHS.length]}em`,
            }"
          />
        </td>
      </tr>
    </template>
  </tbody>

  <tbody :role="roles.group" v-else-if="isEmpty" :class="tbodyPart.class" :style="tbodyPart.style">
    <tr :role="roles.row" :class="trPart().class" :style="trPart().style">
      <td
        :role="roles.cell"
        :class="tdPart('ui-datatable-td--empty').class"
        :style="tdPart().style"
        :colspan="colCount"
      >
        <slot name="empty" />
      </td>
    </tr>
  </tbody>

  <!-- Spacer rows, not absolute rows: an absolute <tr> would break column alignment. -->
  <tbody
    :role="roles.group"
    v-else-if="virtualizeActive"
    :class="tbodyPart.class"
    :style="tbodyPart.style"
  >
    <tr
      :role="roles.row"
      v-if="virtualItems.length > 0"
      :class="trPart('ui-datatable-tr--spacer').class"
      :style="[trPart().style, { blockSize: `${topSpacerHeight}px` }]"
      aria-hidden="true"
    >
      <td
        :role="roles.cell"
        :colspan="colCount"
        :class="tdPart('ui-datatable-td--spacer').class"
        :style="tdPart().style"
      ></td>
    </tr>
    <!-- Same markup as the non-virtualized rows below, so the two compress as one. -->
    <tr
      :role="roles.row"
      v-for="(entry, i) in virtualEntries"
      :key="entry.key"
      :ref="measureRow(virtualItems[i]!.index)"
      :data-virtual-index="virtualItems[i]!.index"
      :aria-rowindex="virtualItems[i]!.index + 2"
      :class="
        trPart(
          entry.kind === 'expansion' && 'ui-datatable-tr--expansion',
          selectableRows && entry.kind === 'row' && 'ui-datatable-tr--clickable',
        ).class
      "
      :style="trPart().style"
      :data-selected="entry.kind === 'row' && isSelected(entry.row) ? '' : undefined"
      :data-row-key="entry.key"
      :data-striped="entry.striped || undefined"
      :id="entry.kind === 'expansion' ? expansionId(entry.row) : undefined"
      :tabindex="entry.kind === 'row' ? rowTabIndex(entry.row) : undefined"
      :aria-selected="entry.kind === 'row' ? ariaSelected(entry.row) : undefined"
      @click="entry.kind === 'row' && onRowClick(entry.row, $event)"
      @focus="entry.kind === 'row' && onRowFocus(entry.row, $event)"
      @keydown="entry.kind === 'row' && onRowKeydown(entry.row, $event)"
    >
      <template v-if="entry.kind === 'row'">
        <td
          :role="roles.cell"
          v-if="selectColumnRendered"
          :class="
            tdPart('ui-datatable-td--select', frozenColumns > 0 && 'ui-datatable-td--frozen').class
          "
          :style="[tdPart().style, utilityFrozenStyle('select')]"
          :data-ui-check-group="selectLabelId"
          v-bind="cellAttrs(entry.row, 0)"
        >
          <Checkbox
            v-if="!single"
            :model-value="isSelected(entry.row)"
            :aria-labelledby="`${selectLabelId} ${rowLabelId(entry.row)}`"
            @update:model-value="() => onToggleSelect(entry.row)"
          />
          <Radio
            v-else
            :value="getRowKey(entry.row)"
            :aria-labelledby="`${selectLabelId} ${rowLabelId(entry.row)}`"
          />
        </td>
        <td
          :role="roles.cell"
          v-if="expansionColumnRendered"
          :class="
            tdPart('ui-datatable-td--expand', frozenColumns > 0 && 'ui-datatable-td--frozen').class
          "
          :style="[tdPart().style, utilityFrozenStyle('expand')]"
          v-bind="cellAttrs(entry.row, selectColumnRendered ? 1 : 0)"
        >
          <DataTableExpandToggle
            :expanded="isExpanded(entry.row)"
            :controls="expansionId(entry.row)"
            :expand-label="messages.dataTable.expandRow"
            :collapse-label="messages.dataTable.collapseRow"
            :chevron="expandChevronPart"
            @toggle="onToggleExpand(entry.row)"
          />
        </td>
        <td
          :role="col.rowHeader ? 'rowheader' : roles.cell"
          v-for="(col, colIndex) in columns"
          :key="String(col.field)"
          :class="[
            tdPart(
              isFrozenColumn(colIndex) && 'ui-datatable-td--frozen',
              colIndex === frozenColumns - 1 && 'ui-datatable-td--frozen-end',
            ).class,
            columnTd(col, entry.row).class,
          ]"
          :style="[
            tdPart().style,
            columnStyle(col),
            columnFrozenStyle(colIndex),
            columnTd(col, entry.row).style,
          ]"
          :data-label="col.label ?? String(col.field)"
          :data-column-field="String(col.field)"
          :id="colIndex === 0 && selectColumnRendered ? rowLabelId(entry.row) : undefined"
          v-bind="cellAttrs(entry.row, utilityCount + colIndex)"
        >
          <span v-if="expandable && col.expander" class="ui-datatable-cell-expander">
            <DataTableExpandToggle
              :expanded="isExpanded(entry.row)"
              :controls="expansionId(entry.row)"
              :expand-label="messages.dataTable.expandRow"
              :collapse-label="messages.dataTable.collapseRow"
              :chevron="expandChevronPart"
              @toggle="onToggleExpand(entry.row)"
            />
            <span class="ui-datatable-cell-expander-content">
              <component
                :is="col.cellRelay"
                v-if="col.cellRelay"
                :row="entry.row"
                :value="entry.row[col.field]"
              />
              <template v-else>{{ entry.row[col.field] }}</template>
            </span>
          </span>
          <template v-else>
            <component
              :is="col.cellRelay"
              v-if="col.cellRelay"
              :row="entry.row"
              :value="entry.row[col.field]"
            />
            <template v-else>{{ entry.row[col.field] }}</template>
          </template>
        </td>
      </template>
      <td
        :role="roles.cell"
        v-else
        :class="tdPart('ui-datatable-td--expansion').class"
        :style="tdPart().style"
        :colspan="colCount"
      >
        <div :class="expansionRowPart.class" :style="expansionRowPart.style">
          <div :class="expansionContentPart.class" :style="expansionContentPart.style">
            <slot name="expansion" :row="entry.row" />
          </div>
        </div>
      </td>
    </tr>
    <tr
      :role="roles.row"
      v-if="virtualItems.length > 0"
      :class="trPart('ui-datatable-tr--spacer').class"
      :style="[trPart().style, { blockSize: `${bottomSpacerHeight}px` }]"
      aria-hidden="true"
    >
      <td
        :role="roles.cell"
        :colspan="colCount"
        :class="tdPart('ui-datatable-td--spacer').class"
        :style="tdPart().style"
      ></td>
    </tr>
  </tbody>

  <TransitionGroup
    v-else
    ref="rowsGroup"
    tag="tbody"
    :role="roles.group"
    v-bind="rowsTransition"
    :class="tbodyPart.class"
    :style="tbodyPart.style"
    :data-motion="rowCss && rowMotionReady ? undefined : 'off'"
    @before-enter="beforeEnterHook"
    @after-enter="afterEnterHook"
    @before-leave="beforeLeaveHook"
  >
    <tr
      :role="roles.row"
      v-for="entry in tableRowEntries"
      :key="entry.key"
      :class="
        trPart(
          entry.kind === 'expansion' && 'ui-datatable-tr--expansion',
          selectableRows && entry.kind === 'row' && 'ui-datatable-tr--clickable',
        ).class
      "
      :style="trPart().style"
      :data-selected="entry.kind === 'row' && isSelected(entry.row) ? '' : undefined"
      :data-row-key="entry.key"
      :data-striped="entry.striped || undefined"
      :id="entry.kind === 'expansion' ? expansionId(entry.row) : undefined"
      :tabindex="entry.kind === 'row' ? rowTabIndex(entry.row) : undefined"
      :aria-selected="entry.kind === 'row' ? ariaSelected(entry.row) : undefined"
      @click="entry.kind === 'row' && onRowClick(entry.row, $event)"
      @focus="entry.kind === 'row' && onRowFocus(entry.row, $event)"
      @keydown="entry.kind === 'row' && onRowKeydown(entry.row, $event)"
    >
      <template v-if="entry.kind === 'row'">
        <td
          :role="roles.cell"
          v-if="selectColumnRendered"
          :class="
            tdPart('ui-datatable-td--select', frozenColumns > 0 && 'ui-datatable-td--frozen').class
          "
          :style="[tdPart().style, utilityFrozenStyle('select')]"
          :data-ui-check-group="selectLabelId"
          v-bind="cellAttrs(entry.row, 0)"
        >
          <Checkbox
            v-if="!single"
            :model-value="isSelected(entry.row)"
            :aria-labelledby="`${selectLabelId} ${rowLabelId(entry.row)}`"
            @update:model-value="() => onToggleSelect(entry.row)"
          />
          <Radio
            v-else
            :value="getRowKey(entry.row)"
            :aria-labelledby="`${selectLabelId} ${rowLabelId(entry.row)}`"
          />
        </td>
        <td
          :role="roles.cell"
          v-if="expansionColumnRendered"
          :class="
            tdPart('ui-datatable-td--expand', frozenColumns > 0 && 'ui-datatable-td--frozen').class
          "
          :style="[tdPart().style, utilityFrozenStyle('expand')]"
          v-bind="cellAttrs(entry.row, selectColumnRendered ? 1 : 0)"
        >
          <DataTableExpandToggle
            :expanded="isExpanded(entry.row)"
            :controls="expansionId(entry.row)"
            :expand-label="messages.dataTable.expandRow"
            :collapse-label="messages.dataTable.collapseRow"
            :chevron="expandChevronPart"
            @toggle="onToggleExpand(entry.row)"
          />
        </td>
        <td
          :role="col.rowHeader ? 'rowheader' : roles.cell"
          v-for="(col, colIndex) in columns"
          :key="String(col.field)"
          :class="[
            tdPart(
              isFrozenColumn(colIndex) && 'ui-datatable-td--frozen',
              colIndex === frozenColumns - 1 && 'ui-datatable-td--frozen-end',
            ).class,
            columnTd(col, entry.row).class,
          ]"
          :style="[
            tdPart().style,
            columnStyle(col),
            columnFrozenStyle(colIndex),
            columnTd(col, entry.row).style,
          ]"
          :data-label="col.label ?? String(col.field)"
          :data-column-field="String(col.field)"
          :id="colIndex === 0 && selectColumnRendered ? rowLabelId(entry.row) : undefined"
          v-bind="cellAttrs(entry.row, utilityCount + colIndex)"
        >
          <span v-if="expandable && col.expander" class="ui-datatable-cell-expander">
            <DataTableExpandToggle
              :expanded="isExpanded(entry.row)"
              :controls="expansionId(entry.row)"
              :expand-label="messages.dataTable.expandRow"
              :collapse-label="messages.dataTable.collapseRow"
              :chevron="expandChevronPart"
              @toggle="onToggleExpand(entry.row)"
            />
            <span class="ui-datatable-cell-expander-content">
              <component
                :is="col.cellRelay"
                v-if="col.cellRelay"
                :row="entry.row"
                :value="entry.row[col.field]"
              />
              <template v-else>{{ entry.row[col.field] }}</template>
            </span>
          </span>
          <template v-else>
            <component
              :is="col.cellRelay"
              v-if="col.cellRelay"
              :row="entry.row"
              :value="entry.row[col.field]"
            />
            <template v-else>{{ entry.row[col.field] }}</template>
          </template>
        </td>
      </template>
      <td
        :role="roles.cell"
        v-else
        :class="tdPart('ui-datatable-td--expansion').class"
        :style="tdPart().style"
        :colspan="colCount"
      >
        <div :class="expansionRowPart.class" :style="expansionRowPart.style">
          <div :class="expansionContentPart.class" :style="expansionContentPart.style">
            <slot name="expansion" :row="entry.row" />
          </div>
        </div>
      </td>
    </tr>
  </TransitionGroup>
</template>

<!-- Internal: shared by DataTable's single and split table layouts. -->
<script setup lang="ts" generic="T extends Record<string, any>">
import Checkbox from '../Checkbox/Checkbox.vue'
import DataTableExpandToggle from './DataTableExpandToggle.vue'
import Radio from '../Radio/Radio.vue'
import type { RegisteredColumn } from '../../composables/useDataTableContext'
import { computed, nextTick, onMounted, TransitionGroup, useTemplateRef, watch } from 'vue'
import { watchRendered } from '../../composables/watchRendered'
import { prefersReducedMotion } from '../../composables/dom'
import type { ComponentPublicInstance } from 'vue'
import type { VirtualRow } from '../../composables/useVirtualizer'
import { useMessages, dataTableMessages } from '../../messages'
import { useClassMerge, resolveUiPart } from '../../classes'
import type { UiPartValue } from '../../classes'

export interface TableRowEntry<T> {
  kind: 'row' | 'expansion'
  row: T
  key: string
  striped: boolean
}

// Bar lengths in em, by row and column: they size the columns as text would (a percentage of a
// column sized by its header alone left the table squeezed), and read as rows rather than a grid.
const PLACEHOLDER_WIDTHS = [6, 4.5, 7, 5]
const NO_PART = { class: undefined, style: undefined }

const props = defineProps<{
  colCount: number
  columns: RegisteredColumn<T>[]
  /** Rows are on their way and there are none to show yet. */
  loading: boolean
  /** A `#loading` slot replaces the placeholder rows. */
  customLoading: boolean
  /** How many placeholder rows: the page size, enough to fill a `scrollHeight`, or 5. */
  loadingRows: number
  isEmpty: boolean
  virtualizeActive: boolean
  tableRowEntries: TableRowEntry<T>[]
  virtualItems: VirtualRow[]
  topSpacerHeight: number
  bottomSpacerHeight: number
  measureRow: {
    (index: number, el: HTMLElement | null): void
    (index: number): (el: Element | ComponentPublicInstance | null) => void
  }
  selectColumnRendered: boolean
  expansionColumnRendered: boolean
  /** Rows expand: the toggle is in its own column, or starts an `expander` column's cells. */
  expandable: boolean
  selectableRows: boolean
  frozenColumns: number
  single: boolean
  isFrozenColumn: (colIndex: number) => boolean
  columnFrozenStyle: (colIndex: number) => Record<string, string> | undefined
  utilityFrozenStyle: (kind: 'select' | 'expand') => Record<string, string> | undefined
  columnStyle: (col: RegisteredColumn<T>) => Record<string, string> | undefined
  isSelected: (row: T) => boolean
  getRowKey: (row: T) => string | number
  isExpanded: (row: T) => boolean
  selectable: boolean
  /** Selectable or cell navigation: cells are grid cells. */
  grid: boolean
  /** Cell navigation's `data-cell` and roving `tabindex` for a body cell, by its place in the row. */
  cellAttrs: (row: T, index: number) => Record<string, number> | undefined
  /** Cell navigation: puts the Tab stop on a drawn cell after each render. */
  placeStop: () => void
  rowTabIndex: (row: T) => number | undefined
  onRowFocus: (row: T, event: FocusEvent) => void
  onRowKeydown: (row: T, event: KeyboardEvent) => void
  expansionId: (row: T) => string
  rowLabelId: (row: T) => string
  selectLabelId: string
  onToggleSelect: (row: T) => void
  onToggleExpand: (row: T) => void
  onRowClick: (row: T, event: MouseEvent) => void
  motion: boolean
  /** False until the first measurement render has passed; row move stays off. */
  rowMotionReady: boolean
  /** Your rows' motion (the motion system's TransitionGroup props), or none: the built-in CSS. */
  rowTransition?: Record<string, unknown>
  /** scrollHeight layout: head and body are separate tables joined by ARIA roles. */
  split: boolean
  ui?: Partial<{
    tbody: UiPartValue
    tr: UiPartValue
    td: UiPartValue
    expansionRow: UiPartValue
    expansionContent: UiPartValue
    expandChevron: UiPartValue
  }>
}>()

// Runs after this body's own renders: the table's watchers can run before rows it queued draw.
onMounted(() => props.placeStop())
watchRendered(
  () => [props.columns, props.tableRowEntries, props.virtualItems, props.colCount],
  () => props.placeStop(),
  { flush: 'post' },
)

// Cells before the first column's: the select and expand columns.
const utilityCount = computed(
  () => Number(props.selectColumnRendered) + Number(props.expansionColumnRendered),
)

// The rendered window's entries, read like the full list's.
const virtualEntries = computed(() =>
  props.virtualItems.map((item) => props.tableRowEntries[item.index]!),
)

// In the split layout the tables are presentational and these roles rebuild one table.
// The scroll strip is the rowgroup, since a table can't hold a focusable div. Selectable, it's a grid.
const roles = computed(() =>
  props.split
    ? { group: 'presentation', row: 'row', cell: props.grid ? 'gridcell' : 'cell' }
    : { group: undefined, row: undefined, cell: undefined },
)

const cx = useClassMerge()
const tbodyPart = computed(() => resolveUiPart(cx, props.ui?.tbody, 'ui-datatable-tbody'))
// A Column's own `ui.td`, which may read the row.
function columnTd(col: RegisteredColumn<T>, row: T) {
  const value = col.ui?.td
  if (value === undefined) return NO_PART
  return resolveUiPart(cx, typeof value === 'function' ? value(row) : value)
}
function trPart(...extra: (string | false | undefined)[]) {
  return resolveUiPart(cx, props.ui?.tr, 'ui-datatable-tr', ...extra)
}
function tdPart(...extra: (string | false | undefined)[]) {
  return resolveUiPart(cx, props.ui?.td, 'ui-datatable-td', ...extra)
}
const expansionRowPart = computed(() =>
  resolveUiPart(cx, props.ui?.expansionRow, 'ui-datatable-expansion-rows'),
)
const expandChevronPart = computed(() =>
  resolveUiPart(cx, props.ui?.expandChevron, 'ui-datatable-expand-chevron'),
)
const expansionContentPart = computed(() =>
  resolveUiPart(cx, props.ui?.expansionContent, 'ui-datatable-expansion-inner'),
)

defineSlots<{
  loading(): any
  empty(): any
  expansion(props: { row: T }): any
}>()

const messages = useMessages({ dataTable: dataTableMessages })

function ariaSelected(row: T): 'true' | 'false' | undefined {
  if (!props.selectable) return undefined
  return props.isSelected(row) ? 'true' : 'false'
}

// Move FLIP and leave transitions force a layout per row, so above this many rows they snap.
const ROW_MOTION_LIMIT = 150
const rowMotionFits = computed<{ count: number; fits: boolean }>((previous) => {
  const count = props.tableRowEntries.length
  return {
    count,
    fits: count <= ROW_MOTION_LIMIT && (previous?.count ?? 0) <= ROW_MOTION_LIMIT,
  }
})
const rowCss = computed(() => props.motion && rowMotionFits.value.fits)
// A change that keeps no row (a page change, new data) shows at once: every row fading in flashes.
const rowSwap = computed<{ keys: Set<string>; swap: boolean }>((previous) => {
  const keys = new Set(props.tableRowEntries.map((entry) => entry.key))
  const kept = previous ? [...keys].some((key) => previous.keys.has(key)) : true
  return { keys, swap: !kept && (previous?.keys.size ?? 0) > 0 }
})
const rowFade = computed(() => rowCss.value && !rowSwap.value.swap)

// Rows coming and going slide the rest; the table's box eases its height with them, on their
// timing. Otherwise a group folding left its rows hanging past a box that had already shrunk
// (clipped), and one unfolding opened an empty band under rows still sliding down. A swap snaps.
const rowsGroup = useTemplateRef<ComponentPublicInstance>('rowsGroup')
let heightRun: Animation | undefined
watch(
  () => props.tableRowEntries,
  () => {
    // The scroll strip: it clips the rows (the table's box follows its height).
    const table = (rowsGroup.value?.$el as HTMLElement | undefined)?.closest<HTMLElement>(
      '.ui-datatable-scroll-x',
    )
    if (!table || !rowFade.value || prefersReducedMotion()) return
    // Where it shows now, mid-ease included.
    const from = table.getBoundingClientRect().height
    void nextTick(() => {
      heightRun?.cancel()
      heightRun = undefined
      const to = table.getBoundingClientRect().height
      if (Math.abs(to - from) < 0.5) return
      // The rows' own move timing, read off the same tokens.
      const style = getComputedStyle(table)
      const raw = style.getPropertyValue('--ui-duration-enter').trim()
      const duration = raw.endsWith('ms') ? Number.parseFloat(raw) : Number.parseFloat(raw) * 1000
      if (!(duration > 0)) return
      heightRun = table.animate([{ blockSize: `${from}px` }, { blockSize: `${to}px` }], {
        duration,
        easing: style.getPropertyValue('--ui-ease-in-out').trim() || 'ease-in-out',
      })
    })
  },
  { flush: 'pre' },
)

// Yours plays through the motion system, the built-in look through CSS; past the limit, neither.
// On a swap your old rows go at once, as they'd leave in the table's flow and stack above the new
// page; the new rows still come in your way.
const leaveAtOnce = (_el: Element, done: () => void) => done()
const rowsTransition = computed(() =>
  props.rowTransition && rowMotionFits.value.fits
    ? rowSwap.value.swap
      ? { ...props.rowTransition, onLeave: leaveAtOnce }
      : props.rowTransition
    : { name: 'ui-datatable-row', css: rowFade.value },
)

// A px max-block-size, not 0fr/1fr rows: fr interpolates unevenly and reads as a stall.
function beforeEnterHook(el: Element) {
  if (!rowFade.value) return
  const wrap = (el as HTMLElement).querySelector<HTMLElement>('.ui-datatable-expansion-rows')
  if (!wrap) return
  wrap.style.maxBlockSize = '0px'
  requestAnimationFrame(() => {
    wrap.style.maxBlockSize = `${wrap.scrollHeight}px`
  })
}
// Released once open, so rows that grow later (async content) aren't clipped.
function afterEnterHook(el: Element) {
  const wrap = (el as HTMLElement).querySelector<HTMLElement>('.ui-datatable-expansion-rows')
  if (wrap) wrap.style.maxBlockSize = ''
}
function beforeLeaveHook(el: Element) {
  if (!rowFade.value) return
  const wrap = (el as HTMLElement).querySelector<HTMLElement>('.ui-datatable-expansion-rows')
  if (!wrap) return
  wrap.style.maxBlockSize = `${wrap.scrollHeight}px`
  void wrap.offsetHeight // force a reflow so the browser registers the starting value
  requestAnimationFrame(() => {
    wrap.style.maxBlockSize = '0px'
  })
}
</script>
