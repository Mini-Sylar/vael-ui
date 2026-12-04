<template>
  <!-- autocomplete before attrs so yours wins (autocomplete="bday"). -->
  <Input
    ref="inputRef"
    autocomplete="off"
    v-bind="inputAttrs"
    :model-value="inputText"
    :placeholder="placeholder"
    :size="props.size"
    :variant="props.variant"
    :disabled="isDisabled"
    :invalid="isInvalid || typedInvalid"
    :animated="!!props.motion && valueSwap()"
    role="combobox"
    aria-haspopup="dialog"
    :aria-expanded="open"
    :aria-controls="panelId"
    :aria-required="fieldControl.required() || undefined"
    :ui="innerUi"
    :clearable="props.clearable"
    @clear="onInputClear"
    @update:model-value="onType"
    @blur="commitDraft"
    @click="onTriggerClick"
    @keydown="onTriggerKeydown"
    @pointerenter="prefetchCalendar"
    @focusin="prefetchCalendar"
  >
    <template #end>
      <button
        type="button"
        :class="iconPart.class"
        :style="iconPart.style"
        tabindex="-1"
        :aria-label="messages.datePicker.chooseDate"
        :disabled="isDisabled"
        @mousedown="keepInputFocus"
        @click="onButtonClick"
      >
        <svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true">
          <rect
            x="2.5"
            y="3.5"
            width="11"
            height="10"
            rx="1.5"
            stroke="currentColor"
            stroke-width="1.3"
          />
          <path
            d="M2.5 6.5h11M5 2v2.5M11 2v2.5"
            stroke="currentColor"
            stroke-width="1.3"
            stroke-linecap="round"
          />
        </svg>
      </button>
    </template>
  </Input>

  <Teleport v-if="panelMounted" :to="teleportTo">
    <Transition name="ui-select" appear v-bind="panelTransition">
      <div
        v-if="forceMount || shown"
        v-show="shown"
        ref="positioner"
        :class="positionerPart.class"
        :style="[positionerStyle, { zIndex }, positionerPart.style]"
        :data-ui-theme="themeScope"
        :data-state="isClosing ? 'closing' : 'open'"
        :data-side="resolvedSide"
        :data-align="resolvedAlign"
      >
        <div
          :id="panelId"
          ref="panel"
          data-ui-presence
          role="dialog"
          aria-modal="false"
          :aria-label="messages.datePicker.chooseDate"
          :class="panelPart.class"
          :style="[
            { transformOrigin },
            panelMaxHeightStyle,
            panelWidthStyle(props.panelWidth),
            panelPart.style,
          ]"
          v-bind="panelAttrs"
        >
          <!-- v-memo: placing the panel re-renders this component; the calendar only with its own inputs. -->
          <Calendar
            v-if="!timeOnlyEffective"
            ref="calendarRef"
            v-memo="[
              model,
              selectionMode,
              view,
              minDate,
              maxDate,
              disabledDates,
              props.locale,
              firstDayOfWeek,
              months,
              showYearButtons,
              showWeekNumbers,
              !!props.motion,
              calendarUi,
              $slots.day,
              $slots.label,
            ]"
            v-model="model"
            :selection-mode="selectionMode"
            :view="view"
            :min-date="minDate"
            :max-date="maxDate"
            :disabled-dates="disabledDates"
            :locale="props.locale"
            :first-day-of-week="firstDayOfWeek"
            :months="months"
            :show-year-buttons="showYearButtons"
            :show-week-numbers="showWeekNumbers"
            :motion="!!props.motion"
            :ui="calendarUi"
            @change="onCalendarChange"
            @month-change="(value) => emit('month-change', value)"
          >
            <template v-if="$slots.day" #day="dayProps">
              <slot name="day" v-bind="dayProps" />
            </template>
            <template v-if="$slots.label" #label="labelProps">
              <slot name="label" v-bind="labelProps" />
            </template>
          </Calendar>
          <div
            v-if="(showTime || timeOnly) && selectionMode !== 'range'"
            :class="timePart.class"
            :style="timePart.style"
          >
            <TimeField
              ref="hourFieldRef"
              v-model="hourDisplay"
              :min="resolvedHour12 ? 1 : 0"
              :max="resolvedHour12 ? 12 : 23"
              :label="messages.datePicker.hour"
              :inc-label="messages.datePicker.increaseHour"
              :dec-label="messages.datePicker.decreaseHour"
              @complete="focusMinuteField"
              @keydown.enter.prevent="close()"
            />
            <span class="ui-date-picker-time-sep" aria-hidden="true">:</span>
            <TimeField
              ref="minuteFieldRef"
              v-model="minuteValue"
              :min="0"
              :max="59"
              :step="minuteStep"
              :label="messages.datePicker.minute"
              :inc-label="messages.datePicker.increaseMinute"
              :dec-label="messages.datePicker.decreaseMinute"
              @keydown.enter.prevent="close()"
            />
            <SelectButton
              v-if="resolvedHour12"
              class="ui-date-picker-ampm"
              size="sm"
              :items="ampmItems"
              :model-value="isPM ? 'PM' : 'AM'"
              :allow-empty="false"
              @update:model-value="onAmPmChange"
            />
          </div>
          <div
            v-if="showButtonBar || $slots.footer"
            :class="footerPart.class"
            :style="footerPart.style"
          >
            <slot name="footer">
              <Button
                v-if="selectionMode !== 'range'"
                class="ui-date-picker-today"
                size="sm"
                variant="ghost"
                @click="todayClick"
              >
                {{ messages.datePicker.today }}
              </Button>
              <Button size="sm" variant="ghost" @click="clearClick">
                {{ messages.datePicker.clear }}
              </Button>
            </slot>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>

  <template v-if="name">
    <template v-if="isRangeModel(model)">
      <input
        type="hidden"
        :name="`${name}[start]`"
        :value="model.start ? isoDate(model.start) : ''"
      />
      <input type="hidden" :name="`${name}[end]`" :value="model.end ? isoDate(model.end) : ''" />
    </template>
    <input v-else type="hidden" :name="name" :value="model ? isoDate(model) : ''" />
  </template>
  <RequiredInput
    v-if="nativeRequired(attrs)"
    :filled="isRangeModel(model) ? !!(model.start && model.end) : !!model"
    :control="() => inputEl"
    :disabled="isDisabled"
  />
</template>

<script lang="ts">
import { useValueSwap } from '../../composables/valueSwap'
import { inputPickedKey } from '../../composables/inputPicked'
import { panelWidthStyle } from '../../composables/panelWidth'
import type { PanelWidth } from '../../composables/panelWidth'
import type { Side } from '@floating-ui/dom'
import type { Align } from '../../composables/useFloatingPosition'

export type DatePickerSide = Side
export type DatePickerAlign = Align
</script>

<!-- Wraps Calendar in Select's popover chrome; the input takes typed dates too (composables/dateText). -->
<script setup lang="ts">
import type { PopoverCloseReason } from '../../composables/usePopover'
import type { BeforeClose, DatePickerMotion } from '../../motion/types'
import './DatePicker.css'
import { withProviderDefaults } from '../../config'
import '../shared/tokens.css'
import '../../motion/timing.css'
import '../shared/select-panel.css'
import {
  computed,
  defineAsyncComponent,
  inject,
  nextTick,
  onMounted,
  provide,
  shallowRef,
  useAttrs,
  useId,
  useTemplateRef,
  watch,
} from 'vue'
import { useAttrListeners } from '../../composables/forwardedListeners'
import { usePopover } from '../../composables/usePopover'
import { useSelectPanelMotion } from '../../composables/useSelectPanelMotion'
import type { PopoverOpenChangeDetails } from '../../composables/usePopover'
import { nativeRequired, useFieldControl } from '../../composables/useFieldControl'
import RequiredInput from '../internal/RequiredInput.vue'
import { useFormReset } from '../../composables/useFormReset'
import { useClassMerge, resolveUiPart } from '../../classes'
import type { UiPartValue } from '../../classes'
import { themeScopeKey, useThemedUi } from '../../theme'
import { useOwnerScope, useRootScope } from '../../composables/ownerScope'
import { useMessages, datePickerMessages } from '../../messages'
import { loadDateText } from '../../composables/lazyParts'
import Input from '../Input/Input.vue'
import Button from '../Button/Button.vue'
import type CalendarType from '../Calendar/Calendar.vue'
import type TimeFieldType from '../internal/TimeField.vue'
import type {
  CalendarDisabledDates,
  CalendarRange,
  CalendarSelectionMode,
  CalendarView,
} from '../Calendar/Calendar.vue'

defineOptions({ inheritAttrs: false })

const attrs = useAttrs()
// The input already gets every attr; id, aria-* and data-* belong to it alone,
// so the panel skips them rather than duplicating the id or the label.
const isTriggerAttr = (key: string) =>
  key === 'id' || key.startsWith('aria-') || key.startsWith('data-')
const panelOwnAttrs = computed(() =>
  Object.fromEntries(
    Object.entries(attrs).filter(([key]) => !isTriggerAttr(key) && key !== 'required'),
  ),
)
// Your `required` is checked on the date (below), not on the typed text.
const inputAttrs = computed(() => {
  const { required: _required, ...rest } = attrs
  return rest
})
const panelAttrs = useAttrListeners(
  () => panelEl.value,
  () => panelOwnAttrs.value,
)
const messages = useMessages({ datePicker: datePickerMessages })

/** Selected date, or `{ start, end }` in `range` mode. @default null */
const model = defineModel<Date | CalendarRange | null>({ default: null })
/** Whether the panel is open. @default false */
const open = defineModel<boolean>('open', { default: false })

function isRangeModel(value: Date | CalendarRange | null): value is CalendarRange {
  return value != null && typeof value === 'object' && 'start' in value
}

const rawProps = withDefaults(
  defineProps<{
    /**
     * `'range'` picks a start then an end; clicking before the start restarts the range.
     * @default 'single'
     */
    selectionMode?: CalendarSelectionMode
    /** What a click selects: a day, a month (its 1st) or a year (January 1st). @default 'date' */
    view?: CalendarView
    /** Text shown in the input when nothing is selected. */
    placeholder?: string
    /**
     * Disables the input and keeps the panel from opening. A disabled parent Field also disables it.
     * @default false
     */
    disabled?: boolean
    /** Standalone override; ORed with the nearest Field's `error` state. @default false */
    invalid?: boolean
    /** Input size. @default 'md' */
    size?: 'sm' | 'md' | 'lg'
    /** `'ghost'` drops the field's border and background, like Input's, for a field inline in a row
     * or toolbar. `'plain'` drops the whole frame, for a field inside your own frame.
     * @default 'outline' */
    variant?: 'outline' | 'ghost' | 'plain'
    /** Earliest selectable date (inclusive); the calendar disables earlier days, months and years. */
    minDate?: Date
    /** Latest selectable date (inclusive); the calendar disables later days, months and years. */
    maxDate?: Date
    /** List of unavailable dates, or a predicate function. Matching compares calendar days and ignores time. */
    disabledDates?: CalendarDisabledDates
    /**
     * BCP-47 locale for the input text, month and weekday names, and the week start day. Typed
     * dates read in its order too: month/day/year in `en-US`, day/month/year in `de`.
     */
    locale?: string
    /** `0` (Sunday) to `6` (Saturday). Unset, it derives from `locale` and falls back to Monday. */
    firstDayOfWeek?: number
    /** How many months the panel shows side by side, for picking a range at a glance. @default 1 */
    months?: number
    /**
     * Closes the panel once a date (or a range's end) is picked. `false` keeps it open, for an
     * apply button in `#footer` or trying a few dates; outside clicks and Escape still close it.
     * @default true
     */
    closeOnSelect?: boolean
    /** `Intl.DateTimeFormat` options for the input text. Unset, the format follows `view`, `showTime` and `timeOnly`. */
    formatOptions?: Intl.DateTimeFormatOptions
    /** Renders a hidden `<input>` that mirrors the selection for form posts: `YYYY-MM-DD`, or
     * `YYYY-MM-DDTHH:mm` with `showTime`, `HH:mm` with `timeOnly`, `YYYY-MM` or `YYYY` for a
     * month or year `view`. */
    name?: string
    /** Which side of the trigger the panel opens on. @default 'bottom' */
    side?: DatePickerSide
    /** How the panel aligns against the trigger along that side. @default 'start' */
    align?: DatePickerAlign
    /** Gap between the trigger and the panel, in pixels. @default 8 */
    sideOffset?: number
    /** Shifts the panel along the alignment axis, in pixels. @default 0 */
    alignOffset?: number
    /**
     * The panel's width. Unset, it is the calendar's own; `'trigger'` makes it at least the field's
     * width, and a width in px or any CSS length (`'20rem'`) sets it. The calendar fills it and its
     * days grow.
     */
    panelWidth?: PanelWidth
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
     * How the panel moves, like Popover's: `false` opens and closes it at once, and skips Calendar's
     * month slide. An object retimes it (`{ spring }`), or gives values for the `panel` part or
     * `enter` / `leave` hooks for your own library.
     * @default true
     */
    motion?: DatePickerMotion
    /** Shows built-in Today (`single` mode only) and Clear buttons below the calendar.
     * Has no effect once you provide the `#footer` slot, which renders instead.
     * @default false
     */
    showButtonBar?: boolean
    /** Shows a × button in the field while a date is set, which clears it, as Input's `clearable`. @default false */
    clearable?: boolean
    /** Adds « and » beside the month arrows to jump a year at a time. See Calendar's `showYearButtons`. @default false */
    showYearButtons?: boolean
    /** Shows each week's number (ISO 8601) at the start of its row. @default false */
    showWeekNumbers?: boolean
    /** Adds an hour/minute row below the calendar (`single` mode only). Picking a date then keeps
     * the panel open so you can set the time.
     * @default false
     */
    showTime?: boolean
    /** Hides the calendar and shows only the time row. Implies `showTime`. @default false */
    timeOnly?: boolean
    /** `'12'` adds an AM/PM toggle; `'24'` doesn't. Unset, it follows `locale` (or the runtime
     * default) through `Intl`'s `hour12` resolution. */
    hourFormat?: '12' | '24'
    /** Minute increment for the arrow-key and stepper-button adjustments. @default 1 */
    minuteStep?: number
    /** Class and style overrides for each part. */
    ui?: Partial<{
      root: UiPartValue
      input: UiPartValue
      positioner: UiPartValue
      panel: UiPartValue
      header: UiPartValue
      navButton: UiPartValue
      label: UiPartValue
      weekdays: UiPartValue
      weekday: UiPartValue
      grid: UiPartValue
      cell: UiPartValue
      time: UiPartValue
      footer: UiPartValue
      /** The calendar button at the end of the field. */
      icon: UiPartValue
    }>
  }>(),
  {
    selectionMode: 'single',
    view: 'date',
    placeholder: undefined,
    disabled: false,
    invalid: false,
    minDate: undefined,
    maxDate: undefined,
    disabledDates: undefined,
    locale: undefined,
    firstDayOfWeek: undefined,
    months: 1,
    closeOnSelect: true,
    formatOptions: undefined,
    name: undefined,
    side: 'bottom',
    align: 'start',
    sideOffset: 8,
    alignOffset: 0,
    closeOnEsc: true,
    closeOnOutside: true,
    closeOnHistoryBack: false,
    beforeClose: undefined,
    forceMount: false,
    teleportTo: 'body',
    motion: undefined,
    showButtonBar: false,
    clearable: false,
    showYearButtons: false,
    showWeekNumbers: false,
    showTime: false,
    timeOnly: false,
    hourFormat: undefined,
    minuteStep: 1,
    ui: undefined,
  },
)
const props = withProviderDefaults(rawProps, { size: 'md', motion: true, locale: undefined })
const valueSwap = useValueSwap(() => props.motion)

// The time row's parts load only for a picker that shows time, fetched as it's set up, long before
// the panel opens. A ref on an async component reaches the inner one once it's loaded.
const loadTimeField = () => import('../internal/TimeField.vue')
const loadSelectButton = () => import('../SelectButton/SelectButton.vue')
const TimeField = defineAsyncComponent(loadTimeField)
// The calendar is drawn only in the open panel, so it loads apart from the field: while the browser
// is idle after mount, or as the pointer or focus reaches the field, whichever comes first.
const Calendar = defineAsyncComponent(() => import('../Calendar/Calendar.vue'))
// Through the component's own loader: once it has loaded, a calendar renders as it's mounted, not a
// tick later, so the panel never comes in empty.
const calendarLoader = Calendar as unknown as {
  __asyncLoader: () => Promise<unknown>
  __asyncResolved?: unknown
}
const calendarReady = shallowRef(!!calendarLoader.__asyncResolved)
function loadCalendar(): Promise<void> {
  return calendarLoader.__asyncLoader().then(
    () => void (calendarReady.value = true),
    // Opens anyway: a panel that never opened would be worse than one without its calendar.
    () => void (calendarReady.value = true),
  )
}
const prefetchCalendar = () => {
  if (!rawProps.timeOnly) void loadCalendar()
}
onMounted(() => {
  const idle = window.requestIdleCallback ?? ((run: () => void) => setTimeout(run, 200))
  idle(prefetchCalendar)
})
const SelectButton = defineAsyncComponent(loadSelectButton)
if (rawProps.showTime || rawProps.timeOnly) {
  void loadTimeField()
  void loadSelectButton()
}

const emit = defineEmits<{
  /** Fires when a close is requested; call `details.cancel()` to keep the panel open. */
  'open-change': [value: boolean, details: PopoverOpenChangeDetails]
  /** Fires when you pick a date, time or range endpoint, type one, or use Today or Clear. */
  change: [value: Date | CalendarRange | null]
  /** Fires when the calendar's displayed month changes. */
  'month-change': [value: Date]
}>()

defineSlots<{
  /** Custom content inside each day cell, the same as Calendar's `#day`. The cell keeps its own
   * click, keyboard and aria wiring. */
  day(props: {
    date: Date
    isCurrentMonth: boolean
    isToday: boolean
    isSelected: boolean
    isDisabled: boolean
  }): unknown
  /** Custom content for the panel's month and year heading, the same as Calendar's `#label`. */
  label(props: { label: string; date: Date; level: CalendarView }): unknown
  /** Replaces the built-in Today/Clear button bar. It renders whenever you provide it,
   * regardless of `showButtonBar`. */
  footer(): unknown
}>()

function todayClick() {
  const value = new Date()
  model.value = value
  emit('change', value)
  close()
}
// The field's × button: the value goes, and focus stays in the field.
function onInputClear() {
  draft.value = null
  typedInvalid.value = false
  model.value = null
  emit('change', null)
}
function clearClick() {
  model.value = null
  emit('change', null)
  close()
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}
// Posts at the shown precision, as native month, time and datetime-local inputs do; local fields.
function isoDate(date: Date): string {
  const time = `${pad2(date.getHours())}:${pad2(date.getMinutes())}`
  if (timeOnlyEffective.value) return time
  const year = String(date.getFullYear()).padStart(4, '0')
  if (props.view === 'year') return year
  const month = `${year}-${pad2(date.getMonth() + 1)}`
  if (props.view === 'month') return month
  const day = `${month}-${pad2(date.getDate())}`
  return props.showTime && props.selectionMode !== 'range' ? `${day}T${time}` : day
}

// `timeOnly` has no meaning in range mode (time isn't supported there at all) — without this,
// both the calendar AND the time row would fail their own `v-if`, leaving a genuinely empty
// panel rather than falling back to something usable.
const timeOnlyEffective = computed(() => props.timeOnly && props.selectionMode !== 'range')

// `true`/`false` always win; otherwise ask Intl what the locale itself defaults to, same
// spirit as Calendar already deferring month/weekday names to `locale`.
const resolvedHour12 = computed(() => {
  if (props.hourFormat === '12') return true
  if (props.hourFormat === '24') return false
  return (
    new Intl.DateTimeFormat(props.locale, { hour: 'numeric' }).resolvedOptions().hour12 ?? false
  )
})

// `dateStyle`/`timeStyle` can't be combined with individual `hour`/`minute`/`hour12` in one
// Intl.DateTimeFormat (throws) — so date and time are two separate formatters, concatenated,
// rather than one options object trying to do both.
// Every date in the Gregorian calendar the grid shows (th, fa, ar-SA too), unless the options name one.
const gregory = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(props.locale, { calendar: 'gregory', ...options })
const explicitFormatter = computed(() =>
  props.formatOptions ? gregory(props.formatOptions) : null,
)
const dateFormatter = computed(() => {
  if (explicitFormatter.value) return explicitFormatter.value
  if (props.view === 'year') return gregory({ year: 'numeric' })
  if (props.view === 'month') {
    return gregory({ month: 'long', year: 'numeric' })
  }
  return gregory({ dateStyle: 'medium' })
})
const timeFormatter = computed(() =>
  gregory({
    hour: 'numeric',
    minute: '2-digit',
    hour12: resolvedHour12.value,
  }),
)
function formatOne(date: Date): string {
  if (explicitFormatter.value) return explicitFormatter.value.format(date)
  if (props.timeOnly) return timeFormatter.value.format(date)
  if (!props.showTime) return dateFormatter.value.format(date)
  return `${dateFormatter.value.format(date)}, ${timeFormatter.value.format(date)}`
}
const displayValue = computed(() => {
  const value = model.value
  if (!value) return ''
  if (isRangeModel(value)) {
    if (!value.start) return ''
    const startText = dateFormatter.value.format(value.start)
    if (!value.end) return `${startText} – …`
    return `${startText} – ${dateFormatter.value.format(value.end)}`
  }
  return formatOne(value)
})

// Typed text, until it's committed on Enter or blur; null shows the value.
const draft = shallowRef<string | null>(null)
// The parser loads with the first keystroke: a picker nobody types into never ships it.
let dateText: Awaited<ReturnType<typeof loadDateText>> | undefined
const parser = () => loadDateText().then((module) => (dateText = module))
// An entry that didn't read as an available date: the value stays, the field shows invalid.
const typedInvalid = shallowRef(false)
const inputText = computed(() => draft.value ?? displayValue.value)
// A date picked from the calendar crossfades in, as Select's label does, focused too; what you type
// stays plain until it's committed.
provide(inputPickedKey, () => draft.value === null)
function readOne(text: string): Date | null {
  const { parseDateText, isDateUnavailable } = dateText!
  const date = parseDateText(text, {
    locale: props.locale,
    view: props.view,
    time: timeOnlyEffective.value ? 'only' : props.showTime && props.selectionMode !== 'range',
    base: isRangeModel(model.value) ? null : model.value,
  })
  if (!date || timeOnlyEffective.value) return date
  return isDateUnavailable(date, props.view, props.minDate, props.maxDate, props.disabledDates)
    ? null
    : date
}
// `undefined` when the text isn't a date the picker would accept.
function readTyped(text: string): Date | CalendarRange | null | undefined {
  if (!text.trim()) return null
  if (props.selectionMode !== 'range') return readOne(text) ?? undefined
  const [startText = '', endText = '', ...extra] = dateText!.splitDateRange(text.trim())
  if (extra.length) return undefined
  const start = readOne(startText)
  // A missing end, or the "…" shown while it's unset, leaves the range open.
  const openEnd = /^(…|\.\.\.)?$/.test(endText.trim())
  const end = openEnd ? null : readOne(endText)
  if (!start || (!openEnd && !end)) return undefined
  return end && end < start ? { start: end, end: start } : { start, end }
}
function sameValue(a: Date | CalendarRange | null, b: Date | CalendarRange | null): boolean {
  const time = (d: Date | null | undefined) => d?.getTime() ?? null
  if (isRangeModel(a) || isRangeModel(b)) {
    return (
      isRangeModel(a) &&
      isRangeModel(b) &&
      time(a.start) === time(b.start) &&
      time(a.end) === time(b.end)
    )
  }
  return time(a) === time(b)
}
function onType(text: string) {
  draft.value = text
  if (!dateText) void parser()
  // Once flagged, the flag lifts as soon as the text reads, or is emptied.
  if (typedInvalid.value && dateText) typedInvalid.value = readTyped(text) === undefined
}
// Returns false when the text didn't read; the value is kept and the field marked invalid.
function commitDraft(): boolean {
  const text = draft.value
  if (text === null) return true
  if (text === displayValue.value) {
    draft.value = null
    typedInvalid.value = false
    return true
  }
  // Committed before the parser arrived (a paste, then Enter): commit once it's here.
  if (!dateText) {
    void parser().then(() => commitDraft())
    return false
  }
  const next = readTyped(text)
  if (next === undefined) {
    typedInvalid.value = true
    return false
  }
  draft.value = null
  typedInvalid.value = false
  if (!sameValue(next, model.value)) {
    model.value = next
    emit('change', next)
  }
  return true
}
// A value set from anywhere else replaces what was typed.
watch(model, () => {
  draft.value = null
  typedInvalid.value = false
})

// Time state reads/writes straight off `model` — a JS Date already carries hour/minute, so
// there's no separate time model to keep in sync, just this Date's own setHours.
const timeBase = computed<Date>(() => {
  const value = model.value
  return value == null || isRangeModel(value) ? new Date() : value
})
function commitTime(hour24: number, minute: number) {
  const next = new Date(timeBase.value)
  next.setHours(hour24, minute, 0, 0)
  model.value = next
  emit('change', next)
}
const hour24 = computed(() => timeBase.value.getHours())
const isPM = computed(() => hour24.value >= 12)
const minuteValue = computed({
  get: () => timeBase.value.getMinutes(),
  set: (value) => commitTime(hour24.value, value),
})
const hourDisplay = computed({
  get: () => {
    if (!resolvedHour12.value) return hour24.value
    const h = hour24.value % 12
    return h === 0 ? 12 : h
  },
  set: (value) => {
    if (!resolvedHour12.value) {
      commitTime(value, minuteValue.value)
      return
    }
    commitTime((value % 12) + (isPM.value ? 12 : 0), minuteValue.value)
  },
})
// Locale-correct AM/PM text (some locales don't use literal "AM"/"PM") — format a known
// morning and evening hour and read back whatever Intl actually calls each period.
const dayPeriodLabels = computed(() => {
  const fmt = new Intl.DateTimeFormat(props.locale, { hour: 'numeric', hour12: true })
  const partAt = (hour: number) =>
    fmt.formatToParts(new Date(2000, 0, 1, hour)).find((p) => p.type === 'dayPeriod')?.value
  return { am: partAt(9) ?? 'AM', pm: partAt(21) ?? 'PM' }
})
const ampmItems = computed(() => [
  { label: dayPeriodLabels.value.am, value: 'AM' },
  { label: dayPeriodLabels.value.pm, value: 'PM' },
])
function onAmPmChange(value: string | number | (string | number)[] | null) {
  const wantPM = value === 'PM'
  if (wantPM === isPM.value) return
  commitTime(wantPM ? hour24.value + 12 : hour24.value - 12, minuteValue.value)
}

function onCalendarChange(value: Date | CalendarRange | null) {
  emit('change', value)
  if (!props.closeOnSelect) return
  // Range mode: don't auto-close until both endpoints are committed.
  if (isRangeModel(value) && !value.end) return
  // showTime: stay open — there's still a time to set after the date.
  if (props.showTime && !isRangeModel(value)) return
  close()
}

const inputRef = useTemplateRef('inputRef')
const el = computed(() => inputRef.value?.el ?? null)
const inputEl = computed(() => inputRef.value?.inputEl ?? null)
useFormReset(
  model,
  () => inputEl.value,
  () => {
    draft.value = null
    typedInvalid.value = false
  },
)
const positionerEl = useTemplateRef<HTMLElement>('positioner')
const panelEl = useTemplateRef<HTMLElement>('panel')
const panelTransition = useSelectPanelMotion({
  name: 'DatePicker',
  key: 'datePicker',
  motion: () => props.motion,
  positioner: () => positionerEl.value,
  panel: () => panelEl.value,
  trigger: () => el.value,
  placed: () => positionerStyle.value.visibility === 'visible',
})
const calendarRef = useTemplateRef<InstanceType<typeof CalendarType>>('calendarRef')
const hourFieldRef = useTemplateRef<InstanceType<typeof TimeFieldType>>('hourFieldRef')
const minuteFieldRef = useTemplateRef<InstanceType<typeof TimeFieldType>>('minuteFieldRef')

// Like a native time input: a complete hour moves on to the minutes (focus selects them).
function focusMinuteField() {
  minuteFieldRef.value?.inputEl?.focus()
}

const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.datePicker,
  () => props.ui,
)
const themeScope = inject(themeScopeKey, undefined)
// A consumer's scoped CSS reaches the teleported panel.
useOwnerScope(
  () => positionerEl.value,
  () => panelEl.value,
  '.ui-select-header,.ui-select-filter,.ui-select-search-icon,.ui-select-body,.ui-select-empty,.ui-select-group,.ui-select-group-label,.ui-select-option,.ui-select-footer,.ui-date-picker-time',
)
useRootScope(() => el.value)

// Opened before the calendar has loaded (the first open, often), the panel waits for it and comes
// in with it, so its entrance plays on the whole panel rather than on an empty one.
const shown = computed({
  get: () => open.value && (timeOnlyEffective.value || calendarReady.value),
  set: (value: boolean) => (open.value = value),
})
watch(
  open,
  (isOpen) => {
    if (isOpen && !calendarReady.value && !timeOnlyEffective.value) void loadCalendar()
  },
  { immediate: true },
)

// The panel's Teleport and Transition wait for the first open; closed, it skips them.
let everShown = false
const panelMounted = computed(() => (everShown ||= open.value || props.forceMount))

const {
  positionerStyle,
  placement,
  transformOrigin,
  maxHeight,
  isClosing,
  close,
  cancelClose,
  layerIndex,
} = usePopover(shown, {
  triggerEl: el,
  positionerEl,
  side: () => props.side,
  align: () => props.align,
  sideOffset: () => props.sideOffset,
  alignOffset: () => props.alignOffset,
  // Calendar grid width is content-driven, not trigger-width-dependent like Select/TreeSelect.
  matchReferenceWidth: () => props.panelWidth === 'trigger',
  closeOnEsc: () => props.closeOnEsc,
  closeOnOutside: () => props.closeOnOutside,
  closeOnHistoryBack: () => props.closeOnHistoryBack,
  beforeClose: () => props.beforeClose,
  onOpenChange: (value, details) => emit('open-change', value, details),
})

// Taller than the room on screen (two months on a phone), the panel scrolls instead of leaving it.
const panelMaxHeightStyle = computed(() =>
  maxHeight.value != null ? { maxHeight: `${maxHeight.value}px`, overflowY: 'auto' as const } : {},
)

// Same shared-layer-stack stacking as Popover.vue/Dialog.vue - see Popover's own comment.
const zIndex = computed(() => `calc(var(--ui-z-dialog, 50) + ${Math.max(0, layerIndex())})`)

const panelId = useId()

const fieldControl = useFieldControl()
const isInvalid = computed(() => props.invalid || fieldControl.invalid())
const isDisabled = computed(() => props.disabled || fieldControl.disabled())

// Opens on click, the button, ArrowDown or Enter, not on focus: tabbing through a form shouldn't
// pop a calendar open at every date field. A click leaves focus in the input for typing; the
// button and the keys move it into the panel.
let focusOnOpen = true
function openPanel(moveFocus: boolean) {
  if (isDisabled.value) return
  focusOnOpen = moveFocus
  open.value = true
}
function onTriggerClick() {
  if (!open.value) openPanel(false)
}
function keepInputFocus(event: MouseEvent) {
  event.preventDefault()
  inputEl.value?.focus()
}
function onButtonClick() {
  if (open.value) close()
  else {
    commitDraft()
    openPanel(true)
  }
}
function onTriggerKeydown(event: KeyboardEvent) {
  if (isDisabled.value || event.isComposing) return
  if (event.key === 'Escape') {
    // An open panel takes the first Escape; the next one drops what was typed.
    if (event.defaultPrevented || draft.value === null) return
    event.preventDefault()
    draft.value = null
    typedInvalid.value = false
    return
  }
  if (event.key === 'Enter') {
    event.preventDefault()
    if (draft.value !== null) {
      if (commitDraft() && open.value) close()
    } else if (open.value) close()
    else openPanel(true)
    return
  }
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    commitDraft()
    if (open.value) focusPanel()
    else openPanel(true)
  }
}

function focusPanel() {
  if (timeOnlyEffective.value) {
    // The time fields may still be on their way: focus once they're in.
    void loadTimeField().then(() => nextTick(() => hourFieldRef.value?.inputEl?.focus()))
    return
  }
  const value = model.value
  const anchor =
    value == null
      ? new Date()
      : isRangeModel(value)
        ? (value.end ?? value.start ?? new Date())
        : value
  // The calendar may still be on its way: focus the day once it's in.
  void loadCalendar().then(() => nextTick(() => calendarRef.value?.focusDay(anchor)))
}
// Focus panel once positioner is visible; wait for floating-ui's computePosition() to resolve.
watch(
  () => open.value && positionerStyle.value.visibility === 'visible',
  (ready) => {
    if (!ready) return
    const moveFocus = focusOnOpen
    focusOnOpen = true
    if (moveFocus) focusPanel()
  },
)
const innerUi = computed(() => ({
  root: themedUi()?.root,
  input: themedUi()?.input,
}))
const calendarUi = computed(() => ({
  header: themedUi()?.header,
  navButton: themedUi()?.navButton,
  label: themedUi()?.label,
  weekdays: themedUi()?.weekdays,
  weekday: themedUi()?.weekday,
  grid: themedUi()?.grid,
  cell: themedUi()?.cell,
}))
const positionerPart = computed(() =>
  resolveUiPart(cx, themedUi()?.positioner, 'ui-select-positioner', 'ui-date-picker-positioner'),
)
const panelPart = computed(() =>
  resolveUiPart(cx, themedUi()?.panel, 'ui-select-panel', 'ui-date-picker-panel'),
)
const footerPart = computed(() =>
  resolveUiPart(cx, themedUi()?.footer, 'ui-select-footer', 'ui-date-picker-footer'),
)
const timePart = computed(() => resolveUiPart(cx, themedUi()?.time, 'ui-date-picker-time'))
const iconPart = computed(() => resolveUiPart(cx, themedUi()?.icon, 'ui-date-picker-icon'))

const resolvedSide = computed(() => placement.value.split('-')[0] as DatePickerSide)
const resolvedAlign = computed<DatePickerAlign>(() => {
  const align = placement.value.split('-')[1]
  return align === 'start' || align === 'end' ? align : 'center'
})

defineExpose({
  /** Root element. */
  el,
  /** Native `<input>` element. */
  inputEl,
  /** Panel element (`null` while closed). */
  panelEl,
  /** Positioning wrapper around the panel (`null` while closed). */
  positionerEl,
  /** Resolved placement after flipping, e.g. `'bottom-start'`. */
  placement,
  /** Computed position styles applied to the positioner. */
  positionerStyle,
  /** `true` while a `beforeClose` close is pending. */
  isClosing,
  /** Opens the panel unless disabled. */
  open: () => openPanel(true),
  /** Closes the panel, running `@open-change` and `beforeClose` first. */
  close,
  /** Cancels a close pending in `beforeClose` and keeps the panel open. */
  cancelClose,
})
</script>
