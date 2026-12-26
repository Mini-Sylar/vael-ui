<template>
  <Input
    ref="inputRef"
    v-model="displayValue"
    type="text"
    :inputmode="inputMode"
    autocomplete="off"
    role="spinbutton"
    :size="props.size"
    :variant="props.variant"
    :disabled="isDisabled"
    :readonly="readonly"
    :invalid="isInvalid"
    :placeholder="placeholder"
    :name="name"
    :ui="innerUi"
    :aria-valuenow="modelValue ?? undefined"
    :aria-valuetext="modelValue == null ? undefined : numberFormat.format(modelValue)"
    :aria-valuemin="min"
    :aria-valuemax="max"
    :data-ui-roll="animated || undefined"
    :data-ui-scrub="scrubPx ? (scrubbing ? 'active' : '') : undefined"
    @beforeinput="onBeforeInput"
    @pointerdown="onInputPointerdown"
    @pointermove="onScrubMove"
    @pointerup="onScrubEnd"
    @pointercancel="onScrubEnd"
    @keydown="onKeydown"
    @focus="onFocus"
    @blur="onBlur"
  >
    <template v-if="$slots.start || showSplitControls" #start>
      <slot name="start" />
      <button
        v-if="showSplitControls"
        type="button"
        tabindex="-1"
        :class="decPart.class"
        :style="decPart.style"
        :disabled="isDisabled"
        :data-disabled="atMin || undefined"
        :aria-label="messages.inputNumber.decrement"
        @pointerdown.prevent="onStepperDown(-step)"
        @click="onStepperClick($event, -step)"
        @pointerup="onStepperUp"
        @pointerleave="onStepperUp"
      >
        <slot name="decrement">
          <svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true" fill="none">
            <path d="M2 5h6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
          </svg>
        </slot>
      </button>
    </template>
    <template v-if="$slots.display || animated" #display="displayProps">
      <slot name="display" v-bind="displayProps">
        <template v-if="rolling"
          >{{ prefix
          }}<LazyAnimatedNumber
            :value="modelValue!"
            :locale="props.locale"
            :format="numberFormat.formatOptions.value"
            :roll-in="rollIn && !!props.motion"
          />{{ suffix }}</template
        >
        <span v-else-if="displayValue">{{ displayValue }}</span>
        <span v-else class="ui-input-display-placeholder">{{ placeholder }}</span>
      </slot>
    </template>
    <template #end>
      <slot name="end" />
      <span v-if="showColumnControls" :class="steppersPart.class" :style="steppersPart.style">
        <button
          type="button"
          tabindex="-1"
          :class="incPart.class"
          :style="incPart.style"
          :disabled="isDisabled"
          :data-disabled="atMax || undefined"
          :aria-label="messages.inputNumber.increment"
          @pointerdown.prevent="onStepperDown(step)"
          @click="onStepperClick($event, step)"
          @pointerup="onStepperUp"
          @pointerleave="onStepperUp"
        >
          <slot name="increment">
            <svg viewBox="0 0 12 10" width="10" height="8" aria-hidden="true" fill="none">
              <path
                d="M2 7l4-4 4 4"
                stroke="currentColor"
                stroke-width="1.5"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </slot>
        </button>
        <button
          type="button"
          tabindex="-1"
          :class="decPart.class"
          :style="decPart.style"
          :disabled="isDisabled"
          :data-disabled="atMin || undefined"
          :aria-label="messages.inputNumber.decrement"
          @pointerdown.prevent="onStepperDown(-step)"
          @click="onStepperClick($event, -step)"
          @pointerup="onStepperUp"
          @pointerleave="onStepperUp"
        >
          <slot name="decrement">
            <svg viewBox="0 0 12 10" width="10" height="8" aria-hidden="true" fill="none">
              <path
                d="M2 3l4 4 4-4"
                stroke="currentColor"
                stroke-width="1.5"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </slot>
        </button>
      </span>
      <button
        v-if="showSplitControls"
        type="button"
        tabindex="-1"
        :class="incPart.class"
        :style="incPart.style"
        :disabled="isDisabled"
        :data-disabled="atMax || undefined"
        :aria-label="messages.inputNumber.increment"
        @pointerdown.prevent="onStepperDown(step)"
        @click="onStepperClick($event, step)"
        @pointerup="onStepperUp"
        @pointerleave="onStepperUp"
      >
        <slot name="increment">
          <svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true" fill="none">
            <path
              d="M5 2v6M2 5h6"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linecap="round"
            />
          </svg>
        </slot>
      </button>
    </template>
  </Input>
</template>

<!--
  Composes Input (reusing field/aria/label wiring); stepper column in #end slot.
  beforeinput gates keystrokes via useNumberFormat.isPartial/parse (no caret math).
  Model commits live on full parse or null (clearing unambiguous); blur and Enter reformat + clamp.
  Steppers: tabindex=-1 (arrows on input), decimal-safe math (0.1 + 0.2 = 0.3).
  Press-and-hold repeats (500ms delay, 60ms thereafter); pointerdown for instant feedback.
  Comments outside template to avoid DOM nodes in production.
-->
<script setup lang="ts">
import type { InputAttrs } from '../../attrs'
import { useModelProp } from '../../composables/useModelProp'
import './InputNumber.css'
import { withProviderDefaults } from '../../config'
import '../shared/tokens.css'
import '../../motion/timing.css'
import { computed, customRef, onScopeDispose, shallowRef, useTemplateRef } from 'vue'
import { watchRendered } from '../../composables/watchRendered'
import Input from '../Input/Input.vue'
import LazyAnimatedNumber from '../internal/LazyAnimatedNumber.vue'
import { useFieldControl } from '../../composables/useFieldControl'
import { useNumberFormat } from '../../composables/useNumberFormat'
import { stepFrom } from '../../composables/stepMath'
import { useMessages, inputNumberMessages } from '../../messages'
import { useClassMerge, resolveUiPart } from '../../classes'
import type { UiPartValue } from '../../classes'
import { useThemedUi } from '../../theme'
import { useStateMotion } from '../../motion/useStateMotion'
import type { InputNumberMotion } from '../../motion/types'

const rawProps = withDefaults(
  defineProps<
    {
      /** Lowest allowed value; blur, Enter and the steppers clamp the value to it. */
      min?: number
      /** Highest allowed value; blur, Enter and the steppers clamp the value to it. */
      max?: number
      /** Amount the steppers and the arrow keys add or remove. @default 1 */
      step?: number
      /** BCP-47 locale for formatting and parsing numbers. When unset, the runtime locale applies. */
      locale?: string
      /** Number format: plain decimal, currency (needs `currency`) or percent. @default 'decimal' */
      mode?: 'decimal' | 'currency' | 'percent'
      /** ISO 4217 currency code; required when `mode` is `'currency'`. */
      currency?: string
      /** Minimum number of decimal places shown. */
      minFractionDigits?: number
      /** Maximum number of decimal places shown. */
      maxFractionDigits?: number
      /** Shows locale grouping separators, such as thousands commas. @default true */
      useGrouping?: boolean
      /** Literal text before the formatted number, outside Intl formatting, such as a unit label. */
      prefix?: string
      /** Literal text after the formatted number, such as a unit label. */
      suffix?: string
      /** Shows the increment and decrement buttons. @default true */
      controls?: boolean
      /**
       * `'end'` stacks a +/- column after the value; `'split'` puts one full-height button on each side.
       * @default 'end'
       */
      stepperPosition?: 'end' | 'split'
      /** When `false`, blurring an empty field sets the value to `min ?? 0` instead of `null`. @default true */
      allowEmpty?: boolean
      /** Control size. @default 'md' */
      size?: 'sm' | 'md' | 'lg'
      /** `'ghost'` drops the field's border and background, like Input's, for a field inline in a row
       * or toolbar. `'plain'` drops the whole frame, for a field inside your own frame.
       * @default 'outline' */
      variant?: 'outline' | 'ghost' | 'plain'
      /** Disables the input and blocks interaction. A disabled parent Field also disables it. @default false */
      disabled?: boolean
      /** Makes the value read-only while keeping it focusable and selectable. @default false */
      readonly?: boolean
      /** Standalone override; ORed with the nearest Field's `error` state. @default false */
      invalid?: boolean
      /** Text shown while the input is empty. */
      placeholder?: string
      /** Native `name` on the input; a plain `<form>` submits the formatted text. */
      name?: string
      /**
       * Drag sideways on the field, while you're not typing in it, to change the value: one `step`
       * per this many pixels, ten with Shift held. `true` is 4 px. A click without a drag still
       * focuses the field for typing.
       * @default false
       */
      scrub?: boolean | number
      /**
       * Rolls the digits to each new value from the steppers, the arrow keys or your code, like
       * AnimatedNumber. Typing shows the plain input. @default false
       */
      animated?: boolean
      /**
       * How it moves: its appearance (`{ initial: { root: { opacity: 0, y: 4 } } }`) and its states
       * (`{ states: { invalid: { root: { x: [0, -6, 6, 0] } } } }`). `false` turns its own animation
       * off.
       */
      motion?: InputNumberMotion
      /** Class and style overrides for each part. */
      ui?: Partial<{
        root: UiPartValue
        input: UiPartValue
        increment: UiPartValue
        decrement: UiPartValue
        /** The box around the two stepper buttons, with `controls="column"`. */
        steppers: UiPartValue
        /** The text drawn over the input, with `animated` or a `#display` slot. */
        display: UiPartValue
      }>
    } & {
      /** Numeric value; `null` when the field is empty. @default null */
      modelValue?: number | null
      /** Read to tell a `v-model` from a starting value. */
      'onUpdate:modelValue'?: (value: number | null) => void
    } & /* @vue-ignore */ InputAttrs<
        | 'disabled'
        | 'max'
        | 'min'
        | 'name'
        | 'placeholder'
        | 'prefix'
        | 'readonly'
        | 'size'
        | 'step'
      >
  >(),
  {
    step: 1,
    mode: 'decimal',
    useGrouping: true,
    controls: true,
    stepperPosition: 'end',
    allowEmpty: true,
    disabled: false,
    readonly: false,
    invalid: false,
    animated: false,
    scrub: false,
    // Absent must read as unset, not `false` (Vue's boolean casting would turn motion off).
    motion: undefined,
  },
)
const emit = defineEmits<{
  /** Fires when `modelValue` changes (`v-model`). */
  'update:modelValue': [value: number | null]
}>()
const modelValue = useModelProp<number | null>(
  rawProps,
  'modelValue',
  (value) => emit('update:modelValue', value),
  () => null,
)
const props = withProviderDefaults(rawProps, { size: 'md', locale: undefined, motion: true })

defineSlots<{
  /** Inline leading content, before the value and the `'split'` mode decrement button. */
  start(): unknown
  /** Inline trailing content, before the stepper buttons. */
  end(): unknown
  /**
   * Draws the text yourself over the field's own text, as Input's `#display`; it replaces the
   * rolling digits of `animated`. `value` is the formatted text.
   */
  display(props: { value: string; placeholder: string; focused: boolean }): unknown
  /** The icon in the button that adds a step, in place of the chevron, or the plus with `'split'`. */
  increment(): unknown
  /** The icon in the button that takes a step away, in place of the chevron, or the minus with `'split'`. */
  decrement(): unknown
}>()

const numberFormat = useNumberFormat({
  locale: () => props.locale,
  mode: () => props.mode,
  currency: () => props.currency,
  minFractionDigits: () => props.minFractionDigits,
  maxFractionDigits: () => props.maxFractionDigits,
  useGrouping: () => props.useGrouping,
  prefix: () => props.prefix,
  suffix: () => props.suffix,
})

const messages = useMessages({ inputNumber: inputNumberMessages })
const fieldControl = useFieldControl()
const isDisabled = computed(() => props.disabled || fieldControl.disabled())
const isInvalid = computed(() => props.invalid || fieldControl.invalid())
// iPhone number pads have no minus key, so a range that may go negative gets the full keyboard.
const inputMode = computed(() => {
  if (props.min === undefined || props.min < 0) return 'text'
  if (props.maxFractionDigits === 0 && props.min !== undefined) return 'numeric'
  return 'decimal'
})

// The text in the field; each change parses into the model as it's written, with no watcher.
const displayValue = customRef<string>((track, trigger) => {
  let text = numberFormat.format(modelValue.value)
  return {
    get: () => (track(), text),
    set(next) {
      if (Object.is(next, text)) return
      text = next
      trigger()
      if (next === '') modelValue.value = null
      else {
        const parsed = numberFormat.parse(next)
        if (parsed !== null) modelValue.value = parsed
      }
    },
  }
})
const isFocused = shallowRef(false)
// Typing shows the plain input; a step, Home/End, Enter or blur hands back to the rolling digits.
const typing = shallowRef(false)
const rollIn = shallowRef(false)

// Resync on external model writes and on format changes (locale, currency); skip if focused (avoid fighting caret).
// The template reads the same text (aria-valuetext), so each change re-renders: no watcher.
watchRendered(
  () => numberFormat.format(modelValue.value),
  (text) => {
    if (!isFocused.value) {
      displayValue.value = text
      typing.value = false
    }
  },
)

function onBeforeInput(event: InputEvent) {
  typing.value = true
  if (isDisabled.value || props.readonly || !event.data) return
  const target = event.target as HTMLInputElement
  const start = target.selectionStart ?? target.value.length
  const end = target.selectionEnd ?? target.value.length
  const next = target.value.slice(0, start) + event.data + target.value.slice(end)
  if (!numberFormat.isPartial(next) && numberFormat.parse(next) === null) {
    event.preventDefault()
  }
}

function clamp(value: number): number {
  let v = value
  if (props.min !== undefined) v = Math.max(props.min, v)
  if (props.max !== undefined) v = Math.min(props.max, v)
  return v
}

function applyStep(delta: number) {
  if (isDisabled.value || props.readonly) return
  // From empty, as a native number input: 0 and a step, kept within min and max.
  const next = clamp(stepFrom(modelValue.value ?? 0, Math.round(delta / props.step), props.step))
  // A first value comes in rolling up from 0.
  rollIn.value = modelValue.value === null
  typing.value = false
  modelValue.value = next
  displayValue.value = numberFormat.format(next)
}

function increment() {
  applyStep(props.step)
}
function decrement() {
  applyStep(-props.step)
}

// Scrub: a drag from an unfocused field steps the value; a click without one focuses it.
const scrubPx = computed(() => (props.scrub === true ? 4 : props.scrub || 0))
const scrubbing = shallowRef(false)
let drag: { x: number; base: number; moved: boolean } | null = null
function onInputPointerdown(event: PointerEvent) {
  const canScrub =
    scrubPx.value && !isFocused.value && !isDisabled.value && !props.readonly && event.button === 0
  if (!canScrub) {
    typing.value = true
    return
  }
  event.preventDefault()
  try {
    ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  } catch {
    // An untrusted event has no active pointer to capture.
  }
  drag = { x: event.clientX, base: modelValue.value ?? clamp(0), moved: false }
}
function onScrubMove(event: PointerEvent) {
  if (!drag) return
  const dx = event.clientX - drag.x
  if (!drag.moved && Math.abs(dx) < 3) return
  drag.moved = true
  scrubbing.value = true
  const steps = Math.trunc(dx / scrubPx.value) * (event.shiftKey ? 10 : 1)
  const next = clamp(stepFrom(drag.base, steps, props.step))
  if (next === modelValue.value) return
  typing.value = false
  modelValue.value = next
  displayValue.value = numberFormat.format(next)
}
function onScrubEnd(event: PointerEvent) {
  if (!drag) return
  const clicked = !drag.moved && event.type === 'pointerup'
  drag = null
  scrubbing.value = false
  if (clicked) {
    typing.value = true
    inputEl.value?.focus()
  }
}

function onKeydown(event: KeyboardEvent) {
  if (isDisabled.value || props.readonly) return
  switch (event.key) {
    case 'ArrowUp':
      event.preventDefault()
      applyStep(props.step)
      break
    case 'ArrowDown':
      event.preventDefault()
      applyStep(-props.step)
      break
    case 'Home':
      if (props.min !== undefined) {
        event.preventDefault()
        typing.value = false
        modelValue.value = props.min
        displayValue.value = numberFormat.format(props.min)
      }
      break
    case 'Enter':
      commit()
      break
    case 'End':
      if (props.max !== undefined) {
        event.preventDefault()
        typing.value = false
        modelValue.value = props.max
        displayValue.value = numberFormat.format(props.max)
      }
      break
  }
}

// Press-and-hold: instant feedback on pointerdown, then 500ms delay before 60ms repeats.
let holdTimeout: ReturnType<typeof setTimeout> | undefined
let repeatInterval: ReturnType<typeof setInterval> | undefined
function clearRepeat() {
  if (holdTimeout !== undefined) clearTimeout(holdTimeout)
  if (repeatInterval !== undefined) clearInterval(repeatInterval)
  holdTimeout = undefined
  repeatInterval = undefined
}
function onStepperDown(delta: number) {
  clearRepeat()
  applyStep(delta)
  holdTimeout = setTimeout(() => {
    repeatInterval = setInterval(() => applyStep(delta), 60)
  }, 500)
}
function onStepperUp() {
  clearRepeat()
}
// A screen reader or voice control clicks with no pointer press before it.
function onStepperClick(event: MouseEvent, delta: number) {
  if (!event.detail) applyStep(delta)
}
onScopeDispose(clearRepeat)

// Only reformat/clamp on blur and Enter here; focus/blur reported by Input's useFieldControl.
function onFocus() {
  isFocused.value = true
}
function onBlur() {
  isFocused.value = false
  commit()
}
// Enter commits like blur: clamp to min/max and reformat.
function commit() {
  let value = modelValue.value
  if (value === null) {
    if (!props.allowEmpty) {
      value = props.min ?? 0
      modelValue.value = value
    }
  } else {
    const clamped = clamp(value)
    if (clamped !== value) {
      value = clamped
      modelValue.value = clamped
    }
  }
  displayValue.value = numberFormat.format(value)
  typing.value = false
}

const showColumnControls = computed(() => props.controls && props.stepperPosition === 'end')
const showSplitControls = computed(() => props.controls && props.stepperPosition === 'split')

const atMax = computed(
  () => props.max !== undefined && modelValue.value !== null && modelValue.value >= props.max,
)
const atMin = computed(
  () => props.min !== undefined && modelValue.value !== null && modelValue.value <= props.min,
)

const inputRef = useTemplateRef('inputRef')
const el = computed(() => inputRef.value?.el ?? null)
const inputEl = computed(() => inputRef.value?.inputEl ?? null)
const parts = useStateMotion({
  key: 'inputNumber',
  mainPart: 'root',
  motion: () => props.motion,
  root: () => el.value,
  selectors: {
    root: '.ui-input',
    input: '.ui-input-el',
    increment: '.ui-input-number-stepper--inc',
    decrement: '.ui-input-number-stepper--dec',
  },
  states: () => ({ invalid: isInvalid.value, disabled: isDisabled.value }),
})

const rolling = computed(
  () =>
    props.animated &&
    !typing.value &&
    modelValue.value !== null &&
    displayValue.value === numberFormat.format(modelValue.value),
)

const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.inputNumber,
  () => props.ui,
)
// Its own classes on Input's parts, so a theme's `inputNumber` reaches them and `input` doesn't.
const innerUi = computed(() => ({
  root: resolveUiPart(cx, themedUi()?.root, 'ui-input-number'),
  input: resolveUiPart(cx, themedUi()?.input, 'ui-input-number-input'),
  display: resolveUiPart(cx, themedUi()?.display, 'ui-input-number-display'),
}))
const steppersPart = computed(() =>
  resolveUiPart(cx, themedUi()?.steppers, 'ui-input-number-steppers'),
)
const incPart = computed(() =>
  resolveUiPart(
    cx,
    themedUi()?.increment,
    'ui-input-number-stepper',
    `ui-input-number-stepper--${props.size}`,
    'ui-input-number-stepper--inc',
    showSplitControls.value && 'ui-input-number-stepper--split',
  ),
)
const decPart = computed(() =>
  resolveUiPart(
    cx,
    themedUi()?.decrement,
    'ui-input-number-stepper',
    `ui-input-number-stepper--${props.size}`,
    'ui-input-number-stepper--dec',
    showSplitControls.value && 'ui-input-number-stepper--split',
  ),
)

defineExpose({
  /** Root element (the frame around the input). */
  el,
  /** Native `<input>` element. */
  inputEl,
  /** Adds one `step`, clamped to `max`. No-op when disabled or read-only. */
  increment,
  /** Subtracts one `step`, clamped to `min`. No-op when disabled or read-only. */
  decrement,
  /** Its elements by part name, for your own animation; a repeated part is an array. */
  get parts() {
    return parts()
  },
})
</script>
