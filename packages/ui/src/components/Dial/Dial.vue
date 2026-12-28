<template>
  <div
    ref="root"
    :class="rootPart.class"
    :style="[dialRootStyle, rootPart.style]"
    :data-dragging="isDragging || undefined"
    :data-bounded="isBounded || undefined"
    :data-invalid="isInvalid || undefined"
    :data-motion="motionOff() ? 'off' : undefined"
    :aria-disabled="isDisabled || undefined"
    v-bind="rootAttrs"
  >
    <div
      ref="dialEl"
      :id="fieldControl.id"
      :class="uiParts.dial.class"
      :style="uiParts.dial.style"
      role="slider"
      :tabindex="isDisabled ? -1 : 0"
      :data-active="isDragging || undefined"
      :aria-invalid="isInvalid || undefined"
      :aria-valuenow="modelValue"
      :aria-valuemin="min"
      :aria-valuemax="max"
      :aria-valuetext="ariaValueText"
      :aria-disabled="isDisabled || undefined"
      :aria-label="attrs['aria-label'] as string | undefined"
      :aria-labelledby="labelledBy"
      :aria-describedby="describedBy"
      @pointerdown="onDialPointerdown"
      @keydown="onDialKeydownWithRing"
      @focus="onDialFocus"
      @blur="onDialBlur"
    >
      <svg class="ui-dial-arc" viewBox="0 0 100 100" aria-hidden="true">
        <circle
          :class="uiParts.track.class"
          :style="uiParts.track.style"
          cx="50"
          cy="50"
          r="42"
          pathLength="100"
        />
        <circle
          v-if="isBounded"
          :class="uiParts.fill.class"
          :style="uiParts.fill.style"
          cx="50"
          cy="50"
          r="42"
          pathLength="100"
        />
      </svg>
      <svg class="ui-dial-ticks-svg" viewBox="0 0 100 100" aria-hidden="true">
        <g ref="ticksEl" :class="uiParts.ticks.class" :style="uiParts.ticks.style">
          <path
            v-for="(tick, i) in DIAL_TICKS"
            :key="i"
            :class="tick.index ? 'ui-dial-tick ui-dial-tick--index' : 'ui-dial-tick'"
            :d="tick.d"
          />
        </g>
      </svg>
      <span :class="uiParts.face.class" :style="uiParts.face.style">
        <span v-if="showValue" :class="uiParts.value.class" :style="uiParts.value.style">{{
          displayValue
        }}</span>
      </span>
    </div>
    <input v-if="name" type="hidden" :form="formAttr(attrs)" :name="name" :value="modelValue" />
  </div>
</template>

<!--
  Free-spinning counterpart to Knob (no fixed start/end angle).
  useDial tracks angular delta per frame and accumulates (shortest-path wraparound-safe).
  Visual rotation (--ui-dial-rotation) decoupled from value (clamped when min/max set).
  Entire tick ring rotates (spinning marks read "unbounded"); indexed 12-o'clock tick for reference.
  Bounded mode: static full-circle progress ring (like Knob's 270deg fill, but full circle).
  Direct manipulation: live rotation/fill/value never behind CSS transition; only --ui-dial-rotation managed by Vue.
  ARIA: role=slider; aria-valuemin/max absent when unbounded; aria-valuetext always rendered when unbounded.
  Comments outside template to avoid DOM nodes in production.
-->

<script lang="ts">
// Module-scope tick geometry (100x100 viewBox, like Knob's KNOB_ARC_PATH).
// 12 ticks (clock-face) with one longer index tick at 0deg for rotation reference.
function polarPoint(cx: number, cy: number, r: number, deg: number): { x: number; y: number } {
  const rad = (deg * Math.PI) / 180
  // 0deg = straight up, clockwise-positive (matches useDial's atan2 convention).
  return { x: cx + r * Math.sin(rad), y: cy - r * Math.cos(rad) }
}

const DIAL_TICK_COUNT = 12
const DIAL_CENTER = 50
const DIAL_TICK_OUTER_R = 41
const DIAL_TICK_INNER_R_MINOR = 35
const DIAL_TICK_INNER_R_MAJOR = 30

function tickPath(deg: number, isIndex: boolean): string {
  const outer = polarPoint(DIAL_CENTER, DIAL_CENTER, DIAL_TICK_OUTER_R, deg)
  const inner = polarPoint(
    DIAL_CENTER,
    DIAL_CENTER,
    isIndex ? DIAL_TICK_INNER_R_MAJOR : DIAL_TICK_INNER_R_MINOR,
    deg,
  )
  return `M ${outer.x.toFixed(3)} ${outer.y.toFixed(3)} L ${inner.x.toFixed(3)} ${inner.y.toFixed(3)}`
}

const DIAL_TICKS = Array.from({ length: DIAL_TICK_COUNT }, (_, i) => {
  const deg = (360 / DIAL_TICK_COUNT) * i
  const index = i === 0
  return { deg, index, d: tickPath(deg, index) }
})
</script>

<script setup lang="ts">
import type { FormControlAttrs } from '../../attrs'
import { useModelProp } from '../../composables/useModelProp'
import './Dial.css'
import '../shared/tokens.css'
import '../../motion/timing.css'
import { computed, inject, nextTick, useAttrs, useTemplateRef } from 'vue'
import { defaultsKey } from '../../config'
import { formAttr, useFieldControl } from '../../composables/useFieldControl'
import { useFormReset } from '../../composables/useFormReset'
import { omitAttrs } from '../../composables/forwardedListeners'
import {
  clearFocusVisible,
  markFocusVisible,
  showFocusVisible,
} from '../../composables/useFocusVisible'
import { useDial } from '../../composables/useDial'
import { decimalsOf } from '../../composables/stepMath'
import { useClassMerge, resolveUiPart } from '../../classes'
import type { UiPartValue } from '../../classes'
import { useThemedUi } from '../../theme'
import { useStateMotion } from '../../motion/useStateMotion'
import type { DialMotion } from '../../motion/types'

defineOptions({ inheritAttrs: false })

const attrs = useAttrs()

const emit = defineEmits<{
  /** Fires with the final value when you release the dial or press a key, like a native range input's `change`. `v-model` updates on every move. */
  change: [value: number]
  /** Fires when `modelValue` changes (`v-model`). */
  'update:modelValue': [value: number]
}>()

const props = withDefaults(
  defineProps<
    {
      /** Lowest allowed value. Omit for no lower bound. */
      min?: number
      /** Highest allowed value. Omit for no upper bound; the progress ring shows only when both are set. */
      max?: number
      /**
       * Value change per arrow key or per `degreesPerStep` of rotation. Page Up/Down move ten steps.
       * @default 1
       */
      step?: number
      /** Degrees of pointer rotation per `step` of value change. Unset, uses 15. */
      degreesPerStep?: number
      /** Shows the current value in the center of the dial. @default true */
      showValue?: boolean
      /** Control size. @default 'md' */
      size?: 'sm' | 'md' | 'lg'
      /** Disables the dial and blocks interaction. @default false */
      disabled?: boolean
      /** Shows the invalid state. A surrounding `Field` in error sets it too. @default false */
      invalid?: boolean
      /** Native `name` for form submission, via a hidden input. */
      name?: string
      /** Drives `aria-valuetext`, e.g. `(v) => \`${v} dB\`` for a gain dial. */
      valueText?: (value: number) => string
      /** Class and style overrides for each part. */
      ui?: Partial<{
        root: UiPartValue
        dial: UiPartValue
        track: UiPartValue
        fill: UiPartValue
        ticks: UiPartValue
        face: UiPartValue
        /** The number on the face, with `showValue`. */
        value: UiPartValue
      }>
      /** How it moves: its appearance (`{ initial: { root: { opacity: 0, scale: 0.9 } } }`) and its states, like `active` while you turn it (`{ states: { active: { face: { scale: '0.97' } } } }`). `false` turns its own animation off. */
      motion?: DialMotion
    } & {
      /** Current value. @default 0 */
      modelValue?: number
      /** Read to tell a `v-model` from a starting value. */
      'onUpdate:modelValue'?: (value: number) => void
    } & /* @vue-ignore */ FormControlAttrs<
        'disabled' | 'max' | 'min' | 'name' | 'onChange' | 'size' | 'step'
      >
  >(),
  {
    min: undefined,
    max: undefined,
    step: 1,
    degreesPerStep: undefined,
    showValue: true,
    size: 'md',
    disabled: false,
    invalid: false,
    // Absent must read as unset, not `false` (Vue's boolean casting would turn motion off).
    motion: undefined,
  },
)
const modelValue = useModelProp<number>(
  props,
  'modelValue',
  (value) => emit('update:modelValue', value),
  () => 0,
)

const fieldControl = useFieldControl({ filled: () => true })
const isDisabled = computed(() => props.disabled || fieldControl.disabled())
const isInvalid = computed(() => props.invalid || fieldControl.invalid())

// The label and description name the focusable dial, so the wrapper doesn't get them.
const rootAttrs = computed(() =>
  omitAttrs(attrs, ['aria-label', 'aria-labelledby', 'aria-describedby', 'form']),
)
const labelledBy = computed(
  () => (attrs['aria-labelledby'] as string | undefined) ?? fieldControl.labelledBy(),
)
const describedBy = computed(() => fieldControl.describedBy())
const isBounded = computed(() => props.min !== undefined && props.max !== undefined)

const displayValue = computed(() => {
  // The step's decimals, or the value's own when it holds more (0.25 on a 0.1 step).
  const decimals = Math.max(decimalsOf(props.step), decimalsOf(modelValue.value))
  return decimals > 0 ? modelValue.value.toFixed(decimals) : String(modelValue.value)
})

const ariaValueText = computed(() => {
  if (props.valueText) return props.valueText(modelValue.value)
  // Unbounded: explicit valuetext avoids ARIA's assumed 0-100 fallback.
  return isBounded.value ? undefined : String(modelValue.value)
})

const root = useTemplateRef<HTMLElement>('root')
useFormReset(modelValue, () => root.value)
const dialEl = useTemplateRef<HTMLElement>('dialEl')
const ticksEl = useTemplateRef<SVGGElement>('ticksEl')
// Its own `motion: false`, or a ConfigProvider's: the face doesn't press either.
const providerDefaults = inject(defaultsKey, undefined)
const motionOff = () => props.motion === false || providerDefaults?.value.motion === false
const parts = useStateMotion({
  key: 'dial',
  mainPart: 'root',
  motion: () => props.motion,
  root: () => root.value,
  selectors: {
    root: '.ui-dial',
    track: '.ui-dial-track',
    fill: '.ui-dial-fill',
    face: '.ui-dial-face',
    ticks: '.ui-dial-ticks',
  },
  states: () => ({ disabled: isDisabled.value }),
})

const {
  isDragging,
  rootStyle: dialRootStyle,
  onDialPointerdown,
  onDialKeydown,
} = useDial(modelValue, {
  dialEl,
  min: () => props.min,
  max: () => props.max,
  step: () => props.step,
  degreesPerStep: () => props.degreesPerStep,
  disabled: () => isDisabled.value,
  // After the parent applies the update, so `change` carries the committed value.
  onCommit: () => nextTick(() => emit('change', modelValue.value)),
})

const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.dial,
  () => props.ui,
)
const rootPart = computed(() =>
  resolveUiPart(
    cx,
    themedUi()?.root,
    'ui-dial',
    `ui-dial--${props.size}`,
    isDisabled.value && 'ui-dial--disabled',
  ),
)
// Parts that follow only the theme and `ui`, resolved in one pass.
const uiParts = computed(() => {
  const ui = themedUi()
  return {
    dial: resolveUiPart(cx, ui?.dial, 'ui-dial-dial'),
    track: resolveUiPart(cx, ui?.track, 'ui-dial-track'),
    fill: resolveUiPart(cx, ui?.fill, 'ui-dial-fill'),
    ticks: resolveUiPart(cx, ui?.ticks, 'ui-dial-ticks'),
    face: resolveUiPart(cx, ui?.face, 'ui-dial-face'),
    value: resolveUiPart(cx, ui?.value, 'ui-dial-value'),
  }
})

defineExpose({
  /** Root element. */
  el: root,
  /** Focusable dial element (`role="slider"`). */
  dialEl,
  /** SVG group holding the tick marks. */
  ticksEl,
  /** Its elements by part name, for your own animation; a repeated part is an array. */
  get parts() {
    return parts()
  },
})

function onDialFocus(event: FocusEvent) {
  markFocusVisible(event)
  fieldControl.onFocus()
}
function onDialBlur(event: FocusEvent) {
  clearFocusVisible(event)
  fieldControl.onBlur()
}
function onDialKeydownWithRing(event: KeyboardEvent) {
  showFocusVisible(event)
  onDialKeydown(event)
}
</script>
