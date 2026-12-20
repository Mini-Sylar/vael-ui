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
    v-bind="inputAttrs"
    v-model="query"
    :placeholder="placeholder"
    :size="props.size"
    :variant="props.variant"
    :disabled="disabled"
    :invalid="isInvalid"
    :animated="!!props.motion && valueSwap() && !multiple"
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
    @pointerenter="loadPanel"
    @blur="onInputBlur"
    @click="onInputClick"
  >
    <template v-if="multiple || $slots.start" #start>
      <!-- Yours first, so an icon stays at the start of the field however many chips follow it. -->
      <slot name="start" />
      <!-- v-if="multiple" not && selectedItems.length: empty wrapper keeps last chip's leave transition -->
      <TransitionGroup
        v-bind="chipsTransition"
        :data-motion="props.motion ? undefined : 'off'"
        v-if="multiple"
        tag="span"
        :class="uiParts.chips.class"
        :style="uiParts.chips.style"
      >
        <Chip
          v-for="item in visibleChips"
          :key="item.value ?? ''"
          :label="item.label"
          removable
          :disabled="isDisabled"
          @remove="removeItem(item)"
        />
        <span
          v-if="hiddenChipCount > 0"
          key="__overflow"
          class="ui-chip ui-chip--md ui-select-chip--overflow"
        >
          +{{ hiddenChipCount }}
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
          v-if="clearable && !isDisabled && (hasValue || query.length > 0)"
          type="button"
          :class="uiParts.clear.class"
          :style="uiParts.clear.style"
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
        :class="uiParts.chevron.class"
        :style="uiParts.chevron.style"
        :data-motion="props.motion ? undefined : 'off'"
        :aria-label="messages.combobox.toggle"
        :aria-expanded="open"
        :disabled="isDisabled"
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

  <Teleport v-if="panelMounted" :to="teleportTo">
    <BaseTransition v-bind="transitionProps({ name: 'ui-select', appear: true }, panelTransition)">
      <div
        v-if="(forceMount || open) && selectListBody.ready.value"
        v-show="open"
        ref="positioner"
        :class="uiParts.positioner.class"
        :style="[shownStyle, { zIndex }, uiParts.positioner.style]"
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
          v-bind="panelAttrs"
        >
          <div v-if="$slots.header" :class="uiParts.header.class" :style="uiParts.header.style">
            <slot name="header" :count="filteredItems.length" :total="options.length" />
          </div>
          <!-- v-memo: this component re-renders as you type and as the panel is placed; the list only with its own inputs. -->
          <SelectListBody
            ref="listBody"
            v-memo="[
              listItems,
              listSections,
              virtualizeConfig,
              effectiveOverscan,
              listUi,
              listboxId,
              multiple,
              loading,
              scrollFade,
              !!props.motion,
              emptyText(),
              $slots.item,
              $slots.label,
              $slots.create,
              showCreateRow,
              $slots['group-label'],
              $slots.empty,
              listLabelledBy(),
              listLabel(),
            ]"
            :aria-labelledby="listLabelledBy()"
            :aria-label="listLabel()"
            :items="listItems"
            :get-label="(item: T) => item.label"
            :is-selected="isSelected"
            :highlight="highlight"
            :track-active="!!($slots.item || $slots.create)"
            :listbox-id="listboxId"
            :multiple="multiple"
            :loading="loading"
            :empty-text="emptyText()"
            :item-size="virtualizeConfig?.itemSize"
            :windowed="!!virtualizeConfig"
            :overscan="effectiveOverscan"
            :scroll-fade="scrollFade"
            :motion="!!props.motion"
            :sections="listSections"
            :ui="listUi"
            @select="(item: T, index: number) => selectItem(item, index)"
            @hover="point"
            @reach-end="emit('reach-end')"
          >
            <!-- Passed only when a row needs it: without it the list draws its lean default rows. -->
            <template v-if="$slots.item || $slots.create || showCreateRow" #item="slotProps">
              <slot
                v-if="isCreateRow(slotProps.item)"
                name="create"
                :query="trimmedQuery"
                :active="slotProps.active"
              >
                <svg
                  :class="uiParts.createIcon.class"
                  :style="uiParts.createIcon.style"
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
                <span class="ui-select-option-label">{{ createLabel }}</span>
              </slot>
              <!-- No `#item` slot: this renders nothing, and the list draws its own row. -->
              <slot v-else-if="$slots.item" name="item" v-bind="slotProps" :query="trimmedQuery" />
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
          <div v-if="$slots.footer" :class="uiParts.footer.class" :style="uiParts.footer.style">
            <slot name="footer" />
          </div>
        </div>
      </div>
    </BaseTransition>
  </Teleport>

  <template v-if="name">
    <input
      v-if="!multiple"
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
    :control="() => inputEl"
    :disabled="isDisabled"
  />
</template>

<script lang="ts">
import { useActiveDescendant } from '../../composables/useActiveDescendant'
import { useValueSwap } from '../../composables/valueSwap'
import { panelWidthStyle } from '../../composables/panelWidth'
import type { PanelWidth } from '../../composables/panelWidth'
import type { Side } from '@floating-ui/dom'
import type { Align } from '../../composables/useFloatingPosition'
import type {
  SelectGroupData,
  SelectGroupSlotData,
  SelectItemData,
  SelectChoice,
  SelectListSection,
} from '../internal/SelectListBody.vue'
import type { SelectVirtualizeConfig } from '../Select/Select.vue'
// Shared by every Combobox in the app, so loaded from module scope: made inside one instance's setup,
// it'd keep that instance (and its page) alive for good.
const loadListBody = () => import('../internal/SelectListBody.vue')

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
import { watchRendered } from '../../composables/watchRendered'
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
  defineAsyncComponent,
  getCurrentScope,
  inject,
  nextTick,
  onMounted,
  provide,
  ref,
  useAttrs,
  useId,
  useTemplateRef,
  watch,
} from 'vue'
import { transitionProps } from '../../motion/transitionProps'
import { useAttrListeners } from '../../composables/forwardedListeners'
import Input from '../Input/Input.vue'
import { usePopover } from '../../composables/usePopover'
import { createLater } from '../../motion/later'
import { clipUntilPlaced, useSelectPanelMotion } from '../../composables/useSelectPanelMotion'
import { useChipTransition } from '../../composables/useChipTransition'
import type { PopoverOpenChangeDetails } from '../../composables/usePopover'
import { useListbox } from '../../composables/useListbox'
import type { ScrollAlign } from '../../composables/useVirtualizer'
import { formAttr, nativeRequired, useFieldControl } from '../../composables/useFieldControl'
import { isComposing } from '../../composables/useLayerStack'
import { useFormReset } from '../../composables/useFormReset'
import { useClassMerge, resolveUiPart } from '../../classes'
import type { UiPartValue } from '../../classes'
import { themeScopeKey, useThemedUi } from '../../theme'
import { useOwnerScope, useRootScope } from '../../composables/ownerScope'
import { inputPickedKey } from '../../composables/inputPicked'
import { useMessages, comboboxMessages } from '../../messages'
import { normalizeText } from '../../composables/normalizeText'
import { lazyComponent, preloadParts } from '../../composables/lazyComponent'
import RequiredInput from '../internal/RequiredInput.vue'
import { flattenOptions, groupSections, holdTicks, isGroup } from '../../composables/selectGroups'
import Chip from '../Chip/Chip.vue'
import { chipFocusFallbackKey } from '../Chip/chipTypes'

defineOptions({ inheritAttrs: false })

const attrs = useAttrs()
// The input already gets every attr; id, aria-* and data-* belong to it alone,
// so the panel skips them rather than duplicating the id or the label.
const isTriggerAttr = (key: string) =>
  key === 'id' || key.startsWith('aria-') || key.startsWith('data-')
const panelOwnAttrs = computed(() =>
  Object.fromEntries(
    Object.entries(attrs).filter(
      ([key]) => !isTriggerAttr(key) && key !== 'required' && key !== 'form',
    ),
  ),
)
// Your `required` is checked on the selection (below), not on the typed text.
// The listbox carries the field's name, as in the APG combobox examples.
const listLabelledBy = () =>
  (attrs['aria-labelledby'] as string | undefined) ?? fieldControl.labelledBy()
const listLabel = () => (listLabelledBy() ? undefined : (attrs['aria-label'] as string | undefined))
const inputAttrs = computed(() => {
  const { required: _required, ...rest } = attrs
  return rest
})
const panelAttrs = useAttrListeners(
  () => panelEl.value,
  () => panelOwnAttrs.value,
)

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
const props = withProviderDefaults(rawProps, { size: 'md', motion: true })
// The clear button's Transition mounts the first time the button shows: as it is on the first
// render, entering when it comes later.
let clearOnce = false
let afterMount = false
onMounted(() => (afterMount = true))
const clearMounted = () =>
  (clearOnce ||=
    !!rawProps.clearable && !isDisabled.value && (hasValue.value || query.value.length > 0))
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

defineSlots<{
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
const isDisabled = computed(() => props.disabled || fieldControl.disabled())
const isInvalid = computed(() => props.invalid || fieldControl.invalid())

// True only once the user has actually typed - query also holds the selected item's label
// passively (mount-synced, or set by selectItem/onClear), and that shouldn't narrow the list
// down to a single row the moment the panel opens; only real keystrokes should filter.
const queryDirty = ref(false)
// Arrow/Home/End since the panel opened — tabBehavior 'select' treats that as intent, like typing.
const keyboardNavigated = ref(false)

const hasGroups = computed(() => props.items.some(isGroup))
// Every option, groups flattened, for selection and lookups.
const options = computed<T[]>(() => flattenOptions(props.items))
function matcher(): (item: T) => boolean {
  const q = query.value.trim()
  if (props.filter === false || !queryDirty.value || !q) return () => true
  const filter = props.filter
  if (typeof filter === 'function') return (item) => filter(item, q)
  const nq = normalizeText(q)
  return (item) => normalizeText(item.label).includes(nq)
}
const filtered = computed(() => groupSections(props.items, matcher()))
const filteredItems = computed<T[]>(() => filtered.value.items)

const CREATE_ROW = Symbol('combobox-create-row')
function isCreateRow(item: T): boolean {
  return (item as { [CREATE_ROW]?: true })[CREATE_ROW] === true
}
const trimmedQuery = computed(() => query.value.trim())
// Nothing matches what you typed: it says what, as a search does.
const emptyText = () =>
  queryDirty.value && trimmedQuery.value
    ? messages.value.combobox.emptyFor.replace('{query}', trimmedQuery.value)
    : messages.value.combobox.empty
const showCreateRow = computed(() => {
  if (!props.allowCustom || !props.createOption || !queryDirty.value || props.loading) return false
  const raw = trimmedQuery.value
  if (!raw) return false
  const nq = normalizeText(raw)
  if (options.value.some((item) => normalizeText(item.label) === nq)) return false
  if (props.multiple) return !(Array.isArray(model.value) && model.value.includes(raw))
  return model.value !== raw
})
const listItems = computed<T[]>(() =>
  showCreateRow.value
    ? [
        ...filteredItems.value,
        {
          label: trimmedQuery.value,
          value: trimmedQuery.value,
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
const createLabel = computed(() =>
  messages.value.combobox.create.replace('{query}', trimmedQuery.value),
)

function labelFor(value: string | number | (string | number)[] | null): string {
  if (Array.isArray(value)) return ''
  if (value == null)
    return (props.items && options.value.find((option) => option.value === null)?.label) || ''
  const item =
    options.value.find((option) => option.value === value) ??
    chosen.value.find((option) => option.value === value)
  return item?.label ?? String(value)
}

function isSelected(item: T): boolean {
  if (isCreateRow(item)) return false
  if (props.multiple)
    return Array.isArray(model.value) && model.value.includes(item.value as string | number)
  return (model.value ?? null) === item.value
}
// Filter full item list (not map raw values) so chips show current label on reload; a choice
// missing from `items` (a remote search's latest response) keeps the item it was picked from.
const chosen = useRememberedSelection(
  () => options.value.filter((item) => !isCreateRow(item)),
  () =>
    new Set(
      props.multiple
        ? Array.isArray(model.value)
          ? model.value
          : []
        : model.value == null
          ? []
          : [model.value as string | number],
    ),
)
const selectedItems = computed<T[]>(() => (props.multiple ? chosen.value : []))
const visibleChips = computed<T[]>(() =>
  props.maxLabels != null ? selectedItems.value.slice(0, props.maxLabels) : selectedItems.value,
)
const hiddenChipCount = computed(() =>
  props.maxLabels != null ? Math.max(0, selectedItems.value.length - props.maxLabels) : 0,
)
const hasValue = computed(() =>
  props.multiple ? Array.isArray(model.value) && model.value.length > 0 : model.value != null,
)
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
const positionerEl = useTemplateRef<HTMLElement>('positioner')
const panelEl = useTemplateRef<HTMLElement>('panel')
// The panel's positioning, motion and dismissal watchers start at its first load, not at mount.
const panelSetup = createLater()
const panelTransition = useSelectPanelMotion({
  name: 'Combobox',
  key: 'combobox',
  motion: () => props.motion,
  positioner: () => positionerEl.value,
  panel: () => panelEl.value,
  trigger: () => el.value,
  placed: () => positionerStyle.value.visibility === 'visible',
  later: panelSetup,
})
// Same manual-shape rationale as Select.vue's own listBody ref.
const listBody = useTemplateRef<{
  listEl: HTMLElement | null
  indicatorEl: HTMLElement | null
  scrollToIndex: (index: number, align?: ScrollAlign) => void
}>('listBody')

const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.combobox,
  () => props.ui,
)
const themeScope = inject(themeScopeKey, undefined)
// A consumer's scoped CSS reaches the teleported panel.
useOwnerScope(
  () => positionerEl.value,
  () => panelEl.value,
  '.ui-select-header,.ui-select-filter,.ui-select-search-icon,.ui-select-body,.ui-select-empty,.ui-select-group,.ui-select-group-label,.ui-select-option,.ui-select-footer,.ui-combobox-create-icon',
)
useRootScope(() => el.value)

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
  triggerEl: el,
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
const shownStyle = clipUntilPlaced(positionerStyle)

// Same shared-layer-stack stacking as Popover.vue/Dialog.vue - see Popover's own comment.
const zIndex = computed(() => `calc(var(--ui-z-dialog, 50) + ${Math.max(0, layerIndex())})`)

const listboxId = useId()

// Multiple: stays open, query clears; single: closes.
function selectItem(item: T, index: number, createReason: ComboboxCreateReason = 'option') {
  if (isCreateRow(item)) {
    commitCustom(createReason)
    return
  }
  if (item.disabled) return
  holdTicks(listboxId, index)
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
  const raw = trimmedQuery.value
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
  onSelect: (item, index) => selectItem(item, index),
  onActiveChange: (index) => listBody.value?.scrollToIndex(index),
  listboxId,
})

// Held in a stable object, with the active id written to the element: a highlight move re-renders nothing here.
const highlight = { current: activeIndex }
// The panel's Teleport and Transition wait for the first open; closed, it skips them.
// The list loads apart, from mount, or as the pointer or focus reaches the field;
// opened before it has, the panel waits and comes in with it.
const selectListBody = lazyComponent('SelectListBody', () => defineAsyncComponent(loadListBody))
const SelectListBody = selectListBody.component
// What only an open list needs is watched from the panel's first load (an open, or the pointer or
// focus reaching the field), not from every mount.
const setupScope = getCurrentScope()
let listWatched = false
let listWanted = false
let listReady = false
function loadPanel() {
  panelSetup.start()
  if (!listWatched) {
    if (listReady) watchOpenList()
    else listWanted = true
  }
  void selectListBody.load()
}
watchRendered(
  () => open.value,
  (isOpen) => {
    if (!isOpen) return
    keyboardNavigated.value = false
    loadPanel()
  },
  { immediate: true },
)
if (props.forceMount) loadPanel()
onMounted(() => preloadParts(selectListBody))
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

// Priority: a row whose label IS the typed text, then the current selection, then the first
// enabled row. `multiple` has no single selection to re-focus, so it skips the middle step.
function computeInitialActive(): number {
  const list = listItems.value
  if (queryDirty.value && trimmedQuery.value) {
    const nq = normalizeText(trimmedQuery.value)
    const exact = list.findIndex(
      (item) => !item.disabled && !isCreateRow(item) && normalizeText(item.label) === nq,
    )
    if (exact >= 0) return exact
  }
  if (!props.multiple && model.value != null) {
    const index = list.findIndex((item) => !item.disabled && item.value === model.value)
    if (index >= 0) return index
  }
  return list.findIndex((item) => !item.disabled)
}

const openOnFocusResolved = computed(() => props.openOnFocus ?? true)
const isFocused = ref(false)

// Resyncs query from an externally-changed model (mount, or a parent swap) - skipped while focused so it can't clobber in-progress typing, and skipped in `multiple` mode where query is search text, not a label.
watch(
  [model, () => props.items],
  ([value]) => {
    if (props.multiple || isFocused.value) return
    query.value = labelFor(value)
    queryDirty.value = false
  },
  { immediate: true },
)

function onQueryInput() {
  if (isDisabled.value) return
  queryDirty.value = true
  if (!open.value) open.value = true
}
function onInputFocus() {
  loadPanel()
  isFocused.value = true
  // A dialog placing focus here isn't the user asking for the list.
  if (!isDisabled.value && openOnFocusResolved.value && !focusPlaced()) open.value = true
}
// Focus alone can't reopen an input that already has focus (after a pick or Escape).
function onInputClick() {
  if (!isDisabled.value && openOnFocusResolved.value) open.value = true
}
function onInputBlur(event?: FocusEvent) {
  isFocused.value = false
  // Focus leaving for good (Tab, programmatic) closes the panel too; focus moving INTO it (a #footer button) doesn't.
  const next = event?.relatedTarget as Node | null | undefined
  if (props.closeOnOutside && !(next && panelEl.value?.contains(next))) close()
  // Multiple: query is search text, not committed label; chips are source of truth.
  if (props.multiple ? !trimmedQuery.value : query.value === labelFor(model.value)) return
  if (props.allowCustom && props.commitOnBlur && commitCustom('blur')) return
  if (props.revertOnBlur) revertQuery()
}

function onInputKeydown(event: KeyboardEvent) {
  // Keys that pick or end an IME composition belong to the input method.
  if (isDisabled.value || isComposing(event)) return
  // usePopover's capture-phase listener has already closed the panel by now, so this can't sit behind the `open` check below.
  if (event.key === 'Escape') {
    if (props.closeOnEsc && queryDirty.value) revertQuery()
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
  if (event.key === 'Enter') {
    event.preventDefault()
    const active = listItems.value[activeIndex.value]
    if (active) selectItem(active, activeIndex.value)
    else if (props.allowCustom) commitCustom('enter')
    return
  }
  if (
    event.key === 'ArrowDown' ||
    event.key === 'ArrowUp' ||
    event.key === 'Home' ||
    event.key === 'End'
  ) {
    keyboardNavigated.value = true
    listboxKeydown(event)
  }
}

// Never preventDefault: focus still moves on, this only decides what's committed first.
function onTab() {
  if (props.tabBehavior === 'select') {
    if (!open.value || !(queryDirty.value || keyboardNavigated.value)) return
    const active = listItems.value[activeIndex.value]
    if (!active || active.disabled || (props.multiple && isSelected(active))) return
    selectItem(active, activeIndex.value, 'tab')
  } else if (props.tabBehavior === 'create') {
    if (!props.allowCustom || !queryDirty.value || !trimmedQuery.value) return
    const nq = normalizeText(trimmedQuery.value)
    const named = options.value.find((item) => !item.disabled && normalizeText(item.label) === nq)
    if (!named) commitCustom('tab')
    else if (props.multiple && isSelected(named)) revertQuery()
    else selectItem(named, -1)
  }
}

function onChevronClick() {
  if (isDisabled.value) return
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

// Center active row on initial open only (re-center on every keystroke would fight typing)
function watchOpenList() {
  listWatched = true
  setupScope?.run(() => {
    useActiveDescendant(
      () => inputEl.value,
      () => (open.value ? activeId.value : undefined),
    )
    watch(
      () => open.value && positionerStyle.value.visibility === 'visible',
      (ready) => {
        if (!ready) return
        nextTick(() => {
          const initial = computeInitialActive()
          setActive(initial)
          const selectedIndex =
            !props.multiple && model.value != null
              ? filteredItems.value.findIndex((item) => item.value === model.value)
              : -1
          if (selectedIndex >= 0) listBody.value?.scrollToIndex(selectedIndex, 'center')
        })
      },
    )
    watch(listItems, () => {
      if (open.value) setActive(computeInitialActive())
    })
  })
}
// Asked for during setup (open from the start, force-mount): made now, after what it reads.
listReady = true
if (listWanted) watchOpenList()

const AUTO_VIRTUALIZE_THRESHOLD = 100
const DEFAULT_OVERSCAN = 8
const virtualizeConfig = computed<SelectVirtualizeConfig | null>(() => {
  if (props.virtualize === false) return null
  if (props.virtualize === true) return {}
  if (props.virtualize && typeof props.virtualize === 'object') return props.virtualize
  return filteredItems.value.length > AUTO_VIRTUALIZE_THRESHOLD ? {} : null
})
const effectiveOverscan = computed(() =>
  virtualizeConfig.value
    ? (virtualizeConfig.value.overscan ?? DEFAULT_OVERSCAN)
    : listItems.value.length,
)

// Capped from its first layout: before it's placed, a long list would lay out at its full height.
const panelMaxHeightStyle = computed(() => ({
  maxHeight: `${maxHeight.value ?? props.maxPanelHeight}px`,
}))

const innerUi = computed(() => ({
  root: resolveUiPart(
    cx,
    themedUi()?.root,
    props.multiple && props.maxLabels == null && 'ui-combobox-input--wrap',
  ),
  input: themedUi()?.input,
}))
// Parts that follow only the theme and `ui`, resolved in one pass.
const uiParts = computed(() => {
  const ui = themedUi()
  return {
    positioner: resolveUiPart(cx, ui?.positioner, 'ui-select-positioner', 'ui-combobox-positioner'),
    clear: resolveUiPart(cx, ui?.clear, 'ui-combobox-clear'),
    chevron: resolveUiPart(cx, ui?.chevron, 'ui-combobox-chevron'),
    createIcon: resolveUiPart(cx, ui?.createIcon, 'ui-combobox-create-icon'),
    chips: resolveUiPart(cx, ui?.chips, 'ui-combobox-chips'),
    panel: resolveUiPart(cx, ui?.panel, 'ui-select-panel', 'ui-combobox-panel'),
    header: resolveUiPart(cx, ui?.header, 'ui-select-header', 'ui-combobox-header'),
    footer: resolveUiPart(cx, ui?.footer, 'ui-select-footer', 'ui-combobox-footer'),
  }
})

const resolvedSide = computed(() => placement.value.split('-')[0] as ComboboxSide)
const resolvedAlign = computed<ComboboxAlign>(() => {
  const align = placement.value.split('-')[1]
  return align === 'start' || align === 'end' ? align : 'center'
})

const listEl = computed(() => listBody.value?.listEl ?? null)
const indicatorEl = computed(() => listBody.value?.indicatorEl ?? null)
function scrollToIndex(index: number, align?: ScrollAlign) {
  listBody.value?.scrollToIndex(index, align)
}

defineExpose({
  /** Root element (the input's frame). */
  el,
  /** Native `<input>` element. */
  inputEl,
  /** Panel element (null while closed). */
  panelEl,
  /** Positioning wrapper around the panel (null while closed). */
  positionerEl,
  /** Scrollable listbox element (null while closed). */
  listEl,
  /** The hover and keyboard highlight, sliding between options (null while closed). With `motion: false` it moves at once, for your own animation. */
  highlightEl: indicatorEl,
  /** Resolved placement after flipping, e.g. `'bottom-start'`. */
  placement,
  /** Inline positioning styles applied to the positioner. */
  positionerStyle,
  /** True while a `beforeClose` close is pending. */
  isClosing,
  /** Opens the panel (no-op while disabled). */
  open: () => {
    if (!isDisabled.value) open.value = true
  },
  /** Closes the panel, running `@open-change` and `beforeClose` first. */
  close,
  /** Cancels a close pending in `beforeClose` and keeps the panel open. */
  cancelClose,
  /** Index of the highlighted row in the list (-1 for none). */
  activeIndex,
  /** Scrolls the list to the row at `index`. */
  scrollToIndex,
})
</script>
