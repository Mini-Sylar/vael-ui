<template>
  <label
    ref="root"
    :class="rootPart().class"
    :style="rootPart().style"
    :data-state="isOn() ? 'checked' : 'unchecked'"
    :data-invalid="isInvalid() || undefined"
    :data-dragging="dragging || undefined"
    :data-fresh="fresh.on || undefined"
    :onFocusin="focusListened() ? focusEvents.onFocusin : undefined"
    :onFocusout="focusListened() ? focusEvents.onFocusout : undefined"
    v-bind="controlAttrs().root"
  >
    <span class="ui-switch-control">
      <input
        ref="inputEl"
        type="checkbox"
        role="switch"
        :id="fieldControl.id"
        :class="uiParts().input.class"
        :style="uiParts().input.style"
        :checked="modelValue"
        :disabled="isDisabled()"
        :name="props.name"
        :aria-checked="modelValue"
        :aria-describedby="fieldControl.describedBy()"
        :aria-invalid="isInvalid() || undefined"
        :aria-required="fieldControl.required() || undefined"
        :aria-readonly="props.readonly || undefined"
        @change="onNativeChange"
        :onFocus="fieldControl.inField ? onNativeFocus : undefined"
        :onBlur="fieldControl.inField ? onNativeBlur : undefined"
        @pointerdown="onDragStart"
        :onClick="attrs.onClick || props.readonly ? onInputClick : undefined"
        v-bind="fieldControl.own(controlAttrs().input)"
      />
      <span
        ref="trackEl"
        :class="uiParts().track.class"
        :style="uiParts().track.style"
        aria-hidden="true"
      >
        <span ref="thumbEl" :class="uiParts().thumb.class" :style="uiParts().thumb.style" />
      </span>
    </span>
    <span
      v-if="props.label || $slots.default"
      :class="uiParts().label.class"
      :style="uiParts().label.style"
    >
      <slot v-if="$slots.default">{{ props.label }}</slot>
      <template v-else>{{ props.label }}</template>
    </span>
  </label>
</template>

<!-- APG switch pattern via checkbox + role="switch"; no inline style on thumbEl for spring override -->
<script lang="ts">
const PLAIN = {
  track: plainPart('ui-switch-track'),
  thumb: plainPart('ui-switch-thumb'),
  label: plainPart('ui-switch-label'),
  input: plainPart('ui-switch-input'),
}
</script>

<script setup lang="ts">
import type { FormControlAttrs } from '../../attrs'
import { useModelProp } from '../../composables/useModelProp'
import './Switch.css'
import { withProviderDefaults } from '../../config'
import '../shared/tokens.css'
import '../../motion/timing.css'
import { nextTick, shallowRef, useAttrs, useTemplateRef } from 'vue'
import { perRender, renderProps } from '../../composables/perRender'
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
import { plainPart, useClassMerge, resolveUiPart } from '../../classes'
import type { UiPartValue } from '../../classes'
import { useThemedUi } from '../../theme'
import { useStateMotion } from '../../motion/useStateMotion'
import type { SwitchMotion } from '../../motion/types'

defineOptions({ inheritAttrs: false })

const attrs = useAttrs()
// A click on the label reaches the root twice (the label, then the input it activates): the
// consumer's `@click` is called once, from the input's.
const controlAttrs = useControlAttrs(attrs, ['onFocus', 'onBlur', 'onClick'])
const forward = useForwardedListener(attrs)
const focusEvents = useFocusEvents(attrs, () => root.value)
// Only a consumer's `@focus` or `@blur` needs the root to hear focus moving.
const focusListened = () => !!(attrs.onFocus || attrs.onBlur)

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
const props = withProviderDefaults(renderProps(rawProps), { size: 'md', motion: true }, [
  'sm',
  'md',
])

defineSlots<{
  /** Label content; replaces the `label` text. */
  default(): unknown
}>()

const fieldControl = useFieldControl({ filled: () => modelValue.value })
const isDisabled = () => props.disabled || fieldControl.disabled()
const isInvalid = () => props.invalid || fieldControl.invalid()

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
// Heard only while a press is held: a switch at rest keeps no drag listeners.
function listenDrag(input: HTMLElement, on: boolean) {
  const set = on ? 'addEventListener' : 'removeEventListener'
  input[set]('pointermove', onDragMove as EventListener)
  input[set]('pointerup', onDragEnd)
  input[set]('pointercancel', onDragCancel)
}
function onDragStart(event: PointerEvent) {
  const track = trackEl.value
  if (isDisabled() || props.readonly || event.button !== 0 || !track) return
  const travel = track.offsetWidth - track.offsetHeight
  const dir = getComputedStyle(track).direction === 'rtl' ? -1 : 1
  if (!drag) listenDrag(event.currentTarget as HTMLElement, true)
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
  if (inputEl.value) listenDrag(inputEl.value, false)
  if (!moved) return
  const next = dragOn.value ?? modelValue.value
  dragging.value = false
  dragOn.value = null
  thumbEl.value?.style.removeProperty('translate')
  if (!commit) return
  // The click that follows the release would toggle it again.
  const input = inputEl.value
  const swallow = (event: Event) => event.preventDefault()
  input?.addEventListener('click', swallow, { once: true })
  setTimeout(() => input?.removeEventListener('click', swallow))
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
}

// Follows the thumb while it's dragged across.
const isOn = () => dragOn.value ?? modelValue.value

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
  motion: () => rawProps.motion,
  root: () => root.value,
  selectors: { root: '.ui-switch', track: '.ui-switch-track', thumb: '.ui-switch-thumb' },
  // `checked` follows the thumb while it's dragged across.
  states: () => ({
    checked: isOn(),
    unchecked: !isOn(),
    invalid: rawProps.invalid || fieldControl.invalid(),
    disabled: rawProps.disabled || fieldControl.disabled(),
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

const rootPart = perRender(() =>
  resolveUiPart(
    cx,
    themedUi()?.root,
    'ui-switch',
    `ui-switch--${props.size}`,
    isDisabled() && 'ui-switch--disabled',
    props.readonly && 'ui-switch--readonly',
    !props.motion && 'ui-switch--no-anim',
  ),
)
// Parts that follow only the theme and `ui`, resolved in one pass.
const uiParts = perRender(() => {
  const ui = themedUi()
  return {
    track: ui?.track == null ? PLAIN.track : resolveUiPart(cx, ui?.track, 'ui-switch-track'),
    thumb: ui?.thumb == null ? PLAIN.thumb : resolveUiPart(cx, ui?.thumb, 'ui-switch-thumb'),
    label: ui?.label == null ? PLAIN.label : resolveUiPart(cx, ui?.label, 'ui-switch-label'),
    input: ui?.input == null ? PLAIN.input : resolveUiPart(cx, ui?.input, 'ui-switch-input'),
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
