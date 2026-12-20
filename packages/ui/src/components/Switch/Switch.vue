<template>
  <label
    ref="root"
    :class="rootPart.class"
    :style="rootPart.style"
    :data-state="dataState"
    :data-invalid="isInvalid || undefined"
    :data-dragging="dragging || undefined"
    :data-fresh="fresh.on || undefined"
    @focusin="focusEvents.onFocusin"
    @focusout="focusEvents.onFocusout"
    v-bind="rootAttrs"
  >
    <span class="ui-switch-control">
      <input
        ref="inputEl"
        type="checkbox"
        role="switch"
        :id="fieldControl.id"
        :class="uiParts.input.class"
        :style="uiParts.input.style"
        :checked="modelValue"
        :disabled="isDisabled"
        :name="name"
        :aria-checked="modelValue"
        :aria-describedby="fieldControl.describedBy()"
        :aria-invalid="isInvalid || undefined"
        :aria-required="fieldControl.required() || undefined"
        :aria-readonly="readonly || undefined"
        @change="onNativeChange"
        @focus="onNativeFocus"
        @blur="onNativeBlur"
        @pointerdown="onDragStart"
        @pointermove="onDragMove"
        @pointerup="onDragEnd"
        @pointercancel="onDragCancel"
        @click="onInputClick"
        v-bind="ownInputAttrs"
      />
      <span
        ref="trackEl"
        :class="uiParts.track.class"
        :style="uiParts.track.style"
        aria-hidden="true"
      >
        <span ref="thumbEl" :class="uiParts.thumb.class" :style="uiParts.thumb.style" />
      </span>
    </span>
    <span v-if="label || $slots.default" :class="uiParts.label.class" :style="uiParts.label.style">
      <slot v-if="$slots.default">{{ label }}</slot>
      <template v-else>{{ label }}</template>
    </span>
  </label>
</template>

<!-- APG switch pattern via checkbox + role="switch"; no inline style on thumbEl for spring override -->
<script setup lang="ts">
import type { FormControlAttrs } from '../../attrs'
import { useModelProp } from '../../composables/useModelProp'
import './Switch.css'
import { withProviderDefaults } from '../../config'
import '../shared/tokens.css'
import '../../motion/timing.css'
import { computed, nextTick, shallowRef, useAttrs, useTemplateRef } from 'vue'
import { useFreshGuard } from '../../composables/dom'
import { useComponentHaptic } from '../../composables/componentHaptic'
import { useFieldControl } from '../../composables/useFieldControl'
import { useFormReset } from '../../composables/useFormReset'
import { armCheckDrag } from '../../composables/lazyParts'
import {
  useControlAttrs,
  useFocusEvents,
  useForwardedListener,
} from '../../composables/forwardedListeners'
import { useClassMerge, resolveUiPart } from '../../classes'
import type { UiPartValue } from '../../classes'
import { useThemedUi } from '../../theme'
import { useStateMotion } from '../../motion/useStateMotion'
import type { SwitchMotion } from '../../motion/types'

defineOptions({ inheritAttrs: false })

const attrs = useAttrs()
// A click on the label reaches the root twice (the label, then the input it activates): the
// consumer's `@click` is called once, from the input's.
const { rootAttrs, inputAttrs } = useControlAttrs(attrs, ['onFocus', 'onBlur', 'onClick'])
const forward = useForwardedListener(attrs)
const ownInputAttrs = computed(() => fieldControl.own(inputAttrs.value))
const focusEvents = useFocusEvents(attrs, () => root.value)

const rawProps = withDefaults(
  defineProps<
    {
      /** Label text; the default slot replaces it. */
      label?: string
      /** Disables the switch and blocks interaction. @default false */
      disabled?: boolean
      /** Shows the state without letting it change: still focusable, not dimmed, read as read-only. @default false */
      readonly?: boolean
      /** Shows the invalid state. A surrounding `Field` in error sets it too. @default false */
      invalid?: boolean
      /** Control size. @default 'md' */
      size?: 'sm' | 'md'
      /**
       * Native `name` for form submission. Switches and checkboxes sharing one are a group: press one
       * and drag across the others, and each takes the state the first is switching to.
       */
      name?: string
      /**
       * How it moves: its appearance (`{ initial: { thumb: { opacity: 0, scale: 0.6 } } }`) and its
       * states, like `checked`, `dragging` or `invalid` (`{ states: { checked: { thumb: { scale: '1.1' } } } }`).
       * `false` turns its own animation off, built-in transitions too; animate the exposed `trackEl`/`thumbEl` yourself.
       * @default true
       */
      motion?: SwitchMotion
      /** Class and style overrides for each part. */
      ui?: Partial<{
        root: UiPartValue
        track: UiPartValue
        thumb: UiPartValue
        label: UiPartValue
        /** The native input, laid over the control as its hit area. */
        input: UiPartValue
      }>
    } & {
      /** Whether the switch is on. @default false */
      modelValue?: boolean
      /** Read to tell a `v-model` from a starting value. */
      'onUpdate:modelValue'?: (value: boolean) => void
    } & /* @vue-ignore */ FormControlAttrs<'disabled' | 'name' | 'readonly' | 'size'>
  >(),
  { modelValue: undefined, disabled: false, invalid: false, motion: undefined },
)
const emit = defineEmits<{
  /** Fires when `modelValue` changes (`v-model`). */
  'update:modelValue': [value: boolean]
}>()
const modelValue = useModelProp<boolean>(
  rawProps,
  'modelValue',
  (value) => emit('update:modelValue', value),
  () => false,
)
const props = withProviderDefaults(rawProps, { size: 'md', motion: true }, ['sm', 'md'])

defineSlots<{
  /** Label content; replaces the `label` text. */
  default(): unknown
}>()

const fieldControl = useFieldControl({ filled: () => modelValue.value })
const isDisabled = computed(() => props.disabled || fieldControl.disabled())
const isInvalid = computed(() => props.invalid || fieldControl.invalid())

const haptic = useComponentHaptic()
const tick = () => haptic.selection()
function onNativeChange(event: Event) {
  const input = event.target as HTMLInputElement
  modelValue.value = input.checked
  tick()
  // A parent that declines the toggle: put the native input back on the model.
  void nextTick(() => (input.checked = modelValue.value))
}
function onNativeFocus() {
  fieldControl.onFocus()
}
function onNativeBlur() {
  fieldControl.onBlur()
}

// Drag the thumb: it follows the pointer, the track flips as it passes halfway, and it lands on
// the side it's released past. A tap without a drag still toggles.
const dragging = shallowRef(false)
const dragOn = shallowRef<boolean | null>(null)
let drag: { x: number; from: number; travel: number; dir: number; moved: boolean } | null = null
let swallowClick = false
function onDragStart(event: PointerEvent) {
  const track = trackEl.value
  if (isDisabled.value || props.readonly || event.button !== 0 || !track) return
  const travel = track.offsetWidth - track.offsetHeight
  const dir = getComputedStyle(track).direction === 'rtl' ? -1 : 1
  drag = { x: event.clientX, from: modelValue.value ? travel : 0, travel, dir, moved: false }
  try {
    ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  } catch {
    // An untrusted event has no active pointer to capture.
  }
}
function onDragMove(event: PointerEvent) {
  if (!drag || !thumbEl.value) return
  let dx = (event.clientX - drag.x) * drag.dir
  if (!drag.moved) {
    if (Math.abs(dx) < 3) return
    // Track 1:1 from the threshold on, so the thumb doesn't skip its 3px.
    drag.x += 3 * Math.sign(dx) * drag.dir
    dx -= 3 * Math.sign(dx)
  }
  drag.moved = true
  dragging.value = true
  const position = Math.min(drag.travel, Math.max(0, drag.from + dx))
  thumbEl.value.style.translate = `${position * drag.dir}px -50%`
  const on = position > drag.travel / 2
  if (on !== (dragOn.value ?? modelValue.value)) tick()
  dragOn.value = on
}
function endDrag(commit: boolean) {
  if (!drag) return
  const moved = drag.moved
  drag = null
  if (!moved) return
  const next = dragOn.value ?? modelValue.value
  dragging.value = false
  dragOn.value = null
  thumbEl.value?.style.removeProperty('translate')
  if (!commit) return
  // The click that follows the release would toggle it again.
  swallowClick = true
  setTimeout(() => (swallowClick = false))
  modelValue.value = next
}
const onDragEnd = () => endDrag(true)
const onDragCancel = () => endDrag(false)
function onInputClick(event: MouseEvent) {
  // Read-only: cancelled and stopped here, as `disabled`.
  if (props.readonly) {
    event.preventDefault()
    return event.stopPropagation()
  }
  forward('onClick', event)
  if (!swallowClick) return
  swallowClick = false
  event.preventDefault()
}

const dataState = computed(() => ((dragOn.value ?? modelValue.value) ? 'checked' : 'unchecked'))

// First paint: no transitions; cleared on the element, so it doesn't re-render the switch.
const fresh = useFreshGuard(() => root.value)

const root = useTemplateRef<HTMLElement>('root')
useFormReset(modelValue, () => root.value)
const inputEl = useTemplateRef<HTMLInputElement>('inputEl')
const trackEl = useTemplateRef<HTMLElement>('trackEl')
const thumbEl = useTemplateRef<HTMLElement>('thumbEl')
const parts = useStateMotion({
  key: 'switch',
  mainPart: 'root',
  motion: () => props.motion,
  root: () => root.value,
  selectors: { root: '.ui-switch', track: '.ui-switch-track', thumb: '.ui-switch-thumb' },
  // `checked` follows the thumb while it's dragged across.
  states: () => ({
    checked: dataState.value === 'checked',
    unchecked: dataState.value !== 'checked',
    invalid: isInvalid.value,
    disabled: isDisabled.value,
    dragging: dragging.value,
  }),
})
const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.switch,
  () => props.ui,
)
// Dragging across switches that share a name flips them all; one listener for the page.
armCheckDrag()

const rootPart = computed(() =>
  resolveUiPart(
    cx,
    themedUi()?.root,
    'ui-switch',
    `ui-switch--${props.size}`,
    isDisabled.value && 'ui-switch--disabled',
    props.readonly && 'ui-switch--readonly',
    !props.motion && 'ui-switch--no-anim',
  ),
)
// Parts that follow only the theme and `ui`, resolved in one pass.
const uiParts = computed(() => {
  const ui = themedUi()
  return {
    track: resolveUiPart(cx, ui?.track, 'ui-switch-track'),
    thumb: resolveUiPart(cx, ui?.thumb, 'ui-switch-thumb'),
    label: resolveUiPart(cx, ui?.label, 'ui-switch-label'),
    input: resolveUiPart(cx, ui?.input, 'ui-switch-input'),
  }
})

defineExpose({
  /** Root element. */
  el: root,
  /** Native checkbox input (`role="switch"`). */
  inputEl,
  /** Track element. */
  trackEl,
  /** Thumb element. */
  thumbEl,
  /** Whether the thumb is being dragged. */
  dragging,
  /** Its elements by part name, for your own animation; a repeated part is an array. */
  get parts() {
    return parts()
  },
})
</script>
