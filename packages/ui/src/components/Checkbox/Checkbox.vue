<template>
  <label
    ref="root"
    :class="rootPart.class"
    :style="rootPart.style"
    :data-state="dataState"
    :data-invalid="isInvalid || undefined"
    :data-fresh="fresh || undefined"
    @focusin="focusEvents.onFocusin"
    @focusout="focusEvents.onFocusout"
    v-bind="rootAttrs"
  >
    <span :class="controlClass">
      <input
        ref="inputEl"
        type="checkbox"
        :id="fieldControl.id"
        class="ui-checkbox-input"
        :checked="isChecked"
        :disabled="isDisabled"
        :name="name"
        :value="value"
        :aria-describedby="fieldControl.describedBy()"
        :aria-invalid="isInvalid || undefined"
        :aria-required="fieldControl.required() || undefined"
        @change="onNativeChange"
        @click="onNativeClick"
        @focus="onNativeFocus"
        @blur="onNativeBlur"
        v-bind="ownInputAttrs"
      />
      <span ref="boxEl" :class="boxPart.class" :style="boxPart.style" aria-hidden="true">
        <slot name="indicator" :checked="isChecked" :indeterminate="indeterminate">
          <svg
            ref="checkEl"
            :class="checkPart.class"
            :style="checkPart.style"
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
      </span>
    </span>
    <span v-if="label || $slots.default" :class="labelPart.class" :style="labelPart.style">
      <slot>{{ label }}</slot>
    </span>
  </label>
</template>

<!-- Native checkbox overlay (opacity 0) with SVG box styling + first-paint transition guard -->
<script setup lang="ts" generic="M extends CheckboxModelValue = boolean">
import './Checkbox.css'
import { withProviderDefaults } from '../../config'
import '../shared/tokens.css'
import '../../motion/timing.css'
import { computed, nextTick, onMounted, useAttrs, useModel, useTemplateRef, watchEffect } from 'vue'
import type { Ref } from 'vue'
import { useFieldControl } from '../../composables/useFieldControl'
import { useFormReset } from '../../composables/useFormReset'
import {
  useControlAttrs,
  useFocusEvents,
  useForwardedListener,
} from '../../composables/forwardedListeners'
import { useClassMerge, resolveUiPart } from '../../classes'
import type { UiPartValue } from '../../classes'
import { useThemedUi } from '../../theme'
import { useStateMotion } from '../../motion/useStateMotion'
import type { CheckboxMotion } from '../../motion/types'

defineOptions({ inheritAttrs: false })

const attrs = useAttrs()
// A click on the label reaches the root twice (the label, then the input it activates): the
// consumer's `@click` is called once, from the input's.
const { rootAttrs, inputAttrs } = useControlAttrs(attrs, ['onFocus', 'onBlur', 'onClick'])
const forward = useForwardedListener(attrs)
const ownInputAttrs = computed(() => fieldControl.own(inputAttrs.value))
const focusEvents = useFocusEvents(attrs, () => root.value)
const rawProps = withDefaults(
  defineProps<{
    /** Checked state. Bind an array to add or remove this checkbox's `value` in it (checkbox group). Unset reads as unchecked. */
    modelValue?: M
    /** Label text; the default slot replaces it. */
    label?: string
    /** Value added to an array model when checked. Checked state reflects its membership. */
    value?: CheckboxValue<M>
    /** Shows the mixed (indeterminate) state, which takes precedence over checked. @default false */
    indeterminate?: boolean
    /** Disables the checkbox and blocks interaction. @default false */
    disabled?: boolean
    /** Shows the invalid state. A surrounding `Field` in error sets it too. @default false */
    invalid?: boolean
    /** Control size. @default 'md' */
    size?: 'sm' | 'md'
    /** Native `name` for form submission. */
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
    }>
  }>(),
  { indeterminate: false, disabled: false, invalid: false, motion: undefined },
)
const props = withProviderDefaults(rawProps, { size: 'md', motion: true }, ['sm', 'md'])

// Typed by the binding outside; inside, either shape.
const modelValue = useModel(rawProps, 'modelValue') as Ref<
  boolean | (string | number)[] | undefined
>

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

const isChecked = computed(() => {
  if (Array.isArray(modelValue.value)) {
    return props.value !== undefined && modelValue.value.includes(props.value)
  }
  return !!modelValue.value
})

const fieldControl = useFieldControl({ filled: isChecked })
const isDisabled = computed(() => props.disabled || fieldControl.disabled())
const isInvalid = computed(() => props.invalid || fieldControl.invalid())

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
    inputEl.value.checked = isChecked.value
    inputEl.value.indeterminate = props.indeterminate
  })
}
function onNativeClick(event: MouseEvent) {
  forward('onClick', event)
}
function onNativeFocus() {
  fieldControl.onFocus()
}
function onNativeBlur() {
  fieldControl.onBlur()
}

const inputEl = useTemplateRef<HTMLInputElement>('inputEl')
watchEffect(() => {
  if (inputEl.value) inputEl.value.indeterminate = props.indeterminate
})

const dataState = computed(() =>
  props.indeterminate ? 'indeterminate' : isChecked.value ? 'checked' : 'unchecked',
)

// First paint only: suppress transitions to prevent drawing check on initial render
// First paint: no transitions, so a pre-checked box doesn't draw its check on load. Plain, not
// reactive, and cleared on the element itself: turning it off doesn't re-render the checkbox.
let fresh = true
onMounted(() => {
  void nextTick(() => {
    fresh = false
    root.value?.removeAttribute('data-fresh')
  })
})

const root = useTemplateRef<HTMLElement>('root')
useFormReset(modelValue, () => root.value)
const boxEl = useTemplateRef<HTMLElement>('boxEl')
const checkEl = useTemplateRef<SVGElement>('checkEl')
const parts = useStateMotion({
  key: 'checkbox',
  mainPart: 'root',
  motion: () => props.motion,
  root: () => root.value,
  selectors: {
    root: '.ui-checkbox',
    control: '.ui-checkbox-box',
    indicator: '.ui-checkbox-check',
    label: '.ui-checkbox-label',
  },
  states: () => ({
    checked: isChecked.value,
    unchecked: !isChecked.value && !props.indeterminate,
    indeterminate: props.indeterminate,
    invalid: isInvalid.value,
    disabled: isDisabled.value,
  }),
})
const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.checkbox,
  () => props.ui,
)
const rootPart = computed(() =>
  resolveUiPart(
    cx,
    themedUi()?.root,
    'ui-checkbox',
    `ui-checkbox--${props.size}`,
    isDisabled.value && 'ui-checkbox--disabled',
    !props.motion && 'ui-checkbox--no-anim',
  ),
)
const controlClass = computed(() => cx('ui-checkbox-control'))
const boxPart = computed(() =>
  resolveUiPart(
    cx,
    themedUi()?.box,
    'ui-checkbox-box',
    !!slots.indicator && 'ui-checkbox-box--custom',
  ),
)
const checkPart = computed(() => resolveUiPart(cx, themedUi()?.check, 'ui-checkbox-check'))
const labelPart = computed(() => resolveUiPart(cx, themedUi()?.label, 'ui-checkbox-label'))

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
/** What Checkbox's `v-model` can be bound to: a boolean, or an array of values for a group. */
export type CheckboxModelValue = boolean | null | undefined | readonly (string | number)[]

/** The `value` prop's type: an item of the bound array, or any string or number. */
export type CheckboxValue<M> = M extends readonly (infer V)[] ? V : string | number
</script>
