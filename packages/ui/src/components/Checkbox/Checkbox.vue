<template>
  <label
    ref="root"
    :class="rootPart().class"
    :style="rootPart().style"
    :data-state="dataState()"
    :data-invalid="isInvalid() || undefined"
    :data-fresh="fresh.on || undefined"
    :onFocusin="focusListened() ? focusEvents.onFocusin : undefined"
    :onFocusout="focusListened() ? focusEvents.onFocusout : undefined"
    v-bind="controlAttrs().root"
  >
    <span class="ui-checkbox-control">
      <input
        ref="inputEl"
        type="checkbox"
        :id="fieldControl.id"
        :class="uiParts().input.class"
        :style="uiParts().input.style"
        :checked="isChecked()"
        :indeterminate="own().indeterminate"
        :disabled="isDisabled()"
        :name="own().name"
        :value="own().value"
        :aria-describedby="fieldControl.describedBy()"
        :aria-invalid="isInvalid() || undefined"
        :aria-required="fieldControl.required() || undefined"
        :aria-readonly="own().readonly || undefined"
        @change="onNativeChange"
        :onClick="attrs.onClick || own().readonly ? onNativeClick : undefined"
        :onFocus="fieldControl.inField ? onNativeFocus : undefined"
        :onBlur="fieldControl.inField ? onNativeBlur : undefined"
        v-bind="fieldControl.own(controlAttrs().input)"
      />
      <span
        ref="boxEl"
        :class="uiParts().box.class"
        :style="uiParts().box.style"
        aria-hidden="true"
      >
        <!-- Without the slot, no fragment and its two anchors per checkbox. -->
        <slot
          v-if="$slots.indicator"
          name="indicator"
          :checked="isChecked()"
          :indeterminate="own().indeterminate"
        >
          <svg
            ref="checkEl"
            :class="uiParts().check.class"
            :style="uiParts().check.style"
            viewBox="0 0 16 16"
            width="12"
            height="12"
            fill="none"
          >
            <path
              d="M3.5 8.5l3 3 6-7"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        </slot>
        <svg
          v-else
          ref="checkEl"
          :class="uiParts().check.class"
          :style="uiParts().check.style"
          viewBox="0 0 16 16"
          width="12"
          height="12"
          fill="none"
        >
          <path
            d="M3.5 8.5l3 3 6-7"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
      </span>
    </span>
    <span
      v-if="own().label || $slots.default"
      :class="uiParts().label.class"
      :style="uiParts().label.style"
    >
      <slot v-if="$slots.default">{{ own().label }}</slot>
      <template v-else>{{ own().label }}</template>
    </span>
  </label>
</template>

<!-- Native checkbox overlay (opacity 0) with SVG box styling + first-paint transition guard -->
<script setup lang="ts" generic="M extends CheckboxModelValue = boolean">
import type { FormControlAttrs } from '../../attrs'
import { useModelProp } from '../../composables/useModelProp'
import './Checkbox.css'
import { withProviderDefaults } from '../../config'
import '../shared/tokens.css'
import '../../motion/timing.css'
import { nextTick, useAttrs, useTemplateRef } from 'vue'
import { perRender, renderProps } from '../../composables/perRender'
import { useFreshGuard } from '../../composables/dom'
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
import type { CheckboxMotion } from '../../motion/types'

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
      /** Checked state. Bind an array to add or remove this checkbox's `value` in it (checkbox group). Unset reads as unchecked. */
      modelValue?: M
      /** Read to tell a `v-model` from a starting value. */
      'onUpdate:modelValue'?: (value: M) => void
      /** Label text; the default slot replaces it. */
      label?: string
      /** Value added to an array model when checked. Checked state reflects its membership. */
      value?: CheckboxValue<M>
      /** Shows the mixed (indeterminate) state, which takes precedence over checked. @default false */
      indeterminate?: boolean
      /** Disables the checkbox and blocks interaction. @default false */
      disabled?: boolean
      /** Shows the state without letting it change: still focusable, not dimmed, read as read-only. @default false */
      readonly?: boolean
      /** Shows the invalid state. A surrounding `Field` in error sets it too. @default false */
      invalid?: boolean
      /** Control size. @default 'md' */
      size?: 'sm' | 'md'
      /**
       * Native `name` for form submission. Boxes sharing one are a group: press a box and drag
       * across the others, and each takes the state the first is switching to.
       */
      name?: string
      /**
       * How it moves: its appearance (`{ initial: { control: { opacity: 0, scale: 0.8 } } }`) and its
       * states, like `checked`, `indeterminate` or `invalid` (`{ states: { checked: { control: { scale: '1.1' } } } }`).
       * `false` turns its own animation off, built-in transitions too; animate the exposed `boxEl`/`checkEl` yourself.
       * @default true
       */
      motion?: CheckboxMotion
      /** Class and style overrides for each part. */
      ui?: Partial<{
        root: UiPartValue
        /** The visual box the mark sits in; round it or turn it for your own shape. */
        box: UiPartValue
        /** The built-in check mark SVG. */
        check: UiPartValue
        label: UiPartValue
        /** The native input, laid over the control as its hit area. */
        input: UiPartValue
      }>
    } & /* @vue-ignore */ FormControlAttrs<
      'disabled' | 'indeterminate' | 'name' | 'onChange' | 'readonly' | 'size' | 'value'
    >
  >(),
  { indeterminate: false, disabled: false, invalid: false, motion: undefined },
)
const props = withProviderDefaults(renderProps(rawProps), { size: 'md', motion: true }, [
  'sm',
  'md',
])
// For the template, whose types would take `props` itself for a ref: it has a `value`.
const own = () => props

// Typed by the binding outside; inside, either shape.
const modelValue = useModelProp<boolean | (string | number)[] | undefined>(
  rawProps,
  'modelValue',
  (value) => emit('update:modelValue', value as M),
)

const emit = defineEmits<{
  /** Fires when you toggle the checkbox (`v-model`): the checked state, or the array with `value` added or removed. */
  'update:modelValue': [value: M]
  /** Fires when you toggle the checkbox, with its new checked state. */
  change: [checked: boolean]
}>()

const slots = defineSlots<{
  /** Label content; replaces the `label` text. */
  default?(): unknown
  /** Your own mark inside the box, in place of the check and the indeterminate dash. */
  indicator?(props: { checked: boolean; indeterminate: boolean }): unknown
}>()

// Dragging across boxes that share a name ticks them all; one listener for the page.
armCheckDrag()

const isChecked = () => {
  const model = modelValue.value
  if (!Array.isArray(model)) return !!model
  return rawProps.value !== undefined && model.includes(rawProps.value)
}

const fieldControl = useFieldControl({ filled: isChecked })
const isDisabled = () => props.disabled || fieldControl.disabled()
const isInvalid = () => props.invalid || fieldControl.invalid()

function onNativeChange(event: Event) {
  const checked = (event.target as HTMLInputElement).checked
  if (Array.isArray(modelValue.value)) {
    modelValue.value = checked
      ? [...modelValue.value, props.value as string | number]
      : modelValue.value.filter((v) => v !== props.value)
  } else {
    modelValue.value = checked
  }
  emit('change', checked)
  // A parent that declines the toggle: put the native input back on the model.
  void nextTick(() => {
    if (!inputEl.value) return
    inputEl.value.checked = isChecked()
    inputEl.value.indeterminate = props.indeterminate
  })
}
function onNativeClick(event: MouseEvent) {
  // A checkbox has no native readonly: cancel the click and stop it here, as `disabled`.
  if (props.readonly) {
    event.preventDefault()
    return event.stopPropagation()
  }
  forward('onClick', event)
}
function onNativeFocus() {
  fieldControl.onFocus()
}
function onNativeBlur() {
  fieldControl.onBlur()
}

const inputEl = useTemplateRef<HTMLInputElement>('inputEl')

const dataState = () =>
  props.indeterminate ? 'indeterminate' : isChecked() ? 'checked' : 'unchecked'

// First paint: no transitions, so a pre-checked box doesn't draw its check on load.
const fresh = useFreshGuard(() => root.value)

const root = useTemplateRef<HTMLElement>('root')
useFormReset(modelValue, () => root.value)
const boxEl = useTemplateRef<HTMLElement>('boxEl')
const checkEl = useTemplateRef<SVGElement>('checkEl')
const parts = useStateMotion({
  key: 'checkbox',
  mainPart: 'root',
  motion: () => rawProps.motion,
  root: () => root.value,
  selectors: {
    root: '.ui-checkbox',
    control: '.ui-checkbox-box',
    indicator: '.ui-checkbox-check',
    label: '.ui-checkbox-label',
  },
  states: () => ({
    checked: isChecked(),
    unchecked: !isChecked() && !rawProps.indeterminate,
    indeterminate: rawProps.indeterminate,
    invalid: rawProps.invalid || fieldControl.invalid(),
    disabled: rawProps.disabled || fieldControl.disabled(),
  }),
})
const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.checkbox,
  () => props.ui,
)
const rootPart = perRender(() =>
  resolveUiPart(
    cx,
    themedUi()?.root,
    'ui-checkbox',
    `ui-checkbox--${props.size}`,
    isDisabled() && 'ui-checkbox--disabled',
    props.readonly && 'ui-checkbox--readonly',
    !props.motion && 'ui-checkbox--no-anim',
  ),
)
// Parts that follow only the theme and `ui`, resolved in one pass.
const uiParts = perRender(() => {
  const ui = themedUi()
  return {
    box: resolveUiPart(
      cx,
      ui?.box,
      'ui-checkbox-box',
      !!slots.indicator && 'ui-checkbox-box--custom',
    ),
    check: ui?.check == null ? PLAIN.check : resolveUiPart(cx, ui?.check, 'ui-checkbox-check'),
    label: ui?.label == null ? PLAIN.label : resolveUiPart(cx, ui?.label, 'ui-checkbox-label'),
    input: ui?.input == null ? PLAIN.input : resolveUiPart(cx, ui?.input, 'ui-checkbox-input'),
  }
})

defineExpose({
  /** Root element. */
  el: root,
  /** Native checkbox input. */
  inputEl,
  /** Visual box element. */
  boxEl,
  /** Check-mark SVG element. */
  checkEl,
  /** Its elements by part name, for your own animation; a repeated part is an array. */
  get parts() {
    return parts()
  },
})
</script>

<script lang="ts">
const PLAIN = {
  check: plainPart('ui-checkbox-check'),
  label: plainPart('ui-checkbox-label'),
  input: plainPart('ui-checkbox-input'),
}

/** What Checkbox's `v-model` can be bound to: a boolean, or an array of values for a group. */
export type CheckboxModelValue = boolean | null | undefined | readonly (string | number)[]

/** The `value` prop's type: an item of the bound array, or any string or number. */
export type CheckboxValue<M> = M extends readonly (infer V)[] ? V : string | number
</script>
