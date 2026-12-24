<template>
  <Teleport v-if="panelMounted" :to="teleportTo">
    <BaseTransition v-bind="transitionProps({ name: 'ui-select', appear: true }, panelTransition)">
      <div
        v-if="(forceMount || open) && panelReady"
        v-show="open"
        ref="positioner"
        :class="panelParts.positioner.class"
        :style="[shownStyle, { zIndex: zIndex() }, panelParts.positioner.style]"
        :data-ui-theme="themeScope"
        :data-state="isClosing ? 'closing' : 'open'"
        :data-side="resolvedSide()"
        :data-align="resolvedAlign()"
      >
        <div
          ref="panel"
          data-ui-presence
          :class="panelParts.panel.class"
          :style="[
            { transformOrigin },
            panelMaxHeightStyle,
            panelWidthStyle(panelWidth),
            panelParts.panel.style,
          ]"
          v-bind="panelAttrs"
        >
          <div
            v-if="$slots.header"
            :class="panelParts.header.class"
            :style="panelParts.header.style"
          >
            <slot name="header" :count="filteredItems.length" :total="total" />
          </div>
          <div
            v-if="filter !== undefined || $slots.filter"
            :class="panelParts.filter.class"
            :style="panelParts.filter.style"
          >
            <slot name="filter" :query="query" :on-keydown="onFilterKeydown">
              <FilterInput
                ref="filterInputRef"
                autocapitalize="off"
                autocorrect="off"
                spellcheck="false"
                enterkeyhint="enter"
                v-model="query"
                :placeholder="searchText"
                size="sm"
                :aria-label="searchText"
                role="combobox"
                aria-autocomplete="list"
                :aria-expanded="open"
                :aria-controls="listboxId"
                @keydown="onFilterKeydown"
              >
                <template #start>
                  <slot name="filter-icon">
                    <svg
                      :class="panelParts.filterIcon.class"
                      :style="panelParts.filterIcon.style"
                      viewBox="0 0 16 16"
                      width="14"
                      height="14"
                      fill="none"
                      aria-hidden="true"
                    >
                      <circle cx="7" cy="7" r="4.5" stroke="currentColor" stroke-width="1.5" />
                      <path
                        d="M13 13l-2.5-2.5"
                        stroke="currentColor"
                        stroke-width="1.5"
                        stroke-linecap="round"
                      />
                    </svg>
                  </slot>
                </template>
              </FilterInput>
            </slot>
          </div>
          <!-- v-memo: this component re-renders as the panel is placed; the list only with its own inputs. -->
          <SelectListBody
            ref="listBody"
            v-memo="[
              filteredItems,
              hasGroups && filtered.sections,
              virtualizeConfig,
              effectiveOverscan,
              listUi,
              listboxId,
              multiple,
              loading,
              scrollFade,
              motionOn(),
              emptyText,
              $slots.item,
              $slots.label,
              $slots['group-label'],
              $slots.empty,
              listLabelledBy,
              listLabel,
            ]"
            @keydown="onListKeydown"
            :aria-labelledby="listLabelledBy"
            :aria-label="listLabel"
            :items="filteredItems"
            :get-label="(item: T) => item.label"
            :is-selected="isSelected"
            :highlight="highlight"
            :track-active="!!$slots.item"
            :listbox-id="listboxId"
            :multiple="multiple"
            :loading="loading"
            :empty-text="emptyText"
            :item-size="virtualizeConfig?.itemSize"
            :windowed="!!virtualizeConfig"
            :overscan="effectiveOverscan"
            :scroll-fade="scrollFade"
            :motion="motionOn()"
            :sections="hasGroups ? filtered.sections : undefined"
            :ui="listUi"
            @select="(item: T, index: number) => pick(item, index)"
            @hover="point"
            @reach-end="emit('reach-end')"
          >
            <template v-if="$slots.item" #item="slotProps">
              <slot name="item" v-bind="slotProps" />
            </template>
            <template v-if="$slots.label" #label="slotProps">
              <slot name="label" v-bind="slotProps" />
            </template>
            <template v-if="$slots['group-label']" #group-label="slotProps">
              <slot name="group-label" v-bind="slotProps" />
            </template>
            <template v-if="$slots.empty" #empty>
              <slot name="empty" />
            </template>
          </SelectListBody>
          <div
            v-if="$slots.footer"
            :class="panelParts.footer.class"
            :style="panelParts.footer.style"
          >
            <slot name="footer" />
          </div>
        </div>
      </div>
    </BaseTransition>
  </Teleport>
</template>

<script lang="ts">
import { endFieldScope } from '../../composables/fieldContext'
import { defineAsyncComponent } from 'vue'
import type { SelectGroupData, SelectChoice } from '../internal/SelectListBody.vue'
import type { ScrollAlign } from '../../composables/useVirtualizer'
import type { Placement } from '@floating-ui/dom'
import { lazyComponent } from '../../composables/lazyComponent'
// Shared by every Select in the app, so loaded from module scope: made inside one instance's setup,
// they'd keep that instance (and its page) alive for good.
const loadListBody = () => import('../internal/SelectListBody.vue')
const loadFilterInput = () => import('../Input/Input.vue')
const listBodyPart = () => lazyComponent('SelectListBody', () => defineAsyncComponent(loadListBody))
const filterInputPart = () =>
  lazyComponent('FilterInput', () => defineAsyncComponent(loadFilterInput))

/** @internal Fetches the panel's parts ahead, once for the page, so a first open doesn't wait. */
export function preloadSelectPanel(filter: boolean) {
  if (typeof window === 'undefined') return
  void listBodyPart().load()
  if (filter) void filterInputPart().load()
}

/** @internal What Select reads from its panel. */
export interface SelectPanelExposed {
  panelEl: HTMLElement | null
  positionerEl: HTMLElement | null
  listEl: HTMLElement | null
  highlightEl: HTMLElement | null
  filterInputRef: { el: HTMLElement | null; inputEl: HTMLInputElement | null } | null
  placement: Placement
  positionerStyle: Record<string, string>
  isClosing: boolean
  activeIndex: number
  close: () => void
  cancelClose: () => void
  scrollToIndex: (index: number, align?: ScrollAlign) => void
  onKeydown: (event: KeyboardEvent) => void
}
export type { SelectGroupData }
</script>

<script setup lang="ts" generic="T extends SelectChoice">
import type { Side } from '@floating-ui/dom'
import type { Align } from '../../composables/useFloatingPosition'
import { useModelProp } from '../../composables/useModelProp'
import type { PopoverCloseReason, PopoverOpenChangeDetails } from '../../composables/usePopover'
import type { BeforeClose, SelectMotion } from '../../motion/types'
import { panelWidthStyle } from '../../composables/panelWidth'
import type { PanelWidth } from '../../composables/panelWidth'
import { useActiveDescendant } from '../../composables/useActiveDescendant'
import { BaseTransition, computed, inject, nextTick, useTemplateRef, watch } from 'vue'
import { transitionProps } from '../../motion/transitionProps'
import { useAttrListeners } from '../../composables/forwardedListeners'
import { usePopover } from '../../composables/usePopover'
import { clipUntilPlaced, useSelectPanelMotion } from '../../composables/useSelectPanelMotion'
import { useListbox } from '../../composables/useListbox'
import { isComposing } from '../../composables/useLayerStack'
import { useClassMerge, resolveUiPart } from '../../classes'
import type { UiPartValue } from '../../classes'
import { themeScopeKey, useThemedUi } from '../../theme'
import { useOwnerScope } from '../../composables/ownerScope'
import { useMessages, selectMessages } from '../../messages'
import { normalizeText } from '../../composables/normalizeText'
import { groupSections, holdTicks, isGroup } from '../../composables/selectGroups'

defineOptions({ inheritAttrs: false })

const props = defineProps<{
  items: ReadonlyArray<T | SelectGroupData<T>>
  /** How many options there are, for the header slot. */
  total: number
  isSelected: (item: T) => boolean
  multiple: boolean
  loading: boolean
  virtualize?: boolean | { itemSize?: number; overscan?: number }
  filter?: boolean | ((item: T, query: string) => boolean)
  filterPlaceholder?: string
  side: Side
  align: Align
  sideOffset: number
  alignOffset: number
  closeOnEsc: boolean
  closeOnOutside: boolean
  closeOnHistoryBack: boolean
  beforeClose?: BeforeClose<PopoverCloseReason>
  forceMount: boolean
  teleportTo: string | HTMLElement
  scrollFade: boolean
  maxPanelHeight: number
  panelWidth?: PanelWidth
  motion: SelectMotion
  ui?: Record<string, UiPartValue | undefined>
  listboxId: string
  listLabelledBy?: string
  listLabel?: string
  /** Select's own attrs that belong on the panel: class, style, listeners. */
  attrs: Record<string, unknown>
  trigger: () => HTMLElement | null
  control: () => HTMLElement | null
  /** A letter typed on the closed trigger, searched for once the list is placed. */
  typed: { key: string }
  /** The trigger is a button outside, which can't drive a list: the panel takes focus as it opens. */
  takesFocus: boolean
  open?: boolean
  'onUpdate:open'?: (value: boolean) => void
  query?: string
  'onUpdate:query'?: (value: string) => void
}>()

const emit = defineEmits<{
  'open-change': [value: boolean, details: PopoverOpenChangeDetails]
  pick: [item: T]
  'reach-end': []
  'update:open': [value: boolean]
  'update:query': [value: string]
}>()

const open = useModelProp<boolean>(
  props,
  'open',
  (value) => emit('update:open', value),
  () => false,
)
const query = useModelProp<string>(
  props,
  'query',
  (value) => emit('update:query', value),
  () => '',
)
const motionOn = () => !!props.motion

const messages = useMessages({ select: selectMessages })
const searchText = computed(() => props.filterPlaceholder ?? messages.value.select.search)

const hasGroups = computed(() => props.items.some(isGroup))
function matchesQuery(item: T, q: string): boolean {
  if (props.filter === false || !q) return true
  if (typeof props.filter === 'function') return props.filter(item, q)
  return normalizeText(item.label).includes(normalizeText(q))
}
const filtered = computed(() => {
  const q = query.value.trim()
  return groupSections(props.items, (item) => matchesQuery(item, q))
})
const filteredItems = computed<T[]>(() => filtered.value.items)
// A search that matches nothing says what was searched, as Combobox does.
const emptyText = computed(() => {
  const q = query.value.trim()
  return q && props.items.length
    ? messages.value.select.emptyFor.replace('{query}', q)
    : messages.value.select.empty
})

const triggerEl = computed(() => props.trigger())
const panelAttrs = useAttrListeners(
  () => panelEl.value,
  () => props.attrs,
)
const positionerEl = useTemplateRef<HTMLElement>('positioner')
const panelEl = useTemplateRef<HTMLElement>('panel')
const panelTransition = useSelectPanelMotion({
  name: 'Select',
  key: 'select',
  motion: () => props.motion,
  positioner: () => positionerEl.value,
  panel: () => panelEl.value,
  trigger: () => triggerEl.value,
  placed: () => positionerStyle.value.visibility === 'visible',
})
const filterInputRef = useTemplateRef<{ el: HTMLElement | null; inputEl: HTMLInputElement | null }>(
  'filterInputRef',
)
// Manual shape since TS can't derive InstanceType from generic SFC.
const listBody = useTemplateRef<{
  listEl: HTMLElement | null
  indicatorEl: HTMLElement | null
  scrollToIndex: (index: number, align?: ScrollAlign) => void
}>('listBody')
const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.select,
  () => props.ui,
)
const themeScope = inject(themeScopeKey, undefined)
// A consumer's scoped CSS reaches the teleported panel.
useOwnerScope(
  () => positionerEl.value,
  () => panelEl.value,
  '.ui-select-header,.ui-select-filter,.ui-select-search-icon,.ui-select-body,.ui-select-empty,.ui-select-group,.ui-select-group-label,.ui-select-option,.ui-select-footer',
)

const {
  positionerStyle,
  placement,
  transformOrigin,
  maxHeight,
  isClosing,
  close,
  cancelClose,
  layerIndex,
} = usePopover(open, {
  triggerEl,
  positionerEl,
  side: () => props.side,
  align: () => props.align,
  sideOffset: () => props.sideOffset,
  alignOffset: () => props.alignOffset,
  // Select-specific: match trigger width (Popover/Menu don't use this).
  matchReferenceWidth: true,
  closeOnEsc: () => props.closeOnEsc,
  closeOnOutside: () => props.closeOnOutside,
  closeOnHistoryBack: () => props.closeOnHistoryBack,
  beforeClose: () => props.beforeClose,
  maxHeightCap: () => props.maxPanelHeight,
  tabIntoPanel: () => props.takesFocus,
  onOpenChange: (value, details) => emit('open-change', value, details),
})
const shownStyle = clipUntilPlaced(positionerStyle)

// Same shared-layer-stack stacking as Popover.vue/Dialog.vue - see Popover's own comment.
const zIndex = () => `calc(var(--ui-z-dialog, 50) + ${Math.max(0, layerIndex())})`

function pick(item: T, index: number) {
  if (item.disabled) return
  holdTicks(props.listboxId, index)
  emit('pick', item)
  // Single-select commits and closes; multi-select stays open (same "keepOpen" as Menu).
  if (!props.multiple) close()
}

const {
  activeIndex,
  activeId,
  onKeydown: listboxKeydown,
  setActive,
  point,
} = useListbox<T>({
  items: () => filteredItems.value,
  getLabel: (item) => item.label,
  isDisabled: (item) => !!item.disabled,
  onSelect: (item, index) => pick(item, index),
  onActiveChange: (index) => listBody.value?.scrollToIndex(index),
  listboxId: props.listboxId,
})

// Held in a stable object, with the active id written to the element: a highlight move re-renders nothing here.
const highlight = { current: activeIndex }
// The list and the filter field load apart; opened before they have, the panel waits and comes in
// with them.
const selectListBody = listBodyPart()
const filterInput = filterInputPart()
const SelectListBody = selectListBody.component
// The filter field is part of the select, not the Field's control.
endFieldScope()
const FilterInput = filterInput.component
const hasFilter = () => props.filter !== undefined
void selectListBody.load()
if (hasFilter()) void filterInput.load()
const panelReady = computed(
  () => selectListBody.ready.value && (!hasFilter() || filterInput.ready.value),
)
// The Teleport and Transition wait for the first open: set up from a hover, it renders nothing yet.
let everShown = false
const panelMounted = computed(() => (everShown ||= open.value || props.forceMount))
// One object while its parts stay the same: the list is only handed a new one when they change.
const listUi = computed(() => {
  const ui = themedUi()
  return {
    list: ui?.list,
    option: ui?.option,
    empty: ui?.empty,
    group: ui?.group,
    groupLabel: ui?.groupLabel,
    optionLabel: ui?.optionLabel,
  }
})

// Keys on the open trigger. Space picks the active row: the trigger isn't a text field.
function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') return
  if (event.key === ' ') {
    event.preventDefault()
    const item = filteredItems.value[activeIndex.value]
    if (item) pick(item, activeIndex.value)
    return
  }
  listboxKeydown(event)
}
// Focus is on the list itself only when the trigger is a button outside.
function onListKeydown(event: KeyboardEvent) {
  if (props.takesFocus && event.target === event.currentTarget) onKeydown(event)
}
// Where focus goes as it opens: the search box, or with a button outside, the list.
function takeFocus() {
  const input = filterInputRef.value?.inputEl
  if (props.filter || (props.takesFocus && input)) input?.focus()
  // A field of your own in the panel may have it already.
  if (props.takesFocus && !panelEl.value?.contains(document.activeElement))
    listBody.value?.listEl?.focus({ preventScroll: true })
}
// Filter input owns focus while typing — Space must type a literal space, so only
// forward the navigation/commit keys onto the same listbox logic the trigger uses.
function onFilterKeydown(event: KeyboardEvent) {
  // Keys that pick or end an IME composition belong to the input method.
  if (isComposing(event)) return
  switch (event.key) {
    case 'ArrowDown':
    case 'ArrowUp':
    case 'Home':
    case 'End':
    case 'Enter':
      listboxKeydown(event)
      return
    case 'Escape':
      event.preventDefault()
      close()
      props.control()?.focus()
      return
    default:
      return
  }
}

function computeInitialActive(): number {
  const list = filteredItems.value
  if (list.length === 0) return -1
  const selectedIndex = list.findIndex((item) => props.isSelected(item))
  return selectedIndex >= 0 ? selectedIndex : 0
}

useActiveDescendant(
  () => (props.takesFocus ? listBody.value?.listEl : props.control()),
  () => (open.value && !props.filter ? activeId.value : undefined),
)
useActiveDescendant(
  () => filterInputRef.value?.inputEl,
  () => (open.value ? activeId.value : undefined),
)
// Gate on visibility:hidden resolution (floating-ui's async computePosition).
watch(
  () => open.value && positionerStyle.value.visibility === 'visible',
  (ready) => {
    if (!ready) return
    nextTick(() => {
      const initial = computeInitialActive()
      setActive(initial)
      // A list mounted by this open starts at its top: the first option needs no scroll.
      if (initial > 0 || (initial === 0 && props.forceMount))
        listBody.value?.scrollToIndex(initial, 'center')
      const typed = props.typed.key
      if (typed) {
        // From nothing picked, the search starts at the first option, not after it.
        if (!filteredItems.value.some((item) => props.isSelected(item))) point(-1)
        listboxKeydown(new KeyboardEvent('keydown', { key: typed }))
        props.typed.key = ''
      }
      takeFocus()
    })
  },
)
// Reopening starts unfiltered — a stale query silently hiding items would be confusing.
watch(open, (isOpen) => {
  if (!isOpen) query.value = ''
})
// Moved to another button without closing: it starts over, for that button's value.
watch(triggerEl, () => {
  if (!open.value || !props.takesFocus) return
  query.value = ''
  nextTick(() => setActive(computeInitialActive()))
})
// Keep activeIndex valid (and pointed at something sensible) as filtering reshapes the list.
watch(filteredItems, () => {
  if (open.value) setActive(computeInitialActive())
})

const AUTO_VIRTUALIZE_THRESHOLD = 100
const DEFAULT_OVERSCAN = 8
const virtualizeConfig = computed<{ itemSize?: number; overscan?: number } | null>(() => {
  // Group labels make rows uneven, so a grouped list always renders whole.
  if (props.virtualize === false || hasGroups.value) return null
  if (props.virtualize === true) return {}
  if (props.virtualize && typeof props.virtualize === 'object') return props.virtualize
  return filteredItems.value.length > AUTO_VIRTUALIZE_THRESHOLD ? {} : null
})
// Non-virtualized mode: overscan large enough that nothing clips (one code path).
const effectiveOverscan = computed(() =>
  virtualizeConfig.value
    ? (virtualizeConfig.value.overscan ?? DEFAULT_OVERSCAN)
    : filteredItems.value.length,
)

// Capped from its first layout: before it's placed, a long list would lay out at its full height.
const panelMaxHeightStyle = computed(() => ({
  maxHeight: `${maxHeight.value ?? props.maxPanelHeight}px`,
}))

const panelParts = computed(() => {
  const ui = themedUi()
  return {
    positioner: resolveUiPart(cx, ui?.positioner, 'ui-select-positioner'),
    panel: resolveUiPart(cx, ui?.panel, 'ui-select-panel'),
    header: resolveUiPart(cx, ui?.header, 'ui-select-header'),
    filter: resolveUiPart(cx, ui?.filter, 'ui-select-filter'),
    footer: resolveUiPart(cx, ui?.footer, 'ui-select-footer'),
    filterIcon: resolveUiPart(cx, ui?.filterIcon, 'ui-select-search-icon'),
  }
})

const resolvedSide = () => placement.value.split('-')[0] as Side
const resolvedAlign = (): Align => {
  const align = placement.value.split('-')[1]
  return align === 'start' || align === 'end' ? align : 'center'
}

defineExpose({
  panelEl,
  positionerEl,
  get listEl() {
    return listBody.value?.listEl ?? null
  },
  get highlightEl() {
    return listBody.value?.indicatorEl ?? null
  },
  filterInputRef,
  placement,
  positionerStyle,
  isClosing,
  activeIndex,
  close,
  cancelClose,
  scrollToIndex: (index: number, align?: ScrollAlign) =>
    listBody.value?.scrollToIndex(index, align),
  onKeydown,
})
</script>
