<template>
  <Teleport v-if="panelMounted()" :to="given.teleportTo ?? 'body'">
    <BaseTransition v-bind="transitionProps({ name: 'ui-select', appear: true }, panelTransition)">
      <div
        v-if="(given.forceMount || open) && selectListBody.ready.value"
        v-show="open"
        ref="positioner"
        :class="uiParts().positioner.class"
        :style="[shownStyle, { zIndex: zIndex() }, uiParts().positioner.style]"
        :data-ui-theme="themeScope"
        :data-state="isClosing ? 'closing' : 'open'"
        :data-side="resolvedSide()"
        :data-align="resolvedAlign()"
      >
        <div
          ref="panel"
          data-ui-presence
          :class="uiParts().panel.class"
          :style="[
            { transformOrigin },
            panelMaxHeightStyle(),
            panelWidthStyle(given.panelWidth),
            uiParts().panel.style,
          ]"
          v-bind="panelAttrs"
        >
          <div v-if="$slots.header" :class="uiParts().header.class" :style="uiParts().header.style">
            <slot name="header" :count="filteredItems.length" :total="field.options.value.length" />
          </div>
          <!-- v-memo: this component re-renders as you type and as the panel is placed; the list only with
               its own inputs. Your slots by Combobox's own object: the ones handed on are new each render. -->
          <SelectListBody
            ref="listBody"
            v-memo="[
              listItems,
              listSections,
              virtualizeConfig,
              effectiveOverscan,
              listUi,
              given.multiple,
              given.loading,
              given.scrollFade,
              !!given.motion,
              emptyText(),
              slots.item,
              slots.label,
              slots.create,
              showCreateRow,
              slots['group-label'],
              slots.empty,
              field.labelledBy(),
              field.label(),
            ]"
            :aria-labelledby="field.labelledBy()"
            :aria-label="field.label()"
            :items="listItems"
            :get-label="(item: T) => item.label"
            :is-selected="isSelected"
            :highlight="highlight"
            :track-active="!!($slots.item || $slots.create)"
            :listbox-id="field.listboxId"
            :multiple="given.multiple ?? false"
            :loading="given.loading ?? false"
            :empty-text="emptyText()"
            :item-size="virtualizeConfig?.itemSize"
            :windowed="!!virtualizeConfig"
            :overscan="effectiveOverscan"
            :scroll-fade="given.scrollFade"
            :motion="!!given.motion"
            :sections="listSections"
            :ui="listUi"
            @select="(item: T, index: number) => pick(item, index)"
            @hover="point"
            @reach-end="field.reachEnd()"
          >
            <!-- Passed only when a row needs it: without it the list draws its lean default rows. -->
            <template v-if="$slots.item || $slots.create || showCreateRow" #item="slotProps">
              <slot
                v-if="isCreateRow(slotProps.item)"
                name="create"
                :query="trimmed"
                :active="slotProps.active"
              >
                <svg
                  :class="uiParts().createIcon.class"
                  :style="uiParts().createIcon.style"
                  viewBox="0 0 16 16"
                  width="14"
                  height="14"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M8 3.5v9M3.5 8h9"
                    stroke="currentColor"
                    stroke-width="1.5"
                    stroke-linecap="round"
                  />
                </svg>
                <span class="ui-select-option-label">{{ createLabel() }}</span>
              </slot>
              <!-- No `#item` slot: this renders nothing, and the list draws its own row. -->
              <slot v-else-if="$slots.item" name="item" v-bind="slotProps" :query="trimmed" />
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
          <div v-if="$slots.footer" :class="uiParts().footer.class" :style="uiParts().footer.style">
            <slot name="footer" />
          </div>
        </div>
      </div>
    </BaseTransition>
  </Teleport>
</template>

<script lang="ts">
import { defineAsyncComponent } from 'vue'
import type { ComputedRef, Ref } from 'vue'
import type { Placement, Side } from '@floating-ui/dom'
import type { Align } from '../../composables/useFloatingPosition'
import type { PanelWidth } from '../../composables/panelWidth'
import type { PopoverCloseReason, PopoverOpenChangeDetails } from '../../composables/usePopover'
import type { BeforeClose, ComboboxMotion } from '../../motion/types'
import type { UiPartValue } from '../../classes'
import type { ScrollAlign } from '../../composables/useVirtualizer'
import type { SelectVirtualizeConfig } from '../Select/Select.vue'
import type {
  SelectChoice,
  SelectGroupData,
  SelectGroupSlotData,
  SelectListSection,
} from '../internal/SelectListBody.vue'
import { lazyComponent } from '../../composables/lazyComponent'
import { plainPart } from '../../classes'
// Shared by every Combobox in the app, so loaded from module scope: made inside one instance's setup,
// it'd keep that instance (and its page) alive for good.
const loadListBody = () => import('../internal/SelectListBody.vue')
const listBodyPart = () => lazyComponent('SelectListBody', () => defineAsyncComponent(loadListBody))

/** @internal Fetches the list ahead, once for the page, so a first open doesn't wait. */
export function preloadComboboxPanel() {
  if (typeof window !== 'undefined') void listBodyPart().load()
}

/** @internal What the panel reads of its Combobox: one object for life, so a render hands it nothing new. */
export interface ComboboxPanelField<T extends SelectChoice> {
  /** Combobox's own props, reactive. */
  props: {
    items: ReadonlyArray<T | SelectGroupData<T>>
    multiple?: boolean
    loading?: boolean
    virtualize?: boolean | SelectVirtualizeConfig
    filter?: boolean | ((item: T, query: string) => boolean)
    allowCustom?: boolean
    createOption?: boolean
    side: Side
    align: Align
    sideOffset: number
    alignOffset: number
    closeOnEsc: boolean
    closeOnOutside: boolean
    closeOnHistoryBack?: boolean
    beforeClose?: BeforeClose<PopoverCloseReason>
    forceMount?: boolean
    teleportTo?: string | HTMLElement
    scrollFade?: boolean
    maxPanelHeight: number
    panelWidth?: PanelWidth
    motion?: ComboboxMotion
    ui?: Record<string, UiPartValue | undefined>
  }
  attrs: Record<string, unknown>
  /** Your slots as given: the ones handed on are new functions each render. */
  slots: Readonly<Record<string, unknown>>
  open: Ref<boolean>
  query: Ref<string>
  /** Typed in, not only holding the chosen label. */
  queryDirty: Ref<boolean>
  model: Ref<string | number | (string | number)[] | null>
  options: ComputedRef<T[]>
  listboxId: string
  trigger: () => HTMLElement | null
  input: () => HTMLInputElement | null
  labelledBy: () => string | undefined
  label: () => string | undefined
  isSelected: (item: T) => boolean
  select: (item: T) => void
  commitCustom: (reason: 'option' | 'enter' | 'tab') => void
  openChange: (value: boolean, details: PopoverOpenChangeDetails) => void
  reachEnd: () => void
}

/** @internal What Combobox reads from its panel. */
export interface ComboboxPanelExposed {
  panelEl: HTMLElement | null
  positionerEl: HTMLElement | null
  listEl: HTMLElement | null
  highlightEl: HTMLElement | null
  placement: Placement
  positionerStyle: Record<string, string>
  isClosing: boolean
  activeIndex: number
  close: () => void
  cancelClose: () => void
  scrollToIndex: (index: number, align?: ScrollAlign) => void
  onKeydown: (event: KeyboardEvent) => void
  onTab: () => void
}

const CREATE_ROW = Symbol('combobox-create-row')
const PLAIN = { createIcon: plainPart('ui-combobox-create-icon') }
</script>

<script setup lang="ts" generic="T extends SelectChoice">
import { BaseTransition, computed, inject, nextTick, useTemplateRef, watch } from 'vue'
import { withProviderDefaults } from '../../config'
import { perRender } from '../../composables/perRender'
import { panelWidthStyle } from '../../composables/panelWidth'
import { useActiveDescendant } from '../../composables/useActiveDescendant'
import { transitionProps } from '../../motion/transitionProps'
import { useAttrListeners } from '../../composables/forwardedListeners'
import { usePopover } from '../../composables/usePopover'
import { clipUntilPlaced, useSelectPanelMotion } from '../../composables/useSelectPanelMotion'
import { useListbox } from '../../composables/useListbox'
import { useClassMerge, resolveUiPart } from '../../classes'
import { themeScopeKey, useThemedUi } from '../../theme'
import { useOwnerScope } from '../../composables/ownerScope'
import { useMessages, comboboxMessages } from '../../messages'
import { normalizeText } from '../../composables/normalizeText'
import { groupSections, holdTicks, isGroup } from '../../composables/selectGroups'

defineOptions({ inheritAttrs: false })

const props = defineProps<{ field: ComboboxPanelField<T> }>()
defineSlots<{
  header(props: { count: number; total: number }): unknown
  item(props: {
    item: T
    index: number
    active: boolean
    selected: boolean
    query: string
    group?: SelectGroupSlotData<T>
  }): unknown
  label(props: { item: T }): unknown
  'group-label'(props: { group: SelectGroupSlotData<T>; items: T[] }): unknown
  create(props: { query: string; active: boolean }): unknown
  empty(): unknown
  footer(): unknown
}>()

const field = props.field
const given = withProviderDefaults(field.props, { motion: true })
const { open, query, queryDirty, model, slots } = field

const messages = useMessages({ combobox: comboboxMessages })

const hasGroups = computed(() => given.items.some(isGroup))
function matcher(): (item: T) => boolean {
  const q = query.value.trim()
  if (given.filter === false || !queryDirty.value || !q) return () => true
  const filter = given.filter
  if (typeof filter === 'function') return (item) => filter(item, q)
  const nq = normalizeText(q)
  return (item) => normalizeText(item.label).includes(nq)
}
const filtered = computed(() => groupSections(given.items, matcher()))
const filteredItems = computed<T[]>(() => filtered.value.items)

function isCreateRow(item: T): boolean {
  return (item as { [CREATE_ROW]?: true })[CREATE_ROW] === true
}
const trimmed = computed(() => query.value.trim())
// Nothing matches what you typed: it says what, as a search does.
const emptyText = () =>
  queryDirty.value && trimmed.value
    ? messages.value.combobox.emptyFor.replace('{query}', trimmed.value)
    : messages.value.combobox.empty
const showCreateRow = computed(() => {
  if (!given.allowCustom || !given.createOption || !queryDirty.value || given.loading) return false
  const raw = trimmed.value
  if (!raw) return false
  const nq = normalizeText(raw)
  if (field.options.value.some((item) => normalizeText(item.label) === nq)) return false
  if (given.multiple) return !(Array.isArray(model.value) && model.value.includes(raw))
  return model.value !== raw
})
const listItems = computed<T[]>(() =>
  showCreateRow.value
    ? [
        ...filteredItems.value,
        {
          label: trimmed.value,
          value: trimmed.value,
          [CREATE_ROW]: true,
        } as unknown as T,
      ]
    : filteredItems.value,
)
// Grouped lists render by section; the Create row is a last section of its own, outside any group.
const listSections = computed<SelectListSection<T>[] | undefined>(() => {
  if (!hasGroups.value) return undefined
  const sections = [...filtered.value.sections]
  const end = filteredItems.value.length
  if (showCreateRow.value) sections.push({ start: end, end: end + 1 })
  return sections
})
const createLabel = () => messages.value.combobox.create.replace('{query}', trimmed.value)

// The input takes id, aria-* and data-*; the panel gets the rest rather than a second id or label.
const isTriggerAttr = (key: string) =>
  key === 'id' || key.startsWith('aria-') || key.startsWith('data-')
const ownAttrs = computed(() =>
  Object.fromEntries(
    Object.entries(field.attrs).filter(
      ([key]) => !isTriggerAttr(key) && key !== 'required' && key !== 'form',
    ),
  ),
)
const panelAttrs = useAttrListeners(
  () => panelEl.value,
  () => ownAttrs.value,
)
const triggerEl = computed(() => field.trigger())
const positionerEl = useTemplateRef<HTMLElement>('positioner')
const panelEl = useTemplateRef<HTMLElement>('panel')
const panelTransition = useSelectPanelMotion({
  name: 'Combobox',
  key: 'combobox',
  motion: () => given.motion,
  positioner: () => positionerEl.value,
  panel: () => panelEl.value,
  trigger: () => triggerEl.value,
  placed: () => positionerStyle.value.visibility === 'visible',
})
// Manual shape since TS can't derive InstanceType from a generic SFC.
const listBody = useTemplateRef<{
  listEl: HTMLElement | null
  indicatorEl: HTMLElement | null
  scrollToIndex: (index: number, align?: ScrollAlign) => void
}>('listBody')

const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.combobox,
  () => given.ui,
)
const themeScope = inject(themeScopeKey, undefined)
// A consumer's scoped CSS reaches the teleported panel.
useOwnerScope(
  () => positionerEl.value,
  () => panelEl.value,
  '.ui-select-header,.ui-select-filter,.ui-select-search-icon,.ui-select-body,.ui-select-empty,.ui-select-group,.ui-select-group-label,.ui-select-option,.ui-select-footer,.ui-combobox-create-icon',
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
  side: () => given.side,
  align: () => given.align,
  sideOffset: () => given.sideOffset,
  alignOffset: () => given.alignOffset,
  matchReferenceWidth: true,
  closeOnEsc: () => given.closeOnEsc,
  closeOnOutside: () => given.closeOnOutside,
  closeOnHistoryBack: () => given.closeOnHistoryBack,
  beforeClose: () => given.beforeClose,
  maxHeightCap: () => given.maxPanelHeight,
  onOpenChange: (value, details) => field.openChange(value, details),
})
const shownStyle = clipUntilPlaced(positionerStyle)
// Same shared-layer-stack stacking as Popover.vue/Dialog.vue - see Popover's own comment.
const zIndex = () => `calc(var(--ui-z-dialog, 50) + ${Math.max(0, layerIndex())})`

function pick(item: T, index: number, reason: 'option' | 'tab' = 'option') {
  if (isCreateRow(item)) return field.commitCustom(reason)
  if (item.disabled) return
  holdTicks(field.listboxId, index)
  field.select(item)
}
const isSelected = (item: T) => !isCreateRow(item) && field.isSelected(item)

const {
  activeIndex,
  activeId,
  setActive,
  point,
  onKeydown: listboxKeydown,
} = useListbox<T>({
  items: () => listItems.value,
  getLabel: (item) => item.label,
  isDisabled: (item) => !!item.disabled,
  onSelect: (item, index) => pick(item, index),
  onActiveChange: (index) => listBody.value?.scrollToIndex(index),
  listboxId: field.listboxId,
})

// Held in a stable object, with the active id written to the element: a highlight move re-renders nothing here.
const highlight = { current: activeIndex }
// The list loads apart; opened before it has, the panel waits and comes in with it.
const selectListBody = listBodyPart()
const SelectListBody = selectListBody.component
void selectListBody.load()
// The Teleport and Transition wait for the first open: set up from a hover, it renders nothing yet.
let everShown = false
const panelMounted = () => (everShown ||= open.value || !!given.forceMount)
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

// Arrow/Home/End since the panel opened: tabBehavior 'select' treats that as intent, like typing.
let keyboardNavigated = false
watch(open, (isOpen) => {
  if (isOpen) keyboardNavigated = false
})
// The keys Combobox hands on while it's open.
function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter') {
    const active = listItems.value[activeIndex.value]
    if (active) pick(active, activeIndex.value)
    else if (given.allowCustom) field.commitCustom('enter')
  } else if (/^(?:Arrow(?:Down|Up)|Home|End)$/.test(event.key)) {
    keyboardNavigated = true
    listboxKeydown(event)
  }
}
// tabBehavior 'select': the highlighted row, once typing or the keyboard showed intent.
function onTab() {
  if (!queryDirty.value && !keyboardNavigated) return
  const active = listItems.value[activeIndex.value]
  if (!active || active.disabled || (given.multiple && isSelected(active))) return
  pick(active, activeIndex.value, 'tab')
}

// Priority: a row whose label IS the typed text, then the current selection, then the first
// enabled row. `multiple` has no single selection to re-focus, so it skips the middle step.
function computeInitialActive(): number {
  const list = listItems.value
  if (queryDirty.value && trimmed.value) {
    const nq = normalizeText(trimmed.value)
    const exact = list.findIndex(
      (item) => !item.disabled && !isCreateRow(item) && normalizeText(item.label) === nq,
    )
    if (exact >= 0) return exact
  }
  if (!given.multiple && model.value != null) {
    const index = list.findIndex((item) => !item.disabled && item.value === model.value)
    if (index >= 0) return index
  }
  return list.findIndex((item) => !item.disabled)
}

useActiveDescendant(field.input, () => (open.value ? activeId.value : undefined))
// Centre the active row on the opening only: again on every keystroke would fight typing.
watch(
  () => open.value && positionerStyle.value.visibility === 'visible',
  (ready) => {
    if (!ready) return
    nextTick(() => {
      const initial = computeInitialActive()
      setActive(initial)
      const selectedIndex =
        !given.multiple && model.value != null
          ? filteredItems.value.findIndex((item) => item.value === model.value)
          : -1
      if (selectedIndex >= 0) listBody.value?.scrollToIndex(selectedIndex, 'center')
    })
  },
)
watch(listItems, () => {
  if (open.value) setActive(computeInitialActive())
})

const AUTO_VIRTUALIZE_THRESHOLD = 100
const DEFAULT_OVERSCAN = 8
const virtualizeConfig = computed<SelectVirtualizeConfig | null>(() => {
  if (given.virtualize === false) return null
  if (given.virtualize === true) return {}
  if (given.virtualize && typeof given.virtualize === 'object') return given.virtualize
  return filteredItems.value.length > AUTO_VIRTUALIZE_THRESHOLD ? {} : null
})
const effectiveOverscan = computed(() =>
  virtualizeConfig.value
    ? (virtualizeConfig.value.overscan ?? DEFAULT_OVERSCAN)
    : listItems.value.length,
)

// Capped from its first layout: before it's placed, a long list would lay out at its full height.
const panelMaxHeightStyle = () => ({
  maxHeight: `${maxHeight.value ?? given.maxPanelHeight}px`,
})

// Parts that follow only the theme and `ui`, resolved in one pass.
const uiParts = perRender(() => {
  const ui = themedUi()
  return {
    positioner: resolveUiPart(cx, ui?.positioner, 'ui-select-positioner', 'ui-combobox-positioner'),
    createIcon:
      ui?.createIcon == null
        ? PLAIN.createIcon
        : resolveUiPart(cx, ui?.createIcon, 'ui-combobox-create-icon'),
    panel: resolveUiPart(cx, ui?.panel, 'ui-select-panel', 'ui-combobox-panel'),
    header: resolveUiPart(cx, ui?.header, 'ui-select-header', 'ui-combobox-header'),
    footer: resolveUiPart(cx, ui?.footer, 'ui-select-footer', 'ui-combobox-footer'),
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
  placement,
  positionerStyle,
  isClosing,
  activeIndex,
  close,
  cancelClose,
  scrollToIndex: (index: number, align?: ScrollAlign) =>
    listBody.value?.scrollToIndex(index, align),
  onKeydown,
  onTab,
})
</script>
