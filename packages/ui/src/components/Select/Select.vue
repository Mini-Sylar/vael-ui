<template>
  <!-- The clear button sits beside the combobox, not in it; a press on the frame focuses the combobox. -->
  <div
    v-if="!outside.is()"
    ref="frameEl"
    :data-ui-frame="own().size"
    :class="rootPart().class"
    :style="[rootPart().style, attrs.style as never]"
    tabindex="-1"
    :data-state="open ? 'open' : 'closed'"
    :data-invalid="isInvalid() || undefined"
    :data-disabled="isDisabled() || undefined"
    @click="onTriggerClick"
    @focus="focusControl"
    @focusin="onTriggerFocusin"
    :onFocusout="attrs.onFocus || attrs.onBlur ? focusEvents.onFocusout : undefined"
    @pointerenter="warm"
  >
    <!-- Start and end sit outside the combobox, so they don't join its accessible name. -->
    <span
      v-if="$slots.start"
      :class="triggerParts().start.class"
      :style="triggerParts().start.style"
      ><slot name="start"
    /></span>
    <div
      ref="controlEl"
      :class="triggerParts().control.class"
      :style="triggerParts().control.style"
      role="combobox"
      :id="fieldControl.id"
      v-bind="triggerAttrs()"
      :tabindex="isDisabled() ? -1 : 0"
      :aria-disabled="isDisabled() || undefined"
      :aria-readonly="own().readonly || undefined"
      aria-haspopup="listbox"
      :aria-expanded="open"
      :aria-controls="listboxId"
      :aria-describedby="fieldControl.describedBy()"
      :aria-labelledby="
        (attrs['aria-labelledby'] as string | undefined) ?? fieldControl.labelledBy()
      "
      :aria-invalid="isInvalid() || undefined"
      :aria-required="fieldControl.required() || undefined"
      @keydown="onTriggerKeydown"
      :onFocus="fieldControl.inField ? fieldControl.onFocus : undefined"
      :onBlur="fieldControl.inField ? fieldControl.onBlur : undefined"
    >
      <span ref="valueEl" :class="triggerParts().value.class" :style="triggerParts().value.style">
        <slot name="value" :selected="selectedForSlot()">
          <!-- The placeholder is the same text element, so the first choice crossfades in too. -->
          <template v-if="!own().multiple || own().display === 'text'">
            <component
              :is="valueAnimated"
              v-if="valueAnimated"
              :class="isEmpty() && triggerParts().placeholder.class"
              :style="isEmpty() ? triggerParts().placeholder.style : undefined"
              :value="valueShown"
              :motion="valueMotion()"
            />
            <span
              v-else
              class="ui-animated-text"
              :class="isEmpty() && triggerParts().placeholder.class"
              :style="isEmpty() ? triggerParts().placeholder.style : undefined"
              :data-motion="valueMotion() ? undefined : 'off'"
              ><span class="ui-animated-text-value">{{ valueShown }}</span></span
            >
          </template>
          <span
            v-else-if="isEmpty() && own().display === 'count'"
            :class="triggerParts().placeholder.class"
            :style="triggerParts().placeholder.style"
            >{{ own().placeholder }}</span
          >
          <span v-else-if="own().display === 'count'">{{ selectedCountLabel() }}</span>
          <!-- The chips group stays mounted when the last chip goes, so it leaves like the others
               instead of being unmounted with its group; the placeholder slides in behind it. -->
          <template v-else>
            <TransitionGroup
              v-bind="chipsTransition"
              :data-motion="motionOn() ? undefined : 'off'"
              tag="span"
              :class="triggerParts().chips.class"
              :style="triggerParts().chips.style"
            >
              <Chip
                v-for="item in visibleChips()"
                :key="item.value ?? ''"
                :label="item.label"
                :removable="!own().readonly"
                :disabled="isDisabled()"
                @remove="removeChip(item)"
              />
              <span
                v-if="hiddenChipCount() > 0"
                key="__overflow"
                class="ui-chip ui-chip--md ui-select-chip--overflow"
              >
                +{{ hiddenChipCount() }}
              </span>
            </TransitionGroup>
            <span
              v-if="isEmpty()"
              :class="triggerParts().placeholder.class"
              :style="triggerParts().placeholder.style"
              >{{ own().placeholder }}</span
            >
          </template>
        </slot>
      </span>
    </div>
    <span v-if="$slots.end" :class="triggerParts().end.class" :style="triggerParts().end.style"
      ><slot name="end"
    /></span>
    <BaseTransition
      v-if="clearMounted()"
      v-bind="
        transitionProps({
          name: 'ui-clear',
          appear: afterMount,
          css: motionOn(),
          onEnter: measureClearSpace,
          onLeave: startClearLeave,
          onLeaveCancelled: resetLeaveStyles,
        })
      "
    >
      <button
        v-if="own().clearable && !isEmpty() && !isDisabled() && !own().readonly"
        type="button"
        :class="triggerParts().clear.class"
        :style="triggerParts().clear.style"
        :aria-label="messages.select.clear"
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
    <span
      v-if="!own().readonly"
      :class="triggerParts().chevron.class"
      :style="triggerParts().chevron.style"
      :data-motion="motionOn() ? undefined : 'off'"
      aria-hidden="true"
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
    </span>
  </div>

  <!-- The panel sets up on the first touch or open: closed, a Select costs its trigger. -->
  <SelectPanel
    v-if="panelWanted()"
    ref="panel"
    v-model:open="open"
    v-model:query="query"
    :items="items"
    :total="options.length"
    :is-selected="isSelected"
    :multiple="multiple"
    :loading="loading"
    :virtualize="virtualize"
    :filter="filter"
    :filter-placeholder="filterPlaceholder"
    :side="side"
    :align="align"
    :side-offset="sideOffset"
    :align-offset="alignOffset"
    :close-on-esc="closeOnEsc"
    :close-on-outside="closeOnOutside"
    :close-on-history-back="closeOnHistoryBack"
    :before-close="beforeClose"
    :force-mount="forceMount"
    :teleport-to="teleportTo"
    :scroll-fade="scrollFade"
    :max-panel-height="maxPanelHeight"
    :panel-width="panelWidth"
    :motion="panelMotion()"
    :ui="ui"
    :listbox-id="listboxId"
    :list-labelled-by="listLabelledBy()"
    :list-label="listLabel()"
    :attrs="panelOwnAttrs"
    :trigger="getTrigger"
    :control="getControl"
    :typed="typed"
    :takes-focus="outside.is()"
    @open-change="
      (value: boolean, details: PopoverOpenChangeDetails) => emit('open-change', value, details)
    "
    @pick="selectItem"
    @reach-end="emit('reach-end')"
  >
    <template v-if="$slots.header" #header="slotProps"
      ><slot name="header" v-bind="slotProps"
    /></template>
    <template v-if="$slots.filter" #filter="slotProps"
      ><slot name="filter" v-bind="slotProps"
    /></template>
    <template v-if="$slots['filter-icon']" #filter-icon><slot name="filter-icon" /></template>
    <template v-if="$slots.item" #item="slotProps"
      ><slot name="item" v-bind="slotProps"
    /></template>
    <template v-if="$slots.label" #label="slotProps"
      ><slot name="label" v-bind="slotProps"
    /></template>
    <template v-if="$slots['group-label']" #group-label="slotProps"
      ><slot name="group-label" v-bind="slotProps"
    /></template>
    <template v-if="$slots.empty" #empty><slot name="empty" /></template>
    <template v-if="$slots.footer" #footer><slot name="footer" /></template>
  </SelectPanel>

  <template v-if="own().name">
    <input
      v-if="!own().multiple"
      type="hidden"
      :form="formAttr(attrs)"
      :name="own().name"
      :value="model ?? ''"
    />
    <template v-else>
      <input
        v-for="value in Array.isArray(model) ? model : []"
        :key="value"
        type="hidden"
        :form="formAttr(attrs)"
        :name="own().name"
        :value="value"
      />
    </template>
  </template>
  <RequiredInput
    :form="formAttr(attrs)"
    v-if="nativeRequired(attrs)"
    :filled="Array.isArray(model) ? model.length > 0 : model != null && model !== ''"
    :control="() => controlEl"
    :disabled="isDisabled()"
  />
</template>

<script lang="ts">
import { defineAsyncComponent } from 'vue'
import { lazyComponent, preloadParts } from '../../composables/lazyComponent'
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

export type SelectSide = Side
export type SelectAlign = Align
export type { SelectChoice, SelectGroupData, SelectGroupSlotData, SelectItemData }

/** Explicit virtualization tuning — pass `true`/`false` for a blanket
 * on/off, or this shape to also override row size/overscan. */
export interface SelectVirtualizeConfig {
  itemSize?: number
  overscan?: number
}

/** What Select's `v-model` can be bound to: a value, `null`, or an array of values when `multiple`. */
export type SelectModelValue =
  | string
  | number
  | null
  | undefined
  | readonly (string | number | null)[]

type SelectValue = string | number | null | undefined | (string | number)[]

/** What Select writes back: the bound type, plus `null` when it is `clearable` or has a `null` option. */
export type SelectEmittedValue<T extends SelectChoice, M, C extends boolean> =
  // Bound to `null` alone (a picker that resets after each pick): it emits the picked value.
  | ([M] extends [null | undefined] ? NonNullable<T['value']> : M)
  | (M extends readonly unknown[]
      ? never
      : (true extends C ? null : never) | (null extends T['value'] ? null : never))

/** See the `filter` prop's own doc comment for what each value does. */
export type SelectFilter<T> = boolean | ((item: T, query: string) => boolean)

// The panel, its list and what they run on load apart, once for the page: from module scope, or one
// instance's setup would keep that instance (and its page) alive for good.
const loadPanel = () => import('./SelectPanel.vue')
const panelPart = () => lazyComponent('SelectPanel', () => defineAsyncComponent(loadPanel))
const loadFilterInput = () => import('../Input/Input.vue')

const PLAIN = {
  value: plainPart('ui-select-value'),
  start: plainPart('ui-select-start'),
  end: plainPart('ui-select-end'),
  clear: plainPart('ui-select-clear'),
  chevron: plainPart('ui-select-chevron'),
  control: plainPart('ui-select-control'),
  placeholder: plainPart('ui-select-placeholder'),
  chips: plainPart('ui-select-chips'),
}
</script>

<script
  setup
  lang="ts"
  generic="
    T extends SelectChoice = SelectItemData,
    M extends SelectModelValue = SelectModelValue,
    C extends boolean = false
  "
>
import type { FormControlAttrs } from '../../attrs'
import { useModelProp } from '../../composables/useModelProp'
import type { PopoverCloseReason, PopoverOpenChangeDetails } from '../../composables/usePopover'
import type { BeforeClose, SelectMotion } from '../../motion/types'
import './Select.css'
import { injectDefaults, withProviderDefaults } from '../../config'
import { perRender, renderProps } from '../../composables/perRender'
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
import { useChipRowWidth } from '../../composables/useChipRowWidth'
import { useChipTransition } from '../../composables/useChipTransition'
import '../shared/select-value.css'
import '../shared/select-list.css'
import '../shared/chip.css'
import {
  BaseTransition,
  computed,
  onMounted,
  provide,
  shallowRef,
  useAttrs,
  useId,
  useTemplateRef,
} from 'vue'
import { transitionProps } from '../../motion/transitionProps'
import { useFocusEvents } from '../../composables/forwardedListeners'
import type { ScrollAlign } from '../../composables/useVirtualizer'
import { HIDDEN_STYLE } from '../../composables/useFloatingPosition'
import { formAttr, nativeRequired, useFieldControl } from '../../composables/useFieldControl'
import { useFormReset } from '../../composables/useFormReset'
import { plainPart, useClassMerge, resolveUiPart } from '../../classes'
import type { UiPartValue } from '../../classes'
import { useThemedUi } from '../../theme'
import { useOwnerScope, useRootScope } from '../../composables/ownerScope'
import { useMessages, selectMessages } from '../../messages'
import { flattenOptions } from '../../composables/selectGroups'
import Chip from '../Chip/Chip.vue'
import { chipFocusFallbackKey } from '../Chip/chipTypes'
import { useLazyAnimatedText } from '../internal/LazyAnimatedText.vue'
import RequiredInput from '../internal/RequiredInput.vue'
import { useRememberedSelection } from '../../composables/useRememberedSelection'
import type { SelectPanelExposed } from './SelectPanel.vue'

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
// The listbox carries the field's name, as in the APG combobox examples.
const listLabelledBy = () =>
  (attrs['aria-labelledby'] as string | undefined) ?? fieldControl.labelledBy()
// Without a name of its own, the list takes that of the button outside that opened it.
const listLabel = () =>
  listLabelledBy()
    ? undefined
    : ((attrs['aria-label'] as string | undefined) ?? (open.value ? outside.name() : undefined))
const triggerAttrs = perRender(() =>
  fieldControl.own(Object.fromEntries(Object.entries(attrs).filter(([key]) => isTriggerAttr(key)))),
)

const rawProps = withDefaults(
  defineProps<
    {
      /** Selected value, or an array of values when `multiple`. Unset or `null`, nothing is selected. */
      modelValue?: M
      /** Read to tell a `v-model` from a starting value. */
      'onUpdate:modelValue'?: (value: SelectEmittedValue<T, M, C>) => void
      /** Options to choose from. Put `{ label, items }` entries among them to show options under a
       * group label, like `<optgroup>`. */
      items: ReadonlyArray<T | SelectGroupData<T>>
      /**
       * Your own button, when the select isn't drawn where it's used: an element, or a component
       * ref. Select then renders only its panel, so one can serve every row of a list. Toggle
       * `open` from the button, and give it `aria-haspopup="listbox"` and `aria-expanded`. Focus
       * moves into the panel, and back to the button as it closes.
       */
      triggerEl?: TriggerRef
      /** Text shown in the trigger while nothing is selected. */
      placeholder?: string
      /**
       * Lets you select several items. The model becomes an array and the panel stays open on pick.
       * @default false
       */
      multiple?: boolean
      /** Disables the trigger and blocks interaction. @default false */
      disabled?: boolean
      /** Shows the value without letting it change: still focusable, never opens, read as read-only. @default false */
      readonly?: boolean
      /** Marks the field invalid. ORed with the nearest Field's `error` state. @default false */
      invalid?: boolean
      /** Trigger size. @default 'md' */
      size?: 'sm' | 'md' | 'lg'
      /** `'ghost'` drops the trigger's border and background, for a select inline in a row or toolbar;
       * the chevron stays (hide it with `ui.chevron`). @default 'outline' */
      variant?: 'outline' | 'ghost'
      /** Shows a spinner in place of an empty list, or below the rows while more load. @default false */
      loading?: boolean
      /** Shows a clear button once something is selected. Clearing sets the model to `null`, or `[]`
       * when `multiple`. @default false */
      clearable?: boolean & C
      /** `multiple` only: how many chips show before the rest collapse into a "+N" chip. Unset, all show. */
      maxLabels?: number
      /** `multiple` only: `'chip'` shows removable chips, `'text'` comma-joined labels, `'count'` an "N selected"
       * summary.
       * @default 'chip'
       */
      display?: 'chip' | 'text' | 'count'
      /** `true`/`false` forces virtualization on/off; an object also tunes `itemSize`/`overscan`. Unset, it auto-virtualizes past 100 items. */
      virtualize?: boolean | SelectVirtualizeConfig
      /** Renders hidden `<input>`(s) so a plain `<form>` post carries the selection, repeating `name` when `multiple`. */
      name?: string
      /** Which side of the trigger the panel opens on. @default 'bottom' */
      side?: SelectSide
      /** How the panel aligns against the trigger along that side. @default 'start' */
      align?: SelectAlign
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
      motion?: SelectMotion
      /** Adds a search box to the panel. `true` matches labels ignoring case and accents, a function
       * matches your way, `false` leaves filtering to you via `v-model:query`. */
      filter?: SelectFilter<T>
      /** Placeholder and accessible name of the search box. Translated as `select.search`. @default 'Search…' */
      filterPlaceholder?: string
      /** Class and style overrides for each part. */
      ui?: Partial<{
        trigger: UiPartValue
        value: UiPartValue
        positioner: UiPartValue
        panel: UiPartValue
        header: UiPartValue
        filter: UiPartValue
        list: UiPartValue
        option: UiPartValue
        group: UiPartValue
        groupLabel: UiPartValue
        empty: UiPartValue
        footer: UiPartValue
        /** The label inside each option, when you don't fill `#item`. */
        optionLabel: UiPartValue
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
        /** The placeholder text, shown while nothing is chosen. */
        placeholder: UiPartValue
        /** The row of chips with `display="chip"`. */
        chips: UiPartValue
        /** The search icon at the start of the filter box. */
        filterIcon: UiPartValue
      }>
    } & {
      /** Search box text. Clears when the panel closes. @default '' */
      query?: string
      /** Read to tell a `v-model:query` from a starting value. */
      'onUpdate:query'?: (value: string) => void
      /** Whether the panel is open. @default false */
      open?: boolean
      /** Read to tell a `v-model:open` from a starting value. */
      'onUpdate:open'?: (value: boolean) => void
    } & /* @vue-ignore */ FormControlAttrs<
        | 'disabled'
        | 'multiple'
        | 'name'
        | 'onChange'
        | 'onSelect'
        | 'placeholder'
        | 'readonly'
        | 'size'
      >
  >(),
  {
    open: undefined,
    multiple: false,
    disabled: false,
    invalid: false,
    loading: false,
    display: 'chip',
    virtualize: undefined,
    filter: undefined,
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
    filterPlaceholder: undefined,
  },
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
  (clearOnce ||= !!rawProps.clearable && !isEmpty() && !isDisabled() && !rawProps.readonly)
// Typed by the binding outside; inside, any value Select can hold.
const model = useModelProp<SelectValue>(rawProps, 'modelValue', (value) =>
  emit('update:modelValue', value as SelectEmittedValue<T, M, C>),
)
const valueSwap = useValueSwap(() => props.motion)
// The template reads this, not `props`: its generic model type hides `props` from the template.
const own = () => props
const defaults = injectDefaults()
const motionOn = () => !!props.motion

const emit = defineEmits<{
  /** Fires when the selection changes (`v-model`), with the bound type, or `null` when cleared. */
  'update:modelValue': [value: SelectEmittedValue<T, M, C>]
  /** Fires before the panel closes; `details.cancel()` keeps it open. */
  'open-change': [value: boolean, details: PopoverOpenChangeDetails]
  /** Fires when you change the selection, including chip removal and clear. */
  change: [value: SelectEmittedValue<T, M, C>]
  /** Fires when the list's last rows render, for loading more. Re-arms when the item count changes. */
  'reach-end': []
  /** Fires when you pick an item, including a pick that deselects it in `multiple` mode. */
  select: [item: T]
  /** Fires when `query` changes (`v-model:query`). */
  'update:query': [value: string]
  /** Fires when `open` changes (`v-model:open`). */
  'update:open': [value: boolean]
}>()
const emitChange = (value: SelectValue) => emit('change', value as SelectEmittedValue<T, M, C>)

const chipsTransition = useChipTransition(
  () => rawProps.motion,
  () => !!props.motion,
  'select',
  'Select',
)

defineSlots<{
  /** Content at the start of the trigger, such as an icon, before the value. */
  start(): unknown
  /** Content before the built-in clear button and chevron. */
  end(): unknown
  /** Custom trigger content for the current selection (an array when `multiple`). It replaces the built-in label and its crossfade; to keep the crossfade, put the text in `<AnimatedText :value="…" />`. */
  value(props: { selected: T | T[] | null }): unknown
  /** Content above the filter input (when `filter` is on) or the listbox. `count` and `total` support a result-count readout. */
  header(props: { count: number; total: number }): unknown
  /** Replaces the built-in filter row. Bind your input to `v-model:query`; pass keys to `onKeydown`
   * to keep arrow/Home/End/Enter list navigation. */
  filter(props: { query: string; onKeydown: (event: KeyboardEvent) => void }): unknown
  /** Replaces only the built-in filter row's leading icon and keeps its Input frame. */
  'filter-icon'(): unknown
  /** Custom row content for each option. `group` is the group it sits in, if any. */
  item(props: {
    item: T
    /** Position among the options showing, across groups. */
    index: number
    active: boolean
    selected: boolean
    group?: SelectGroupSlotData<T>
  }): unknown
  /** Override an option's text only; its tick stays. */
  label(props: { item: T }): unknown
  /** Custom content for a group's label. `group` is the object you passed, with your own fields;
   * `items` are its options still showing. Screen readers read this content as the group's name. */
  'group-label'(props: { group: SelectGroupSlotData<T>; items: T[] }): unknown
  /** Replaces the text shown when no items match. */
  empty(): unknown
  /** Content below the listbox, such as a "create new" or "view all" action. */
  footer(): unknown
}>()

const messages = useMessages({ select: selectMessages })

const selectedSet = computed<Set<string | number | null>>(() => {
  if (rawProps.multiple) return new Set(Array.isArray(model.value) ? model.value : [])
  // Nothing picked reads as the `null` option when there is one ("Unassigned").
  if (model.value == null)
    return new Set(rawProps.items && options.value.some((o) => o.value === null) ? [null] : [])
  return new Set([model.value as string | number])
})
function isSelected(item: T): boolean {
  return selectedSet.value.has(item.value)
}
const options = computed<T[]>(() => flattenOptions(rawProps.items))
// Selection always resolves against the full list — an item filtered out of view stays selected.
const selectedItems = useRememberedSelection(
  () => options.value,
  () => selectedSet.value,
)
const isEmpty = () => selectedItems.value.length === 0
const displayLabel = () => selectedItems.value.map((item) => item.label).join(', ')
const selectedForSlot = (): T | T[] | null =>
  props.multiple ? selectedItems.value : (selectedItems.value[0] ?? null)
const visibleChips = perRender<T[]>(() =>
  props.maxLabels != null ? selectedItems.value.slice(0, props.maxLabels) : selectedItems.value,
)
const hiddenChipCount = () =>
  props.maxLabels != null ? Math.max(0, selectedItems.value.length - props.maxLabels) : 0
// The trigger's text, plain until it first changes, then crossfading. Chips show no text.
const valueMotion = () => motionOn() && valueSwap()
const { shown: valueShown, loaded: valueAnimated } = useLazyAnimatedText(
  () =>
    rawProps.multiple && rawProps.display !== 'text'
      ? ''
      : isEmpty()
        ? (rawProps.placeholder ?? '')
        : displayLabel(),
  valueMotion,
)
const selectedCountLabel = () =>
  messages.value.select.selectedCount.replace('{count}', String(selectedItems.value.length))
// Removing one chip is narrower than onClear (which resets the whole
// selection) — the same array-splice selectItem itself does for a row
// click, just entered from the trigger side instead of the panel.
function removeChip(item: T) {
  if (!Array.isArray(model.value)) return
  const next = model.value.filter((value) => value !== item.value)
  model.value = next
  emitChange(next)
}

const fieldControl = useFieldControl({
  filled: () => !isEmpty(),
  frame: { el: () => frameEl.value, size: () => rawProps.size ?? defaults?.value.size ?? 'md' },
})
const isInvalid = () => props.invalid || fieldControl.invalid()
const isDisabled = () => props.disabled || fieldControl.disabled()

function onClear(event: MouseEvent) {
  event.preventDefault()
  model.value = props.multiple ? [] : null
  emitChange(model.value)
  // The clear button goes with the value, so focus goes back to the combobox.
  controlEl.value?.focus()
}

const frameEl = useTemplateRef<HTMLElement>('frameEl')
// `triggerEl`: your own button opens it, so Select draws no trigger.
const outside = outsideTrigger(() => rawProps.triggerEl, 'Select')
const getTrigger = () => (outside.is() ? outside.el() : frameEl.value)
useFormReset(model, getTrigger)
const controlEl = useTemplateRef<HTMLElement>('controlEl')
function focusControl() {
  controlEl.value?.focus()
}
provide(chipFocusFallbackKey, () => controlEl.value)
const valueEl = useTemplateRef<HTMLElement>('valueEl')
useChipRowWidth({
  row: () => valueEl.value,
  empty: () => isEmpty(),
  active: () => props.multiple && props.display === 'chip' && !!props.motion,
  placeholder: '.ui-select-placeholder',
})
const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.select,
  () => props.ui,
)
// Vapor's v-if fragment hides the panel from this component: hand the owner's scoped-CSS ids down.
useOwnerScope()
useRootScope(() => frameEl.value)

const listboxId = useId()
const panel = useTemplateRef<SelectPanelExposed>('panel')
const getControl = () => controlEl.value
const panelMotion = () => props.motion
// The panel sets up once the pointer or focus reaches the field, or it opens: the click then opens
// at once, and a field nobody touches never pays for it.
const warmed = shallowRef(false)
// A read-only field never opens, so it never needs the panel.
const warm = () => (warmed.value ||= !props.readonly)
let everWanted = false
// Once its code is here, too: a server leaves an open list to the browser.
const panelWanted = () =>
  (everWanted ||= open.value || props.forceMount || warmed.value) && part.ready.value
// Fetched from the first Select on the page, long before most first opens; opened before it has
// arrived, the panel comes in with it.
const part = panelPart()
const SelectPanel = part.component
preloadParts(part)
if (typeof window !== 'undefined' && props.filter !== undefined) void loadFilterInput()
function onTriggerFocusin(event: FocusEvent) {
  warm()
  focusEvents.onFocusin(event)
}

function selectItem(item: T) {
  if (props.multiple) {
    const current = Array.isArray(model.value) ? [...model.value] : []
    // A `null` choice is for a single pick ("Unassigned"); in a multiple list it's a value like any.
    const value = item.value as string | number
    const pos = current.indexOf(value)
    if (pos === -1) current.push(value)
    else current.splice(pos, 1)
    model.value = current
  } else {
    model.value = item.value
  }
  emit('select', item)
  emitChange(model.value)
}

// Read-only: focusable and announced, but nothing opens or changes it.
const isLocked = () => isDisabled() || props.readonly
function openSelect() {
  if (isLocked()) return
  open.value = true
}
// Opened and closed before its panel is there: nothing to defer to.
function close() {
  if (panel.value) panel.value.close()
  else open.value = false
}
// Close goes through usePopover (respects beforeClose); open doesn't (nothing to defer).
function onTriggerClick() {
  if (isLocked()) return
  if (open.value) close()
  else openSelect()
}
// A letter typed on the closed field, for the panel to search once its list is placed.
const typed = { key: '' }
const isTypeahead = (event: KeyboardEvent) =>
  event.key.length === 1 && event.key !== ' ' && !event.ctrlKey && !event.metaKey && !event.altKey
function onTriggerKeydown(event: KeyboardEvent) {
  if (isLocked() || event.target !== event.currentTarget) return
  // Chips' remove buttons are pointer-only, so the keyboard removes the last chip, as in Combobox.
  if ((event.key === 'Backspace' || event.key === 'Delete') && props.multiple) {
    const last = props.display === 'chip' ? selectedItems.value.at(-1) : undefined
    if (last) {
      event.preventDefault()
      removeChip(last)
    }
    return
  }
  if (!open.value) {
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
      event.preventDefault()
      openSelect()
    } else if (props.filter === undefined && isTypeahead(event)) {
      // A letter opens it on the first match, as a native select jumps to one.
      event.preventDefault()
      typed.key = event.key
      openSelect()
    }
    return
  }
  if (panel.value) panel.value.onKeydown(event)
  // The panel closes itself on Escape once it's there.
  else if (event.key === 'Escape' && props.closeOnEsc) {
    event.preventDefault()
    close()
  }
}

const rootPart = perRender(() =>
  resolveUiPart(
    cx,
    themedUi()?.trigger,
    'ui-select-trigger',
    `ui-select-trigger--${props.size}`,
    isDisabled() && 'ui-select-trigger--disabled',
    props.readonly && 'ui-select-trigger--readonly',
    props.variant === 'ghost' && 'ui-select-trigger--ghost',
    attrs.class as string | undefined,
  ),
)
// The trigger's parts in one pass: they follow only the theme and `ui`.
const triggerParts = perRender(() => {
  const ui = themedUi()
  return {
    value: ui?.value == null ? PLAIN.value : resolveUiPart(cx, ui?.value, 'ui-select-value'),
    start: ui?.start == null ? PLAIN.start : resolveUiPart(cx, ui?.start, 'ui-select-start'),
    end: ui?.end == null ? PLAIN.end : resolveUiPart(cx, ui?.end, 'ui-select-end'),
    clear: ui?.clear == null ? PLAIN.clear : resolveUiPart(cx, ui?.clear, 'ui-select-clear'),
    chevron:
      ui?.chevron == null ? PLAIN.chevron : resolveUiPart(cx, ui?.chevron, 'ui-select-chevron'),
    control:
      ui?.control == null ? PLAIN.control : resolveUiPart(cx, ui?.control, 'ui-select-control'),
    placeholder:
      ui?.placeholder == null
        ? PLAIN.placeholder
        : resolveUiPart(cx, ui?.placeholder, 'ui-select-placeholder'),
    chips: ui?.chips == null ? PLAIN.chips : resolveUiPart(cx, ui?.chips, 'ui-select-chips'),
  }
})

defineExpose({
  /** Root element: the trigger frame. */
  el: frameEl,
  /** Trigger element: the frame around the combobox and its clear button, or your `triggerEl`. Focusing the frame focuses the combobox. */
  get triggerEl(): HTMLElement | null {
    return getTrigger()
  },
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
  /** Built-in search Input instance (null without `filter`, with a `#filter` slot, or while closed). */
  get filterInputRef(): SelectPanelExposed['filterInputRef'] {
    return panel.value?.filterInputRef ?? null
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
  open: openSelect,
  /** Closes the panel, running `@open-change` and `beforeClose` first. */
  close,
  /** Cancels a close pending in `beforeClose` and keeps the panel open. */
  cancelClose: (): void => panel.value?.cancelClose(),
  /** Index of the highlighted row in the filtered list (-1 for none). */
  get activeIndex(): number {
    return panel.value?.activeIndex ?? -1
  },
  /** Scrolls the list to the row at `index`. */
  scrollToIndex: (index: number, align?: ScrollAlign): void =>
    panel.value?.scrollToIndex(index, align),
})
</script>
