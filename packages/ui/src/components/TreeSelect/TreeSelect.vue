<template>
  <!-- The clear button sits beside the combobox, not in it; a press on the frame focuses the combobox. -->
  <div
    v-if="!outside.is()"
    ref="frameEl"
    :data-ui-frame="props.size"
    :class="triggerPart.class"
    :style="[triggerPart.style, attrs.style as never]"
    tabindex="-1"
    :data-state="open ? 'open' : 'closed'"
    :data-invalid="isInvalid || undefined"
    :data-disabled="isDisabled || undefined"
    @click="onTriggerClick"
    @focus="focusControl"
    @pointerenter="panelSetup.start"
    @focusin="onTriggerFocusin"
    @focusout="focusEvents.onFocusout"
  >
    <!-- Start and end sit outside the combobox, so they don't join its accessible name. -->
    <span v-if="$slots.start" :class="uiParts.start.class" :style="uiParts.start.style"
      ><slot name="start"
    /></span>
    <div
      ref="controlEl"
      :class="uiParts.control.class"
      :style="uiParts.control.style"
      role="combobox"
      :id="fieldControl.id"
      v-bind="triggerAttrs"
      :tabindex="isDisabled ? -1 : 0"
      :aria-disabled="isDisabled || undefined"
      aria-haspopup="tree"
      :aria-expanded="open"
      :aria-controls="treeId"
      :aria-describedby="fieldControl.describedBy()"
      :aria-labelledby="labelledBy"
      :aria-invalid="isInvalid || undefined"
      :aria-required="fieldControl.required() || undefined"
      @keydown="onTriggerKeydown"
      @focus="fieldControl.onFocus"
      @blur="fieldControl.onBlur"
    >
      <span :class="uiParts.value.class" :style="uiParts.value.style">
        <slot name="value" :selected="selectedNodes as T[]">
          <!-- The placeholder is the same text element, so the first choice crossfades in too. -->
          <component
            :is="valueAnimated"
            v-if="valueAnimated"
            :class="isEmpty && 'ui-select-placeholder'"
            :value="valueShown"
            :motion="valueMotion()"
          />
          <span
            v-else
            class="ui-animated-text"
            :class="isEmpty && 'ui-select-placeholder'"
            :data-motion="valueMotion() ? undefined : 'off'"
            ><span class="ui-animated-text-value">{{ valueShown }}</span></span
          >
        </slot>
      </span>
    </div>
    <span v-if="$slots.end" :class="uiParts.end.class" :style="uiParts.end.style"
      ><slot name="end"
    /></span>
    <BaseTransition
      v-if="everClearable"
      v-bind="
        transitionProps({
          name: 'ui-clear',
          appear: clearableLater,
          css: !!props.motion,
          onEnter: measureClearSpace,
          onLeave: startClearLeave,
          onLeaveCancelled: resetLeaveStyles,
        })
      "
    >
      <button
        v-if="clearable && !isEmpty && !isDisabled"
        type="button"
        :class="uiParts.clear.class"
        :style="uiParts.clear.style"
        :aria-label="messages.treeSelect.clear"
        @click.stop="onClear"
        @mousedown.stop.prevent
      >
        <svg viewBox="0 0 16 16" width="12" height="12" fill="none" aria-hidden="true">
          <path
            d="M4 4l8 8M12 4l-8 8"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-linecap="round"
          />
        </svg>
      </button>
    </BaseTransition>
    <span :class="uiParts.chevron.class" :style="uiParts.chevron.style" aria-hidden="true">
      <svg viewBox="0 0 16 16" width="14" height="14" fill="none">
        <path
          d="M4 6l4 4 4-4"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    </span>
  </div>

  <Teleport v-if="panelMounted" :to="teleportTo">
    <BaseTransition v-bind="transitionProps({ name: 'ui-select', appear: true }, panelTransition)">
      <div
        v-if="forceMount || open"
        v-show="open"
        ref="positioner"
        :class="uiParts.positioner.class"
        :style="[positionerStyle, { zIndex }, uiParts.positioner.style]"
        :data-ui-theme="themeScope"
        :data-state="isClosing ? 'closing' : 'open'"
        :data-side="resolvedSide"
        :data-align="resolvedAlign"
      >
        <div
          ref="panel"
          data-ui-presence
          :class="uiParts.panel.class"
          :style="[
            { transformOrigin },
            panelMaxHeightStyle,
            panelWidthStyle(props.panelWidth),
            uiParts.panel.style,
          ]"
          :data-motion="props.motion ? undefined : 'off'"
          v-bind="panelAttrs"
        >
          <div v-if="$slots.header" :class="uiParts.header.class" :style="uiParts.header.style">
            <slot name="header" />
          </div>
          <!-- v-memo: placing the panel re-renders this component; the tree only with its own inputs. -->
          <Tree
            ref="treeRef"
            v-memo="[
              labelledBy,
              treeLabel(),
              model,
              query,
              nodeModel,
              items,
              selectionMode,
              selectableFolders,
              filterable,
              searchText,
              emptyLabel,
              !!props.motion,
              expandOnRowClick,
              stickyScroll,
              showLines,
              indent,
              scrollFade,
              treeUi,
              $slots.node,
              $slots.label,
              $slots.empty,
            ]"
            :id="treeId"
            :aria-labelledby="labelledBy"
            :aria-label="treeLabel()"
            v-model="model"
            v-model:query="query"
            v-model:node="nodeModel"
            :items="items"
            :selection-mode="selectionMode"
            :selectable-folders="selectableFolders"
            :filterable="filterable"
            :filter-placeholder="searchText"
            :empty-text="emptyLabel"
            :motion="!!props.motion"
            :expand-on-row-click="expandOnRowClick"
            :sticky-scroll="stickyScroll"
            :show-lines="showLines"
            :indent="indent"
            :scroll-fade="scrollFade"
            :ui="treeUi"
            @change="(value) => emit('change', value)"
            @select="onTreeSelect"
            @expand-change="onExpandChange"
          >
            <template v-if="$slots.node" #node="slotProps">
              <slot name="node" v-bind="slotProps" />
            </template>
            <template #label="slotProps">
              <slot name="label" v-bind="slotProps" />
            </template>
            <template #empty>
              <slot name="empty" />
            </template>
          </Tree>
          <div v-if="$slots.footer" :class="uiParts.footer.class" :style="uiParts.footer.style">
            <slot name="footer" />
          </div>
        </div>
      </div>
    </BaseTransition>
  </Teleport>

  <template v-if="name">
    <input
      v-if="selectionMode === 'single'"
      type="hidden"
      :form="formAttr(attrs)"
      :name="name"
      :value="model ?? ''"
    />
    <template v-else>
      <input
        v-for="value in Array.isArray(model) ? model : []"
        :key="value"
        type="hidden"
        :form="formAttr(attrs)"
        :name="name"
        :value="value"
      />
    </template>
  </template>
  <RequiredInput
    :form="formAttr(attrs)"
    v-if="nativeRequired(attrs)"
    :filled="Array.isArray(model) ? model.length > 0 : model != null && model !== ''"
    :control="() => controlEl"
    :disabled="isDisabled"
  />
</template>

<script lang="ts">
import { useValueSwap } from '../../composables/valueSwap'
import { panelWidthStyle } from '../../composables/panelWidth'
import type { PanelWidth } from '../../composables/panelWidth'
import type { Side } from '@floating-ui/dom'
import type { Align } from '../../composables/useFloatingPosition'
import type { TreeNode, TreeSelectionMode } from '../Tree/Tree.vue'

/** Kept as alias for backward-compat type export; real interface is in Tree.vue. */
export type TreeSelectNode = TreeNode

export type TreeSelectSide = Side
export type TreeSelectAlign = Align
export type TreeSelectSelectionMode = Exclude<TreeSelectionMode, 'none'>
</script>

<script setup lang="ts" generic="T extends TreeSelectNode = TreeSelectNode">
import type { FormControlAttrs } from '../../attrs'
import { useModelProp } from '../../composables/useModelProp'
import type { PopoverCloseReason } from '../../composables/usePopover'
import type { BeforeClose, TreeSelectMotion } from '../../motion/types'
import './TreeSelect.css'
import { withProviderDefaults } from '../../config'
import '../shared/tokens.css'
import '../../motion/timing.css'
import '../shared/clear-transition.css'
import {
  measureClearSpace,
  outsideTrigger,
  resetLeaveStyles,
  startClearLeave,
} from '../../composables/dom'
import type { TriggerRef } from '../Menu/menuTypes'
import '../shared/select-panel.css'
import '../shared/select-value.css'
import {
  BaseTransition,
  computed,
  inject,
  nextTick,
  useAttrs,
  useId,
  useTemplateRef,
  watch,
} from 'vue'
import { transitionProps } from '../../motion/transitionProps'
import { useAttrListeners, useFocusEvents } from '../../composables/forwardedListeners'
import type { ComponentExposed } from 'vue-component-type-helpers'
import { usePopover } from '../../composables/usePopover'
import { createLater } from '../../motion/later'
import { useSelectPanelMotion } from '../../composables/useSelectPanelMotion'
import type { PopoverOpenChangeDetails } from '../../composables/usePopover'
import { formAttr, nativeRequired, useFieldControl } from '../../composables/useFieldControl'
import { useFormReset } from '../../composables/useFormReset'
import { useMessages, treeSelectMessages } from '../../messages'
import { useClassMerge, resolveUiPart, splitUiPart } from '../../classes'
import type { UiPartValue } from '../../classes'
import { themeScopeKey, useThemedUi } from '../../theme'
import { useOwnerScope, useRootScope } from '../../composables/ownerScope'
import Tree, { findTreeNode } from '../Tree/Tree.vue'
import { useLazyAnimatedText } from '../internal/LazyAnimatedText.vue'
import RequiredInput from '../internal/RequiredInput.vue'

defineOptions({ inheritAttrs: false })

const attrs = useAttrs()
const focusEvents = useFocusEvents(attrs, () => frameEl.value)
// id, aria-* and data-* name and identify the combobox, so they go on the
// trigger; the panel keeps the rest (class, style, listeners) as before.
const isTriggerAttr = (key: string) =>
  key === 'id' || key.startsWith('aria-') || key.startsWith('data-')
const panelOwnAttrs = computed(() =>
  Object.fromEntries(
    Object.entries(attrs).filter(
      ([key]) => !isTriggerAttr(key) && !['onFocus', 'onBlur', 'required', 'form'].includes(key),
    ),
  ),
)
const panelAttrs = useAttrListeners(
  () => panelEl.value,
  () => panelOwnAttrs.value,
)
const triggerAttrs = computed(() =>
  fieldControl.own(Object.fromEntries(Object.entries(attrs).filter(([key]) => isTriggerAttr(key)))),
)

const rawProps = withDefaults(
  defineProps<
    {
      /** Tree data: nodes with `value`, `label` and optional `children`. */
      items: readonly T[]
      /** Text shown in the trigger while nothing is selected. */
      placeholder?: string
      /**
       * Your own button, when the picker isn't drawn where it's used: an element, or a component
       * ref. TreeSelect then renders only its panel, so one can serve every row of a list. Toggle
       * `open` from the button, and give it `aria-haspopup="tree"` and `aria-expanded`. Focus
       * moves into the panel, and back to the button as it closes.
       */
      triggerEl?: TriggerRef
      /**
       * `'single'`: a click replaces the selection and closes the panel. `'multiple'`: a click toggles that node only. `'checkbox'`: checkboxes with cascading parent/child toggles.
       * @default 'single'
       */
      selectionMode?: TreeSelectSelectionMode
      /** `false` makes folders unselectable, so only leaves can become the value. No effect in
       * `'checkbox'` mode, which puts only leaves in the model.
       * @default true
       */
      selectableFolders?: boolean
      /** Disables the trigger and blocks interaction. @default false */
      disabled?: boolean
      /** Shows a clear button once something is selected. @default false */
      clearable?: boolean
      /** Marks the field invalid. ORed with the nearest Field's `error` state. @default false */
      invalid?: boolean
      /** Trigger size. @default 'md' */
      size?: 'sm' | 'md' | 'lg'
      /** `'ghost'` drops the trigger's border and background, for a select inline in a row or toolbar;
       * the chevron stays (hide it with `ui.chevron`). @default 'outline' */
      variant?: 'outline' | 'ghost'
      /**
       * Shows the built-in label search box atop the panel, auto-expanding ancestors of any match. `false` removes it entirely.
       * @default true
       */
      filterable?: boolean
      /** Placeholder and accessible name of the search box. Translated as `treeSelect.search`. @default 'Search…' */
      filterPlaceholder?: string
      /** Text shown when no nodes match the search or `items` is empty. Translated as `treeSelect.empty`. @default 'No results found' */
      emptyText?: string
      /** Clicking a folder row also toggles its expansion, not only the chevron. The click still
       * selects the row unless `selectableFolders` is `false`.
       * @default false
       */
      expandOnRowClick?: boolean
      /** Pins each expanded ancestor's row to the top of the panel while its children scroll past,
       * VS Code-style. Nested rows keep their folder context in view.
       * @default false
       */
      stickyScroll?: boolean
      /**
       * Draws lines from each folder to its children. `true` or `'connectors'` joins them with
       * ├ and └; `'guides'` keeps only the verticals, as an editor's indent guides; `'elbows'`
       * gives each row its own └ with nothing joining them.
       * Style them with the `line` part.
       * @default false
       */
      showLines?: boolean | 'connectors' | 'guides' | 'elbows'
      /**
       * What each level indents. `'content'` keeps rows full width; `'row'` indents the whole row,
       * so its hover and selection start at the node.
       * @default 'content'
       */
      indent?: 'content' | 'row'
      /**
       * Fades the panel's top and bottom edges while there are more rows past them. With
       * `stickyScroll`, only the bottom fades, so pinned rows stay solid.
       * @default true
       */
      scrollFade?: boolean
      /** Renders hidden `<input>`(s) so a plain `<form>` post carries the selection, repeating `name` outside `'single'` mode. */
      name?: string
      /** Which side of the trigger the panel opens on. @default 'bottom' */
      side?: TreeSelectSide
      /** How the panel aligns against the trigger along that side. @default 'start' */
      align?: TreeSelectAlign
      /** Gap between the trigger and the panel, in pixels. @default 8 */
      sideOffset?: number
      /** Shifts the panel along the alignment axis, in pixels. @default 0 */
      alignOffset?: number
      /** Escape key closes the panel. @default true */
      closeOnEsc?: boolean
      /** Clicking outside the panel closes it. @default true */
      closeOnOutside?: boolean
      /** A back gesture closes the panel instead of leaving the page. Opening adds a history entry, and any other close removes it. @default false */
      closeOnHistoryBack?: boolean
      /** Runs before the panel closes. Return `true` to close it, `false` to keep it open, or a promise of either, like `() => confirmAction(…).result`. The panel stays open while the promise is pending. */
      beforeClose?: BeforeClose<PopoverCloseReason>
      /** Keeps it mounted while closed, toggled with `v-show`, so its content keeps its state. It opens and closes with its own motion, as without it. @default false */
      forceMount?: boolean
      /** Teleport target: a CSS selector or element. @default 'body' */
      teleportTo?: string | HTMLElement
      /**
       * Caps the panel height in pixels; the tree scrolls past it. The viewport limits it too, so
       * pass `Infinity` to fill the available space.
       * @default 320
       */
      maxPanelHeight?: number
      /**
       * The panel's width. `'trigger'` matches the field (at least 18rem, room for nested rows); a
       * width in px or any CSS length (`'20rem'`) sets it. @default 'trigger'
       */
      panelWidth?: PanelWidth
      /**
       * `false` skips all built-in motion: the panel opening, rows, the chevron, the list easing to a
       * new height, and the clear button. An object moves the panel your way, like Popover's: values
       * for the `panel` part, `{ spring }`, or `enter` / `leave` hooks for your own library.
       * @default true
       */
      motion?: TreeSelectMotion
      /** Class and style overrides for each part. */
      ui?: Partial<{
        trigger: UiPartValue
        value: UiPartValue
        positioner: UiPartValue
        panel: UiPartValue
        header: UiPartValue
        filter: UiPartValue
        list: UiPartValue
        node: UiPartValue
        /** With `showLines`, the lines, as Tree's `line` part. */
        line: UiPartValue
        empty: UiPartValue
        footer: UiPartValue
        /** Wraps the `#start` slot, before the value. */
        start: UiPartValue
        /** Wraps the `#end` slot, before the clear button and chevron. */
        end: UiPartValue
        /** The clear button. */
        clear: UiPartValue
        /** The chevron at the end of the trigger. */
        chevron: UiPartValue
        /** The combobox between `start` and `end`, which holds the value and grows to fill. */
        control: UiPartValue
      }>
    } & {
      /** Selected value, or an array of values outside `'single'` mode. @default null */
      modelValue?: string | number | (string | number)[] | null
      /** Read to tell a `v-model` from a starting value. */
      'onUpdate:modelValue'?: (value: string | number | (string | number)[] | null) => void
      /** Whether the panel is open. @default false */
      open?: boolean
      /** Read to tell a `v-model:open` from a starting value. */
      'onUpdate:open'?: (value: boolean) => void
      /** Search box text. @default '' */
      query?: string
      /** Read to tell a `v-model:query` from a starting value. */
      'onUpdate:query'?: (value: string) => void
    } & /* @vue-ignore */ FormControlAttrs<
        'disabled' | 'name' | 'onChange' | 'onSelect' | 'placeholder' | 'size'
      >
  >(),
  {
    open: undefined,
    placeholder: undefined,
    selectionMode: 'single',
    selectableFolders: true,
    disabled: false,
    clearable: false,
    invalid: false,
    filterable: true,
    filterPlaceholder: undefined,
    emptyText: undefined,
    expandOnRowClick: false,
    stickyScroll: false,
    showLines: false,
    indent: 'content',
    scrollFade: true,
    name: undefined,
    side: 'bottom',
    align: 'start',
    sideOffset: 8,
    alignOffset: 0,
    closeOnEsc: true,
    closeOnOutside: true,
    closeOnHistoryBack: false,
    maxPanelHeight: 320,
    beforeClose: undefined,
    forceMount: false,
    teleportTo: 'body',
    motion: undefined,
    ui: undefined,
  },
)
const model = useModelProp<string | number | (string | number)[] | null>(
  rawProps,
  'modelValue',
  (value) => emit('update:modelValue', value),
  () => null,
)
const open = useModelProp<boolean>(
  rawProps,
  'open',
  (value) => emit('update:open', value),
  () => false,
)
const query = useModelProp<string>(
  rawProps,
  'query',
  (value) => emit('update:query', value),
  () => '',
)
/**
 * Selected node object(s), shaped like the model. It mirrors the model, so writes to it don't stick.
 * @default null
 */
const nodeModel = defineModel<T | T[] | null>('node', { default: null })
const props = withProviderDefaults(rawProps, { size: 'md', motion: true })
// The clear button's Transition mounts with the first `clearable`; added later, it enters as before.
const clearableLater = !rawProps.clearable
let clearableOnce = false
const everClearable = computed(() => (clearableOnce ||= !!rawProps.clearable))
const valueSwap = useValueSwap(() => props.motion)

const emit = defineEmits<{
  /** Fires before the panel closes; `details.cancel()` keeps it open. */
  'open-change': [value: boolean, details: PopoverOpenChangeDetails]
  /** Fires when you change the selection, including clear. */
  change: [value: string | number | (string | number)[] | null]
  /** Fires when you pick or toggle a node. */
  select: [node: T]
  /** Fires when a node expands or collapses, except during filter-driven auto-expansion. */
  'expand-change': [value: string | number, expanded: boolean]
  /** Fires when `modelValue` changes (`v-model`). */
  'update:modelValue': [value: string | number | (string | number)[] | null]
  /** Fires when `open` changes (`v-model:open`). */
  'update:open': [value: boolean]
  /** Fires when `query` changes (`v-model:query`). */
  'update:query': [value: string]
}>()

defineSlots<{
  /** Content at the start of the trigger, such as an icon, before the value. */
  start(): unknown
  /** Content before the built-in clear button and chevron. */
  end(): unknown
  /** Custom trigger content for the selected nodes. */
  value(props: { selected: T[] }): unknown
  /** Content above the filter input (when `filterable` is on) or the tree. */
  header(): unknown
  /** Custom row content for each node; the built-in row wrapper and behavior stay in place. */
  node(props: {
    node: T
    depth: number
    expanded: boolean
    checked: boolean
    indeterminate: boolean
    disabled: boolean
    toggleExpand: () => void
    toggleSelect: () => void
    findNode: (value: string | number) => T | undefined
    findParent: (value: string | number) => T | null
    removeNode: (value: string | number) => boolean
  }): unknown
  /** Replaces a row's text only; its chevron, checkbox, indent and check mark stay. */
  label(props: { node: T; depth: number; expanded: boolean; checked: boolean }): unknown
  /** Replaces `emptyText`. */
  empty(): unknown
  /** Content below the tree. */
  footer(): unknown
}>()

const selectedNodes = computed<TreeSelectNode[]>(() => {
  const value = model.value
  const values = props.selectionMode === 'single' ? (value == null ? [] : [value]) : value
  const out: TreeSelectNode[] = []
  for (const item of Array.isArray(values) ? values : []) {
    const node = findTreeNode(props.items, item as string | number)
    if (node) out.push(node)
  }
  return out
})
const isEmpty = computed(() => selectedNodes.value.length === 0)
const displayLabel = computed(() => {
  if (selectedNodes.value.length === 0) return ''
  if (selectedNodes.value.length === 1) return selectedNodes.value[0]!.label
  return messages.value.treeSelect.selectedCount.replace(
    '{count}',
    String(selectedNodes.value.length),
  )
})

function onClear(event: MouseEvent) {
  event.preventDefault()
  model.value = props.selectionMode === 'single' ? null : []
  emit('change', model.value)
  // The clear button goes with the value, so focus goes back to the combobox.
  controlEl.value?.focus()
}

// Single-select commits and closes; multiple/checkbox stay open.
function onTreeSelect(node: T) {
  emit('select', node)
  if (props.selectionMode === 'single') close()
}

const frameEl = useTemplateRef<HTMLElement>('frameEl')
// `triggerEl`: your own button opens it, so TreeSelect draws no trigger.
const outside = outsideTrigger(() => rawProps.triggerEl, 'TreeSelect')
const trigger = computed(() => (outside.is() ? outside.el() : frameEl.value))
useFormReset(model, () => frameEl.value ?? trigger.value)
const controlEl = useTemplateRef<HTMLElement>('controlEl')
function focusControl() {
  controlEl.value?.focus()
}
const positionerEl = useTemplateRef<HTMLElement>('positioner')
const panelEl = useTemplateRef<HTMLElement>('panel')
// The panel's positioning, motion and dismissal watchers start at the first touch or open, not at mount.
const panelSetup = createLater()
const panelTransition = useSelectPanelMotion({
  name: 'TreeSelect',
  key: 'treeSelect',
  motion: () => props.motion,
  positioner: () => positionerEl.value,
  panel: () => panelEl.value,
  trigger: () => trigger.value,
  placed: () => positionerStyle.value.visibility === 'visible',
  later: panelSetup,
})

function onExpandChange(value: string | number, expanded: boolean) {
  emit('expand-change', value, expanded)
}
const treeRef = useTemplateRef<ComponentExposed<typeof Tree>>('treeRef')

// Sourced from Tree (owns real role="tree").
const listEl = computed(() => treeRef.value?.listEl ?? null)

const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.treeSelect,
  () => props.ui,
)
const themeScope = inject(themeScopeKey, undefined)
// A consumer's scoped CSS reaches the teleported panel.
useOwnerScope(
  () => positionerEl.value,
  () => panelEl.value,
  '.ui-select-header,.ui-select-filter,.ui-select-search-icon,.ui-select-body,.ui-select-empty,.ui-select-group,.ui-select-group-label,.ui-select-option,.ui-select-footer',
)
useRootScope(() => frameEl.value)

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
  triggerEl: trigger,
  tabIntoPanel: outside.is,
  positionerEl,
  side: () => props.side,
  align: () => props.align,
  sideOffset: () => props.sideOffset,
  alignOffset: () => props.alignOffset,
  matchReferenceWidth: true,
  closeOnEsc: () => props.closeOnEsc,
  closeOnOutside: () => props.closeOnOutside,
  closeOnHistoryBack: () => props.closeOnHistoryBack,
  beforeClose: () => props.beforeClose,
  maxHeightCap: () => props.maxPanelHeight,
  onOpenChange: (value, details) => emit('open-change', value, details),
  later: panelSetup,
})

// Same shared-layer-stack stacking as Popover.vue/Dialog.vue - see Popover's own comment.
const zIndex = computed(() => `calc(var(--ui-z-dialog, 50) + ${Math.max(0, layerIndex())})`)

// The panel's Teleport and Transition wait for the first open; closed, it skips them.
let everShown = false
const panelMounted = computed(() => (everShown ||= open.value || props.forceMount))
const treeId = useId()

const messages = useMessages({ treeSelect: treeSelectMessages })
// The trigger's text, plain until it first changes, then crossfading.
const valueMotion = () => !!props.motion && valueSwap()
const { shown: valueShown, loaded: valueAnimated } = useLazyAnimatedText(
  () => (isEmpty.value ? (props.placeholder ?? '') : displayLabel.value),
  valueMotion,
)
const searchText = computed(() => props.filterPlaceholder ?? messages.value.treeSelect.search)
const emptyLabel = computed(() => props.emptyText ?? messages.value.treeSelect.empty)
const fieldControl = useFieldControl({
  filled: () => !isEmpty.value,
  frame: { el: () => frameEl.value, size: () => props.size },
})
const isInvalid = computed(() => props.invalid || fieldControl.invalid())
const isDisabled = computed(() => props.disabled || fieldControl.disabled())
// The trigger's name names the tree too.
const labelledBy = computed(
  () => (attrs['aria-labelledby'] as string | undefined) ?? fieldControl.labelledBy(),
)
// Without one, it takes the name of the button outside that opened it.
const treeLabel = () =>
  labelledBy.value
    ? undefined
    : ((attrs['aria-label'] as string | undefined) ?? (open.value ? outside.name() : undefined))

function openTree() {
  if (isDisabled.value) return
  open.value = true
}
function onTriggerClick() {
  if (isDisabled.value) return
  if (open.value) close()
  else openTree()
}
function onTriggerKeydown(event: KeyboardEvent) {
  if (isDisabled.value || open.value) return
  if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
    event.preventDefault()
    openTree()
  }
}

function focusTree() {
  const tree = treeRef.value
  const selected = selectedNodes.value[0]
  if (props.filterable) {
    // Focus stays in the filter; the selected row is still opened and scrolled to.
    if (selected) tree?.focusNode(selected.value, { focus: false })
    else tree?.initRoving()
    tree?.filterInputRef?.inputEl?.focus()
  } else if (selected) tree?.focusNode(selected.value)
  else tree?.focusFirstRow()
}
// Gate on visibility:hidden resolution; Tree owns mechanics, TreeSelect owns policy (steal focus on open).
watch(
  () => open.value && positionerStyle.value.visibility === 'visible',
  (ready) => {
    if (!ready) return
    nextTick(focusTree)
  },
)
// Moved to another button without closing: it starts over, for that button's value.
panelSetup.add(() => watch(trigger, () => open.value && outside.is() && nextTick(focusTree)))
// Only steal focus back to trigger if it was inside panel when closed (don't override outside click/Tab).
if (open.value || props.forceMount) panelSetup.start()
function onTriggerFocusin(event: FocusEvent) {
  panelSetup.start()
  focusEvents.onFocusin(event)
}
watch(open, (value) => {
  if (value) return panelSetup.start()
  nextTick(() => {
    const active = document.activeElement
    if (active instanceof Node && positionerEl.value?.contains(active)) {
      controlEl.value?.focus()
    }
  })
})

const panelMaxHeightStyle = computed(() =>
  maxHeight.value != null ? { maxHeight: `${maxHeight.value}px` } : {},
)

const triggerPart = computed(() =>
  resolveUiPart(
    cx,
    themedUi()?.trigger,
    'ui-tree-select-trigger',
    `ui-tree-select-trigger--${props.size}`,
    isDisabled.value && 'ui-tree-select-trigger--disabled',
    props.variant === 'ghost' && 'ui-tree-select-trigger--ghost',
    attrs.class as string | undefined,
  ),
)
// Parts that follow only the theme and `ui`, resolved in one pass.
const uiParts = computed(() => {
  const ui = themedUi()
  return {
    value: resolveUiPart(cx, ui?.value, 'ui-select-value'),
    start: resolveUiPart(cx, ui?.start, 'ui-select-start', 'ui-tree-select-start'),
    end: resolveUiPart(cx, ui?.end, 'ui-select-end', 'ui-tree-select-end'),
    clear: resolveUiPart(cx, ui?.clear, 'ui-select-clear'),
    chevron: resolveUiPart(cx, ui?.chevron, 'ui-select-chevron'),
    control: resolveUiPart(cx, ui?.control, 'ui-select-control'),
    positioner: resolveUiPart(
      cx,
      ui?.positioner,
      'ui-select-positioner',
      'ui-tree-select-positioner',
    ),
    panel: resolveUiPart(cx, ui?.panel, 'ui-select-panel', 'ui-tree-select-panel'),
    header: resolveUiPart(cx, ui?.header, 'ui-select-header', 'ui-tree-select-header'),
    footer: resolveUiPart(cx, ui?.footer, 'ui-select-footer', 'ui-tree-select-footer'),
  }
})
// Deliver TreeSelect's classes to Tree as passengers alongside Tree's own classes.
function withLegacyClass(legacyClass: string, override: UiPartValue | undefined): UiPartValue {
  const { class: overrideClass, style } = splitUiPart(override)
  return { class: cx(legacyClass, overrideClass), style }
}
const treeUi = computed(() => ({
  node: withLegacyClass('ui-tree-select-row', themedUi()?.node),
  filter: withLegacyClass('ui-tree-select-filter', themedUi()?.filter),
  list: withLegacyClass('ui-tree-select-list', themedUi()?.list),
  empty: withLegacyClass('ui-tree-select-empty', themedUi()?.empty),
  line: themedUi()?.line,
  // Static passenger classes only; Tree's own classes stay single source of truth.
  chevron: 'ui-tree-select-chevron',
  label: 'ui-tree-select-label',
}))

const resolvedSide = computed(() => placement.value.split('-')[0] as TreeSelectSide)
const resolvedAlign = computed<TreeSelectAlign>(() => {
  const align = placement.value.split('-')[1]
  return align === 'start' || align === 'end' ? align : 'center'
})

defineExpose({
  /** Root element: the trigger frame. */
  el: frameEl,
  /** Trigger element: the frame around the combobox and its clear button, or your `triggerEl`. Focusing the frame focuses the combobox. */
  triggerEl: trigger,
  /** Panel element (null while closed). */
  panelEl,
  /** Positioning wrapper around the panel (null while closed). */
  positionerEl,
  /** The tree's `role="tree"` element (null while closed). */
  listEl,
  /** Resolved placement after flipping, e.g. `'bottom-start'`. */
  placement,
  /** Inline positioning styles applied to the positioner. */
  positionerStyle,
  /** True while a `beforeClose` close is pending. */
  isClosing,
  /** Opens the panel (no-op while disabled). */
  open: openTree,
  /** Closes the panel, running `@open-change` and `beforeClose` first. */
  close,
  /** Cancels a close pending in `beforeClose` and keeps the panel open. */
  cancelClose,
  /** Expands every folder. No-op while the panel is closed. */
  expandAll: () => treeRef.value?.expandAll(),
  /** Collapses every folder. No-op while the panel is closed. */
  collapseAll: () => treeRef.value?.collapseAll(),
  /** Expands the node with this value. No-op while the panel is closed. */
  expandNode: (value: string | number) => treeRef.value?.expandNode(value),
  /** Collapses the node with this value. No-op while the panel is closed. */
  collapseNode: (value: string | number) => treeRef.value?.collapseNode(value),
  /** Finds the node with this value in `items` (`undefined` while closed). */
  findNode: (value: string | number) => treeRef.value?.findNode(value),
  /** Finds the parent of the node with this value (null for a root node or while closed). */
  findParent: (value: string | number) => treeRef.value?.findParent(value) ?? null,
  /** Removes the node with this value from `items` in place; returns whether it was found. */
  removeNode: (value: string | number) => treeRef.value?.removeNode(value) ?? false,
})
</script>
