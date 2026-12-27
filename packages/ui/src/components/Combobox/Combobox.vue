<template>
  <!-- enterkeyhint and autocomplete before attrs so yours win. Without enterkeyhint, Android's key
       reads "Next" and moves focus on instead of sending Enter to pick the match. -->
  <Input
    ref="inputRef"
    enterkeyhint="enter"
    autocapitalize="off"
    autocorrect="off"
    spellcheck="false"
    autocomplete="off"
    v-bind="inputAttrs()"
    v-model="query"
    :placeholder="props.placeholder"
    :size="props.size"
    :variant="props.variant"
    :disabled="props.disabled"
    :invalid="isInvalid()"
    :animated="!!props.motion && valueSwap() && !props.multiple"
    role="combobox"
    aria-haspopup="listbox"
    :aria-expanded="open"
    :aria-controls="listboxId"
    aria-autocomplete="list"
    :aria-required="fieldControl.required() || undefined"
    :data-open="open || undefined"
    :ui="innerUi"
    @input="onQueryInput"
    @keydown="onInputKeydown"
    @focus="onInputFocus"
    @pointerenter="warm"
    @blur="onInputBlur"
    @click="onInputClick"
  >
    <template v-if="props.multiple || $slots.start" #start>
      <!-- Yours first, so an icon stays at the start of the field however many chips follow it. -->
      <slot name="start" />
      <!-- v-if="multiple" not && selectedItems.length: empty wrapper keeps last chip's leave transition -->
      <TransitionGroup
        v-bind="chipsTransition"
        :data-motion="props.motion ? undefined : 'off'"
        v-if="props.multiple"
        tag="span"
        :class="uiParts().chips.class"
        :style="uiParts().chips.style"
      >
        <Chip
          v-for="item in visibleChips()"
          :key="item.value ?? ''"
          :label="item.label"
          removable
          :disabled="isDisabled()"
          @remove="removeItem(item)"
        />
        <span
          v-if="hiddenChipCount() > 0"
          key="__overflow"
          class="ui-chip ui-chip--md ui-select-chip--overflow"
        >
          +{{ hiddenChipCount() }}
        </span>
      </TransitionGroup>
    </template>
    <template v-if="$slots.display" #display="displayProps">
      <slot name="display" v-bind="displayProps" />
    </template>
    <template #end>
      <slot name="end" />
      <BaseTransition
        v-if="clearMounted()"
        v-bind="
          transitionProps({
            name: 'ui-clear',
            appear: afterMount,
            css: !!props.motion,
            onEnter: measureClearSpace,
            onLeave: startClearLeave,
            onLeaveCancelled: resetLeaveStyles,
          })
        "
      >
        <button
          v-if="props.clearable && !isDisabled() && (hasValue() || query.length > 0)"
          type="button"
          :class="uiParts().clear.class"
          :style="uiParts().clear.style"
          :aria-label="messages.combobox.clear"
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
      <button
        type="button"
        :class="uiParts().chevron.class"
        :style="uiParts().chevron.style"
        :data-motion="props.motion ? undefined : 'off'"
        :aria-label="messages.combobox.toggle"
        :aria-expanded="open"
        :disabled="isDisabled()"
        tabindex="-1"
        @mousedown.prevent
        @click="onChevronClick"
      >
        <svg viewBox="0 0 16 16" width="14" height="14" fill="none">
          <path
            d="M4 6l4 4 4-4"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
      </button>
    </template>
  </Input>

  <!-- The panel sets up on the first touch or open: closed, a Combobox costs its field. -->
  <ComboboxPanel v-if="panelWanted()" ref="panel" :field="panelField()">
    <template v-if="$slots.header" #header="slotProps"
      ><slot name="header" v-bind="slotProps"
    /></template>
    <template v-if="$slots.item" #item="slotProps"
      ><slot name="item" v-bind="slotProps"
    /></template>
    <template v-if="$slots.label" #label="slotProps"
      ><slot name="label" v-bind="slotProps"
    /></template>
    <template v-if="$slots['group-label']" #group-label="slotProps"
      ><slot name="group-label" v-bind="slotProps"
    /></template>
    <template v-if="$slots.create" #create="slotProps"
      ><slot name="create" v-bind="slotProps"
    /></template>
    <template v-if="$slots.empty" #empty><slot name="empty" /></template>
    <template v-if="$slots.footer" #footer><slot name="footer" /></template>
  </ComboboxPanel>

  <template v-if="props.name">
    <input
      v-if="!props.multiple"
      type="hidden"
      :form="formAttr(attrs)"
      :name="props.name"
      :value="model ?? ''"
    />
    <template v-else>
      <input
        v-for="value in Array.isArray(model) ? model : []"
        :key="value"
        type="hidden"
        :form="formAttr(attrs)"
        :name="props.name"
        :value="value"
      />
    </template>
  </template>
  <RequiredInput
    :form="formAttr(attrs)"
    v-if="nativeRequired(attrs)"
    :filled="Array.isArray(model) ? model.length > 0 : model != null && model !== ''"
    :control="() => inputEl"
    :disabled="isDisabled()"
  />
</template>

<script lang="ts">
import { defineAsyncComponent } from 'vue'
import { lazyComponent, preloadParts } from '../../composables/lazyComponent'
import { plainPart } from '../../classes'
import { useValueSwap } from '../../composables/valueSwap'
import type { PanelWidth } from '../../composables/panelWidth'
import type { Placement, Side } from '@floating-ui/dom'
import type { Align } from '../../composables/useFloatingPosition'
import type {
  SelectGroupData,
  SelectGroupSlotData,
  SelectItemData,
  SelectChoice,
} from '../internal/SelectListBody.vue'
import type { SelectVirtualizeConfig } from '../Select/Select.vue'
// The panel and its list load apart, once for the page: from module scope, or one instance's setup
// would keep that instance (and its page) alive for good.
const loadPanel = () => import('./ComboboxPanel.vue')
const panelPart = () => lazyComponent('ComboboxPanel', () => defineAsyncComponent(loadPanel))

const PLAIN = {
  clear: plainPart('ui-combobox-clear'),
  chevron: plainPart('ui-combobox-chevron'),
  chips: plainPart('ui-combobox-chips'),
}

export type ComboboxSide = Side
export type ComboboxAlign = Align
export type { SelectChoice, SelectGroupData, SelectGroupSlotData, SelectItemData }

export type ComboboxFilter<T> = boolean | ((item: T, query: string) => boolean)

/** `option`: the Create row was picked. `enter`: Enter with no row active (`createOption` off). `tab`: `tabBehavior`. `blur`: `commitOnBlur`. */
export type ComboboxCreateReason = 'option' | 'enter' | 'tab' | 'blur'

export type ComboboxTabBehavior = 'select' | 'create'

export interface ComboboxCreateDetails {
  reason: ComboboxCreateReason
  /** Vetoes the commit: the model is left untouched. */
  cancel: () => void
}
</script>

<!-- Combobox absorbs Autocomplete (one component). Shares Select's internals: usePopover + useListbox + SelectListBody.
     Trigger: Input.vue instead of button (for Field wiring, frame, float/inset label).
     Focus stays in input; only ArrowDown/Up/Home/End forwarded to listbox (typeahead disabled here for live filtering).
     allowCustom: the Create row is a real option inside the list, not footer content, so it's keyboard-reachable even when
     the typed text partially matches an existing item ("tu" inside "feature"). commitOnBlur defaults off because clicking
     away is rarely an intent to create — only an explicit pick of the Create row (or Enter) commits. -->
<script setup lang="ts" generic="T extends SelectChoice = SelectItemData">
import type { InputAttrs } from '../../attrs'
import { useModelProp } from '../../composables/useModelProp'
import type { PopoverCloseReason } from '../../composables/usePopover'
import type { BeforeClose, ComboboxMotion } from '../../motion/types'
import './Combobox.css'
import { withProviderDefaults } from '../../config'
import '../shared/tokens.css'
import '../../motion/timing.css'
import '../shared/clear-transition.css'
import {
  focusPlaced,
  measureClearSpace,
  resetLeaveStyles,
  startClearLeave,
} from '../../composables/dom'
import { useRememberedSelection } from '../../composables/useRememberedSelection'
import '../shared/select-panel.css'
import '../shared/select-value.css'
import '../shared/select-list.css'
import '../shared/chip.css'
import {
  BaseTransition,
  computed,
  nextTick,
  onMounted,
  provide,
  ref,
  shallowRef,
  useAttrs,
  useId,
  useTemplateRef,
  watch,
} from 'vue'
import { transitionProps } from '../../motion/transitionProps'
import Input from '../Input/Input.vue'
import type { ComboboxPanelExposed, ComboboxPanelField } from './ComboboxPanel.vue'
import { HIDDEN_STYLE } from '../../composables/useFloatingPosition'
import { perRender, renderProps } from '../../composables/perRender'
import { useChipTransition } from '../../composables/useChipTransition'
import type { PopoverOpenChangeDetails } from '../../composables/usePopover'
import type { ScrollAlign } from '../../composables/useVirtualizer'
import { formAttr, nativeRequired, useFieldControl } from '../../composables/useFieldControl'
import { isComposing } from '../../composables/useLayerStack'
import { useFormReset } from '../../composables/useFormReset'
import { useClassMerge, resolveUiPart } from '../../classes'
import type { UiPartValue } from '../../classes'
import { useThemedUi } from '../../theme'
import { useOwnerScope, useRootScope } from '../../composables/ownerScope'
import { inputPickedKey } from '../../composables/inputPicked'
import { useMessages, comboboxMessages } from '../../messages'
import { normalizeText } from '../../composables/normalizeText'
import RequiredInput from '../internal/RequiredInput.vue'
import { flattenOptions } from '../../composables/selectGroups'
import Chip from '../Chip/Chip.vue'
import { chipFocusFallbackKey } from '../Chip/chipTypes'

defineOptions({ inheritAttrs: false })

const attrs = useAttrs()
// Your `required` is checked on the selection (below), not on the typed text.
// The listbox carries the field's name, as in the APG combobox examples.
const listLabelledBy = () =>
  (attrs['aria-labelledby'] as string | undefined) ?? fieldControl.labelledBy()
const listLabel = () => (listLabelledBy() ? undefined : (attrs['aria-label'] as string | undefined))
const inputAttrs = perRender(() => {
  const { required: _required, ...rest } = attrs
  return rest
})
const rawProps = withDefaults(
  defineProps<
    {
      /** Options to choose from. Put `{ label, items }` entries among them to show options under a
       * group label, the same as Select. */
      items: ReadonlyArray<T | SelectGroupData<T>>
      /** Text shown in the input while it's empty. */
      placeholder?: string
      /** Lets you select several items. The model becomes an array, the panel stays open on pick, and
       * selections show as removable chips.
       * @default false
       */
      multiple?: boolean
      /** `multiple` only: how many chips show before the rest collapse into a "+N" chip. Unset, all show. */
      maxLabels?: number
      /** Disables the input and blocks interaction. @default false */
      disabled?: boolean
      /** Marks the field invalid. ORed with the nearest Field's `error` state. @default false */
      invalid?: boolean
      /** Input size. @default 'md' */
      size?: 'sm' | 'md' | 'lg'
      /** `'ghost'` drops the field's border and background, like Input's, for a field inline in a row
       * or toolbar. `'plain'` drops the whole frame, for a field inside your own frame.
       * @default 'outline' */
      variant?: 'outline' | 'ghost' | 'plain'
      /** Shows a spinner in place of an empty list, or below the rows while more load. @default false */
      loading?: boolean
      /** Shows a clear button once there's a selection or typed text; clearing empties both. @default false */
      clearable?: boolean
      /** `true`/`false` forces virtualization on/off; an object also tunes `itemSize`/`overscan`. Unset, it auto-virtualizes past 100 items. */
      virtualize?: boolean | SelectVirtualizeConfig
      /** Renders hidden `<input>`(s) so a plain `<form>` post carries the selection, repeating `name` when `multiple`. */
      name?: string
      /** How typed text filters `items`. `true` matches labels ignoring case and accents; a function
       * matches your way. `false` shows `items` as-is so you can filter them yourself.
       * @default true
       */
      filter?: ComboboxFilter<T>
      /** Lets typed text that isn't an item become the value, after a cancelable `@create`. Add it to
       * `items` yourself if it should become a real option.
       * @default false
       */
      allowCustom?: boolean
      /** `allowCustom` only: appends a `Create "…"` row whenever the typed text
       * isn't already an item's label. Customize it with `#create`.
       * @default true
       */
      createOption?: boolean
      /** `allowCustom` only: leaving the field with uncommitted text commits it
       * (reason `'blur'`). When `false`, the text reverts instead.
       * @default false
       */
      commitOnBlur?: boolean
      /** Leaving the field puts back the selected item's label, dropping half-typed text. Set `false`
       * for a search box, so what you typed stays when you click away. Escape still clears it.
       * @default true
       */
      revertOnBlur?: boolean
      /** What Tab commits before focus moves on. `'select'`: the highlighted row, once you type or move
       * the highlight with the keyboard. `'create'` (`allowCustom` only): the typed text, or the item it names.
       * Tab always moves focus on; with `multiple`, Enter commits and keeps it, for the next tag. */
      tabBehavior?: ComboboxTabBehavior
      /** Opens the panel on focus, before you type. Unset means on; set `false` to require typing first. */
      openOnFocus?: boolean
      /** Which side of the input the panel opens on. @default 'bottom' */
      side?: ComboboxSide
      /** How the panel aligns against the input along that side. @default 'start' */
      align?: ComboboxAlign
      /** Gap between the input and the panel, in pixels. @default 8 */
      sideOffset?: number
      /** Shifts the panel along the alignment axis, in pixels. @default 0 */
      alignOffset?: number
      /** Escape key closes the panel (and reverts uncommitted typing). @default true */
      closeOnEsc?: boolean
      /** Clicking outside the panel, or tabbing away, closes it. @default true */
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
       * Masks the panel's top/bottom edge as its content scrolls under it, signaling there's more.
       * @default true
       */
      scrollFade?: boolean
      /**
       * Caps the panel height in pixels; the list scrolls past it. The viewport limits it too, so
       * pass `Infinity` to fill the available space.
       * @default 320
       */
      maxPanelHeight?: number
      /**
       * The panel's width. `'trigger'` matches the field (at least 12rem); a width in px or any CSS
       * length (`'20rem'`) sets it. @default 'trigger'
       */
      panelWidth?: PanelWidth
      /**
       * How it moves. `false` skips all of it: the panel opening, the list easing to its new height as
       * you search, the clear button and the chips. An object moves the panel your way, like
       * Popover's: values for the `panel` part, `{ spring }`, or `enter` / `leave` hooks. `chips` does
       * the same for the chips (`{ chips: { initial: { chip: { opacity: 0, y: 4 } } } }`).
       * @default true
       */
      motion?: ComboboxMotion
      /** Class and style overrides for each part. */
      ui?: Partial<{
        root: UiPartValue
        input: UiPartValue
        /** The text drawn over the input, with a `#display` slot. */
        display: UiPartValue
        positioner: UiPartValue
        panel: UiPartValue
        header: UiPartValue
        list: UiPartValue
        option: UiPartValue
        group: UiPartValue
        groupLabel: UiPartValue
        empty: UiPartValue
        footer: UiPartValue
        /** The label inside each option, when you don't fill `#item`. */
        optionLabel: UiPartValue
        /** The clear button. */
        clear: UiPartValue
        /** The chevron at the end of the field. */
        chevron: UiPartValue
        /** The plus icon on the `Create "…"` row. */
        createIcon: UiPartValue
        /** The row of chips with `multiple`. */
        chips: UiPartValue
      }>
    } & {
      /** Selected value, or an array of values when `multiple`. @default null */
      modelValue?: string | number | (string | number)[] | null
      /** Read to tell a `v-model` from a starting value. */
      'onUpdate:modelValue'?: (value: string | number | (string | number)[] | null) => void
      /**
       * Input text. Holds the selected label in single mode; clears after each pick when `multiple`.
       * @default ''
       */
      query?: string
      /** Read to tell a `v-model:query` from a starting value. */
      'onUpdate:query'?: (value: string) => void
      /** Whether the panel is open. @default false */
      open?: boolean
      /** Read to tell a `v-model:open` from a starting value. */
      'onUpdate:open'?: (value: boolean) => void
    } & /* @vue-ignore */ InputAttrs<
        'disabled' | 'multiple' | 'name' | 'onChange' | 'onSelect' | 'placeholder' | 'size'
      >
  >(),
  {
    open: undefined,
    multiple: false,
    disabled: false,
    invalid: false,
    loading: false,
    clearable: false,
    filter: true,
    allowCustom: false,
    createOption: true,
    commitOnBlur: false,
    revertOnBlur: true,
    tabBehavior: undefined,
    virtualize: undefined,
    // Explicit undefined: distinguishes "not set" from "true".
    openOnFocus: undefined,
    side: 'bottom',
    align: 'start',
    sideOffset: 8,
    alignOffset: 0,
    closeOnEsc: true,
    closeOnOutside: true,
    closeOnHistoryBack: false,
    maxPanelHeight: 320,
    forceMount: false,
    teleportTo: 'body',
    scrollFade: true,
    motion: undefined,
  },
)
const model = useModelProp<string | number | (string | number)[] | null>(
  rawProps,
  'modelValue',
  (value) => emit('update:modelValue', value),
  () => null,
)
const query = useModelProp<string>(
  rawProps,
  'query',
  (value) => emit('update:query', value),
  () => '',
)
const open = useModelProp<boolean>(
  rawProps,
  'open',
  (value) => emit('update:open', value),
  () => false,
)
const props = withProviderDefaults(renderProps(rawProps), { size: 'md', motion: true })
// The clear button's Transition mounts the first time the button shows: as it is on the first
// render, entering when it comes later.
let clearOnce = false
let afterMount = false
onMounted(() => (afterMount = true))
const clearMounted = () =>
  (clearOnce ||= !!rawProps.clearable && !isDisabled() && (hasValue() || query.value.length > 0))
const valueSwap = useValueSwap(() => props.motion)

const emit = defineEmits<{
  /** Fires before the panel closes; `details.cancel()` keeps it open. */
  'open-change': [value: boolean, details: PopoverOpenChangeDetails]
  /** Fires when you change the value, including custom values, chip removal and clear. */
  change: [value: string | number | (string | number)[] | null]
  /** Fires when the list's last rows render, for loading more. Re-arms when the item count changes. */
  'reach-end': []
  /** Fires when you pick an item, including a pick that deselects it in `multiple` mode. */
  select: [item: T]
  /** Fires before the typed text commits as a custom value. Call `details.cancel()` to veto it,
   * for validation or an async create that sets the model itself. */
  create: [query: string, details: ComboboxCreateDetails]
  /** Fires when `modelValue` changes (`v-model`). */
  'update:modelValue': [value: string | number | (string | number)[] | null]
  /** Fires when `query` changes (`v-model:query`). */
  'update:query': [value: string]
  /** Fires when `open` changes (`v-model:open`). */
  'update:open': [value: boolean]
}>()

const chipsTransition = useChipTransition(
  () => rawProps.motion,
  () => !!props.motion,
  'combobox',
  'Combobox',
)

const slots = defineSlots<{
  /** Content at the start of the field, such as an icon. It comes before any chips, so it stays put as they come and go. */
  start(): unknown
  /** Content before the built-in clear button and chevron, inside Input's `#end`. */
  end(): unknown
  /**
   * Draws the typed text yourself over the field's own text, as Input's `#display`. With
   * `multiple`, it covers the query after the chips; the chips stay as they are.
   */
  display(props: { value: string; placeholder: string; focused: boolean }): unknown
  /** Content above the listbox, inside the popover panel. `count` and `total` support a result-count readout. */
  header(props: { count: number; total: number }): unknown
  /** Custom row content for each option. `query` is the trimmed typed text, for highlighting the match. */
  item(props: {
    item: T
    index: number
    active: boolean
    selected: boolean
    query: string
    /** The group this option sits in, if any. */
    group?: SelectGroupSlotData<T>
  }): unknown
  /** Override an option's text only; its tick stays. */
  label(props: { item: T }): unknown
  /** Custom content for a group's label. `group` is the object you passed, with your own fields;
   * `items` are its options still showing. Screen readers read this content as the group's name. */
  'group-label'(props: { group: SelectGroupSlotData<T>; items: T[] }): unknown
  /** Content of the `allowCustom` Create row. */
  create(props: { query: string; active: boolean }): unknown
  /** Replaces the text shown when no items match. */
  empty(): unknown
  /** Content below the listbox, inside the popover panel. */
  footer(): unknown
}>()

const messages = useMessages({ combobox: comboboxMessages })
const fieldControl = useFieldControl()
const isDisabled = () => props.disabled || fieldControl.disabled()
const isInvalid = () => props.invalid || fieldControl.invalid()

// True only once the user has actually typed - query also holds the selected item's label
// passively (mount-synced, or set by selectItem/onClear), and that shouldn't narrow the list
// down to a single row the moment the panel opens; only real keystrokes should filter.
const queryDirty = ref(false)

// Every option, groups flattened, for selection and lookups.
const options = computed<T[]>(() => flattenOptions(rawProps.items))
const trimmedQuery = () => query.value.trim()

function labelFor(value: string | number | (string | number)[] | null): string {
  if (Array.isArray(value)) return ''
  if (value == null)
    return (rawProps.items && options.value.find((option) => option.value === null)?.label) || ''
  const item =
    options.value.find((option) => option.value === value) ??
    chosen.value.find((option) => option.value === value)
  return item?.label ?? String(value)
}

function isSelected(item: T): boolean {
  if (rawProps.multiple)
    return Array.isArray(model.value) && model.value.includes(item.value as string | number)
  return (model.value ?? null) === item.value
}
// Filter full item list (not map raw values) so chips show current label on reload; a choice
// missing from `items` (a remote search's latest response) keeps the item it was picked from.
const chosen = useRememberedSelection(
  () => options.value,
  () =>
    new Set(
      rawProps.multiple
        ? Array.isArray(model.value)
          ? model.value
          : []
        : model.value == null
          ? []
          : [model.value as string | number],
    ),
  // Typed text that became a value has a chip too, or nobody could see it or take it out.
  (value) =>
    rawProps.multiple && rawProps.allowCustom ? ({ label: String(value), value } as T) : undefined,
)
// The chips, with `multiple` only.
const visibleChips = perRender<T[]>(() =>
  props.maxLabels != null ? chosen.value.slice(0, props.maxLabels) : chosen.value,
)
const hiddenChipCount = () =>
  props.maxLabels != null ? Math.max(0, chosen.value.length - props.maxLabels) : 0
const hasValue = () =>
  props.multiple ? Array.isArray(model.value) && model.value.length > 0 : model.value != null
// Same array-splice as selectItem (for toggle), just from chip removal.
function removeItem(item: T) {
  if (!Array.isArray(model.value)) return
  const next = model.value.filter((value) => value !== item.value)
  model.value = next
  emit('change', next)
}

const inputRef = useTemplateRef('inputRef')
const el = computed(() => inputRef.value?.el ?? null)
const inputEl = computed(() => inputRef.value?.inputEl ?? null)
// Removing the last focused chip puts focus back in the input.
provide(chipFocusFallbackKey, () => inputEl.value)
// Picked (not typed) text crossfades in like Select's, focused or not.
provide(inputPickedKey, () => !queryDirty.value)
useFormReset(model, () => inputEl.value)
const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.combobox,
  () => props.ui,
)
// Vapor's v-if fragment hides the panel from this component: hand the owner's scoped-CSS ids down.
useOwnerScope()
useRootScope(() => el.value)

const listboxId = useId()

const panel = useTemplateRef<ComboboxPanelExposed>('panel')
// The panel sets up once the pointer or focus reaches the field, or it opens: a field nobody
// touches never pays for it. Fetched from the first Combobox on the page.
const warmed = shallowRef(false)
const warm = () => (warmed.value = true)
let everWanted = false
// Once its code is here, too: a server leaves an open list to the browser.
const panelWanted = () =>
  (everWanted ||= open.value || !!props.forceMount || warmed.value) && part.ready.value
const part = panelPart()
const ComboboxPanel = part.component
onMounted(() => preloadParts(part))
let handed: ComboboxPanelField<T> | undefined
const panelField = () =>
  (handed ??= {
    props: rawProps as ComboboxPanelField<T>['props'],
    attrs,
    slots,
    open,
    query,
    queryDirty,
    model,
    options,
    listboxId,
    trigger: () => el.value,
    input: () => inputEl.value,
    labelledBy: listLabelledBy,
    label: listLabel,
    isSelected,
    select: selectItem,
    commitCustom,
    openChange: (value, details) => emit('open-change', value, details),
    reachEnd: () => emit('reach-end'),
  })
const cancelClose = () => panel.value?.cancelClose()
// Opened and closed before its panel is there: nothing to defer to.
function close() {
  if (panel.value) panel.value.close()
  else open.value = false
}

// Multiple: stays open, query clears; single: closes.
function selectItem(item: T) {
  if (props.multiple) {
    const current = Array.isArray(model.value) ? [...model.value] : []
    // A `null` choice is for a single pick ("Unassigned"); in a multiple list it's a value like any.
    const value = item.value as string | number
    const pos = current.indexOf(value)
    if (pos === -1) current.push(value)
    else current.splice(pos, 1)
    model.value = current
    query.value = ''
    queryDirty.value = false
    emit('select', item)
    emit('change', model.value)
    // Stays open (multiple mode)
    return
  }
  model.value = item.value
  // The pick shows over the typed text first, then crossfades to its label, as Select's does.
  queryDirty.value = false
  void nextTick(() => (query.value = item.label))
  emit('select', item)
  emit('change', model.value)
  close()
}

function commitCustom(reason: ComboboxCreateReason): boolean {
  const raw = trimmedQuery()
  if (!raw) return false
  let cancelled = false
  emit('create', raw, {
    reason,
    cancel: () => {
      cancelled = true
    },
  })
  if (cancelled) return false
  if (props.multiple) {
    const current = Array.isArray(model.value) ? [...model.value] : []
    if (!current.includes(raw)) current.push(raw)
    model.value = current
    query.value = ''
  } else {
    model.value = raw
    query.value = raw
  }
  queryDirty.value = false
  emit('change', model.value)
  if (!props.multiple && reason !== 'blur') close()
  return true
}

function revertQuery() {
  query.value = props.multiple ? '' : labelFor(model.value)
  queryDirty.value = false
}

const opensOnFocus = () => !isDisabled() && (props.openOnFocus ?? true)
let isFocused = false

// Resyncs query from an externally-changed model (mount, or a parent swap) - skipped while focused so it can't clobber in-progress typing, and skipped in `multiple` mode where query is search text, not a label.
watch(
  [model, () => rawProps.items],
  ([value]) => {
    if (props.multiple || isFocused) return
    query.value = labelFor(value)
    queryDirty.value = false
  },
  { immediate: true },
)

function onQueryInput() {
  if (isDisabled()) return
  queryDirty.value = true
  if (!open.value) open.value = true
}
function onInputFocus() {
  warm()
  isFocused = true
  // A dialog placing focus here isn't the user asking for the list.
  if (opensOnFocus() && !focusPlaced()) open.value = true
}
// Focus alone can't reopen an input that already has focus (after a pick or Escape).
function onInputClick() {
  if (opensOnFocus()) open.value = true
}
function onInputBlur(event?: FocusEvent) {
  isFocused = false
  // Focus leaving for good (Tab, programmatic) closes the panel too; focus moving INTO it (a #footer button) doesn't.
  const next = event?.relatedTarget as Node | null | undefined
  if (props.closeOnOutside && !(next && panel.value?.panelEl?.contains(next))) close()
  // Multiple: query is search text, not committed label; chips are source of truth.
  if (props.multiple ? !trimmedQuery() : query.value === labelFor(model.value)) return
  if (props.allowCustom && props.commitOnBlur && commitCustom('blur')) return
  if (props.revertOnBlur) revertQuery()
}

function onInputKeydown(event: KeyboardEvent) {
  // Keys that pick or end an IME composition belong to the input method.
  if (isDisabled() || isComposing(event)) return
  // usePopover's capture-phase listener has already closed the panel by now, so this can't sit behind the `open` check below.
  if (event.key === 'Escape') {
    if (props.closeOnEsc && queryDirty.value) revertQuery()
    // Before its panel is there, nothing else has closed it.
    if (props.closeOnEsc && open.value && !panel.value) {
      event.preventDefault()
      close()
    }
    return
  }
  // Backspace on empty query removes last chip (tag-input convention).
  if (props.multiple && event.key === 'Backspace' && query.value === '') {
    const current = Array.isArray(model.value) ? model.value : []
    if (current.length > 0) {
      event.preventDefault()
      const next = current.slice(0, -1)
      model.value = next
      emit('change', next)
    }
    return
  }
  if (event.key === 'Tab') {
    onTab()
    return
  }
  if (!open.value) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      open.value = true
    }
    return
  }
  if (event.key === 'Enter') event.preventDefault()
  if (panel.value) panel.value.onKeydown(event)
  // Entered before the panel's code arrived: what's typed still counts.
  else if (event.key === 'Enter' && props.allowCustom) commitCustom('enter')
}

// Never preventDefault: focus still moves on, this only decides what's committed first.
function onTab() {
  if (props.tabBehavior === 'select') {
    if (open.value) panel.value?.onTab()
  } else if (props.tabBehavior === 'create') {
    if (!props.allowCustom || !queryDirty.value || !trimmedQuery()) return
    const nq = normalizeText(trimmedQuery())
    const named = options.value.find((item) => !item.disabled && normalizeText(item.label) === nq)
    if (!named) commitCustom('tab')
    else if (props.multiple && isSelected(named)) revertQuery()
    else selectItem(named)
  }
}

function onChevronClick() {
  if (isDisabled()) return
  if (open.value) {
    close()
    return
  }
  open.value = true
  inputEl.value?.focus()
}

function onClear(event: MouseEvent) {
  event.preventDefault()
  model.value = props.multiple ? [] : null
  query.value = ''
  queryDirty.value = false
  emit('change', model.value)
  inputEl.value?.focus()
}

const innerUi = computed(() => ({
  root: resolveUiPart(
    cx,
    themedUi()?.root,
    rawProps.multiple && rawProps.maxLabels == null && 'ui-combobox-input--wrap',
  ),
  input: themedUi()?.input,
  display: resolveUiPart(cx, themedUi()?.display, 'ui-combobox-display'),
}))
const uiParts = perRender(() => {
  const ui = themedUi()
  return {
    clear: ui?.clear == null ? PLAIN.clear : resolveUiPart(cx, ui?.clear, 'ui-combobox-clear'),
    chevron:
      ui?.chevron == null ? PLAIN.chevron : resolveUiPart(cx, ui?.chevron, 'ui-combobox-chevron'),
    chips: ui?.chips == null ? PLAIN.chips : resolveUiPart(cx, ui?.chips, 'ui-combobox-chips'),
  }
})

defineExpose({
  /** Root element (the input's frame). */
  el,
  /** Native `<input>` element. */
  inputEl,
  /** Panel element (null while closed). */
  get panelEl(): HTMLElement | null {
    return panel.value?.panelEl ?? null
  },
  /** Positioning wrapper around the panel (null while closed). */
  get positionerEl(): HTMLElement | null {
    return panel.value?.positionerEl ?? null
  },
  /** Scrollable listbox element (null while closed). */
  get listEl(): HTMLElement | null {
    return panel.value?.listEl ?? null
  },
  /** The hover and keyboard highlight, sliding between options (null while closed). With `motion: false` it moves at once, for your own animation. */
  get highlightEl(): HTMLElement | null {
    return panel.value?.highlightEl ?? null
  },
  /** Resolved placement after flipping, e.g. `'bottom-start'`. */
  get placement(): Placement {
    return panel.value?.placement ?? 'bottom'
  },
  /** Inline positioning styles applied to the positioner. */
  get positionerStyle(): Record<string, string> {
    return panel.value?.positionerStyle ?? HIDDEN_STYLE
  },
  /** True while a `beforeClose` close is pending. */
  get isClosing(): boolean {
    return panel.value?.isClosing ?? false
  },
  /** Opens the panel (no-op while disabled). */
  open: () => {
    if (!isDisabled()) open.value = true
  },
  /** Closes the panel, running `@open-change` and `beforeClose` first. */
  close,
  /** Cancels a close pending in `beforeClose` and keeps the panel open. */
  cancelClose,
  /** Index of the highlighted row in the list (-1 for none). */
  get activeIndex(): number {
    return panel.value?.activeIndex ?? -1
  },
  /** Scrolls the list to the row at `index`. */
  scrollToIndex: (index: number, align?: ScrollAlign): void =>
    panel.value?.scrollToIndex(index, align),
})
</script>
