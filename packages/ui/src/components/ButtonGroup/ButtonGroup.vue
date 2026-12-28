<template>
  <div
    ref="root"
    role="group"
    :aria-label="ariaLabel"
    :class="rootPart.class"
    :style="rootPart.style"
    v-bind="attrs"
  >
    <slot />
  </div>
</template>

<script lang="ts">
export type ButtonGroupValue = string | number
</script>

<script setup lang="ts">
import type { ElementAttrs } from '../../attrs'
import { useModelProp } from '../../composables/useModelProp'
import './ButtonGroup.css'
import '../shared/tokens.css'
import '../../motion/timing.css'
import { computed, provide, useAttrs, useTemplateRef } from 'vue'
import { buttonGroupKey } from '../../composables/buttonGroup'
import type { ButtonGroupContext } from '../../composables/buttonGroup'
import { useClassMerge, resolveUiPart } from '../../classes'
import type { UiPartValue } from '../../classes'
import { useThemedUi } from '../../theme'
import { useStateMotion } from '../../motion/useStateMotion'
import type { ButtonGroupMotion } from '../../motion/types'

defineOptions({ inheritAttrs: false })

const attrs = useAttrs()
const props = withDefaults(
  defineProps<
    {
      /** Whether the buttons sit in a row or a column. @default 'horizontal' */
      orientation?: 'horizontal' | 'vertical'
      /** Joins the buttons into one segmented control. `false` keeps them apart with a gap, for a row
       * of pills or chips; the group, `v-model` and toggling stay the same. @default true */
      attached?: boolean
      /** Accessible name for the group. */
      ariaLabel?: string
      /** With `v-model`: several buttons can be on at once, and the model is an array of their
       * `value`s. Otherwise one at a time. @default false */
      multiple?: boolean
      /** With `v-model`, one at a time: clicking the button that's on turns it off. Set `false` for
       * a choice that always has one (text alignment). @default true */
      allowEmpty?: boolean
      /** How it moves: its appearance (`{ initial: { root: { opacity: 0, y: 4 } } }`); its buttons keep their own `motion`. `false` turns its own animation off. */
      motion?: ButtonGroupMotion
      /** Class and style overrides for each part. */
      ui?: Partial<{ root: UiPartValue }>
    } & {
      /**
       * Opt-in toggles. Bind it, and every Button inside with a `value` turns on and off, with
       * `aria-pressed` set for you: one value at a time, or an array with `multiple`. Unbound, the
       * group is purely visual, as before.
       */
      modelValue?: ButtonGroupValue | readonly ButtonGroupValue[] | null | undefined
      /** Read to tell a `v-model` from a starting value. */
      'onUpdate:modelValue'?: (
        value: ButtonGroupValue | readonly ButtonGroupValue[] | null | undefined,
      ) => void
    } & /* @vue-ignore */ ElementAttrs<'multiple'>
  >(),
  {
    orientation: 'horizontal',
    attached: true,
    ariaLabel: undefined,
    multiple: false,
    allowEmpty: true,
    ui: undefined,
    // Absent must read as unset, not `false` (Vue's boolean casting would turn motion off).
    motion: undefined,
  },
)
const emit = defineEmits<{
  /** Fires when `modelValue` changes (`v-model`). */
  'update:modelValue': [value: ButtonGroupValue | readonly ButtonGroupValue[] | null | undefined]
}>()
const model = useModelProp<ButtonGroupValue | readonly ButtonGroupValue[] | null | undefined>(
  props,
  'modelValue',
  (value) => emit('update:modelValue', value),
  () => undefined,
)

provide<ButtonGroupContext>(buttonGroupKey, {
  // A `v-model` that starts out `undefined` is one too.
  toggles: () => model.value !== undefined || !!props['onUpdate:modelValue'],
  isPressed: (value) =>
    props.multiple
      ? Array.isArray(model.value) && model.value.includes(value)
      : model.value === value,
  toggle: (value) => {
    if (props.multiple) {
      const current = Array.isArray(model.value) ? model.value : []
      model.value = current.includes(value)
        ? current.filter((v) => v !== value)
        : [...current, value]
    } else if (model.value === value) {
      if (props.allowEmpty) model.value = null
    } else {
      model.value = value
    }
  },
})

defineSlots<{
  /** The grouped buttons. */
  default(): unknown
}>()

const root = useTemplateRef<HTMLElement>('root')
const parts = useStateMotion({
  key: 'buttonGroup',
  mainPart: 'root',
  motion: () => props.motion,
  root: () => root.value,
  selectors: { root: '.ui-button-group' },
  states: () => ({}),
})
const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.buttonGroup,
  () => props.ui,
)

const rootPart = computed(() =>
  resolveUiPart(
    cx,
    themedUi()?.root,
    'ui-button-group',
    props.orientation === 'vertical' && 'ui-button-group--vertical',
    props.attached ? 'ui-button-group--attached' : 'ui-button-group--separate',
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
