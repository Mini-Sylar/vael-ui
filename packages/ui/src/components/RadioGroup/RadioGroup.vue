<template>
  <div
    ref="root"
    role="radiogroup"
    :id="fieldControl.id"
    :class="rootPart.class"
    :style="rootPart.style"
    :data-invalid="isInvalid || undefined"
    :aria-labelledby="fieldControl.labelledBy()"
    :aria-describedby="fieldControl.describedBy()"
    :aria-invalid="isInvalid || undefined"
    :aria-required="fieldControl.required() || undefined"
    @focusin="focusEvents.onFocusin"
    @focusout="focusEvents.onFocusout"
    v-bind="rootAttrs"
  >
    <slot />
  </div>
</template>

<script lang="ts">
import { useModelProp } from '../../composables/useModelProp'
import type { InjectionKey } from 'vue'

export interface RadioGroupContext {
  /** Shared native `name` every Radio's input binds to. */
  name: () => string
  /** The `form` attribute set on the group, for each Radio's input. */
  form?: () => string | undefined
  isChecked: (value: string | number) => boolean
  select: (value: string | number) => void
  disabled: () => boolean
  invalid?: () => boolean
}

/** Injection key for RadioGroup context. */
export const radioGroupKey: InjectionKey<RadioGroupContext> = Symbol('ui-radio-group')

/** What RadioGroup's `v-model` can be bound to: a Radio's value, or unset. */
export type RadioGroupModelValue = string | number | null | undefined
</script>

<!-- Compound component: owns model and shared name; native radios give APG roving arrows for free; orientation is layout-only -->
<script setup lang="ts" generic="M extends RadioGroupModelValue = string | number | null">
import type { FormControlAttrs } from '../../attrs'
import './RadioGroup.css'
import '../shared/tokens.css'
import '../../motion/timing.css'
import { computed, nextTick, provide, useAttrs, useId, useTemplateRef } from 'vue'
import { omitAttrs, useFocusEvents } from '../../composables/forwardedListeners'
import { useFieldControl } from '../../composables/useFieldControl'
import { endFieldScope } from '../../composables/fieldContext'
import { useFormReset } from '../../composables/useFormReset'
import { useClassMerge, resolveUiPart } from '../../classes'
import type { UiPartValue } from '../../classes'
import { useThemedUi } from '../../theme'
import { useStateMotion } from '../../motion/useStateMotion'
import type { RadioGroupMotion } from '../../motion/types'

defineOptions({ inheritAttrs: false })

const attrs = useAttrs()
const rootAttrs = computed(() => fieldControl.own(omitAttrs(attrs, ['onFocus', 'onBlur', 'form'])))
const focusEvents = useFocusEvents(attrs, () => root.value)

const props = withDefaults(
  defineProps<
    {
      /** Value of the selected Radio. Unset or `null`, none is selected. */
      modelValue?: M
      /** Read to tell a `v-model` from a starting value. */
      'onUpdate:modelValue'?: (value: M) => void
      /** Native `name` shared by every Radio's input. Auto-generated when omitted. */
      name?: string
      /** Disables every Radio in the group. @default false */
      disabled?: boolean
      /** Lays the radios out in a row or a column. @default 'vertical' */
      orientation?: 'horizontal' | 'vertical'
      /** Class and style overrides for each part. */
      ui?: Partial<{ root: UiPartValue }>
      /** How it moves: its appearance (`{ initial: { root: { opacity: 0, y: 4 } } }`); each Radio keeps its own `motion`. `false` turns its own animation off. */
      motion?: RadioGroupMotion
    } & /* @vue-ignore */ FormControlAttrs<'disabled' | 'name' | 'onChange'>
  >(),
  {
    disabled: false,
    orientation: 'vertical',
    // Absent must read as unset, not `false` (Vue's boolean casting would turn motion off).
    motion: undefined,
  },
)

// Typed by the binding outside; it only ever writes a Radio's value.
const modelValue = useModelProp<RadioGroupModelValue>(props, 'modelValue', (value) =>
  emit('update:modelValue', value as M),
)

const emit = defineEmits<{
  /** Fires when you select a different Radio (`v-model`), with its value. */
  'update:modelValue': [value: M]
  /** Fires when you select a different Radio, with its value. */
  change: [value: M]
}>()

defineSlots<{
  /** The group's `Radio` items. */
  default?(): unknown
}>()

const fieldControl = useFieldControl({ filled: () => modelValue.value != null })
// The group takes the Field's label; a Switch or field among its options doesn't.
endFieldScope()
const isInvalid = computed(() => fieldControl.invalid())

const generatedName = useId()

function select(value: string | number) {
  if (modelValue.value === value) return
  modelValue.value = value
  emit('change', value as M)
  // A parent that declines the change: put the native radios back on the model.
  void nextTick(() => {
    const name = props.name ?? generatedName
    for (const input of root.value?.querySelectorAll<HTMLInputElement>('.ui-radio-input') ?? [])
      if (input.name === name) input.checked = input.value === String(modelValue.value)
  })
}

provide<RadioGroupContext>(radioGroupKey, {
  name: () => props.name ?? generatedName,
  form: () => attrs.form as string | undefined,
  isChecked: (value) => modelValue.value === value,
  select,
  disabled: () => props.disabled || fieldControl.disabled(),
  invalid: () => isInvalid.value,
})

const root = useTemplateRef<HTMLElement>('root')
useFormReset(modelValue, () => root.value)
const parts = useStateMotion({
  key: 'radioGroup',
  mainPart: 'root',
  motion: () => props.motion,
  root: () => root.value,
  selectors: { root: '.ui-radio-group' },
  states: () => ({}),
})
const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.radioGroup,
  () => props.ui,
)
const rootPart = computed(() =>
  resolveUiPart(
    cx,
    themedUi()?.root,
    'ui-radio-group',
    props.orientation === 'vertical' && 'ui-radio-group--vertical',
  ),
)

defineExpose({
  /** Root element. */
  el: root,
  /** Its elements by part name, for your own animation; a repeated part is an array. */
  get parts() {
    return parts()
  },
})
</script>
