<template>
  <label
    ref="root"
    :class="rootPart.class"
    :style="rootPart.style"
    :data-state="dataState"
    :data-fresh="fresh || undefined"
    @focusin="focusEvents.onFocusin"
    @focusout="focusEvents.onFocusout"
    v-bind="rootAttrs"
  >
    <span :class="framePart.class" :style="framePart.style">
      <input
        ref="inputEl"
        type="radio"
        :id="inputId"
        class="ui-radio-input"
        :name="ctx.name()"
        :value="value"
        :checked="isChecked"
        :disabled="isDisabled"
        @change="onNativeChange"
        @click="onNativeClick"
        v-bind="inputAttrs"
      />
      <span
        ref="controlEl"
        :class="controlPart.class"
        :style="controlPart.style"
        aria-hidden="true"
      >
        <span ref="dotEl" :class="dotPart.class" :style="dotPart.style" />
      </span>
    </span>
    <span
      v-if="label || $slots.default || description"
      :class="textPart.class"
      :style="textPart.style"
    >
      <span v-if="label || $slots.default" :class="labelPart.class" :style="labelPart.style">
        <slot :checked="isChecked">{{ label }}</slot>
      </span>
      <span v-if="description" :class="descriptionPart.class" :style="descriptionPart.style">{{
        description
      }}</span>
    </span>
  </label>
</template>

<!-- Injects RadioGroup's name; APG roving arrows are native; throws outside group -->
<script setup lang="ts">
import './Radio.css'
import { withProviderDefaults } from '../../config'
import '../shared/tokens.css'
import '../../motion/timing.css'
import { computed, inject, nextTick, onMounted, useAttrs, useId, useTemplateRef } from 'vue'
import { radioGroupKey } from '../RadioGroup/RadioGroup.vue'
import {
  useControlAttrs,
  useFocusEvents,
  useForwardedListener,
} from '../../composables/forwardedListeners'
import { useClassMerge, resolveUiPart } from '../../classes'
import type { UiPartValue } from '../../classes'
import { useThemedUi } from '../../theme'
import { useStateMotion } from '../../motion/useStateMotion'
import type { RadioMotion } from '../../motion/types'

defineOptions({ inheritAttrs: false })

const attrs = useAttrs()
// A click on the label reaches the root twice (the label, then the input it activates): the
// consumer's `@click` is called once, from the input's.
const { rootAttrs, inputAttrs } = useControlAttrs(attrs, ['onFocus', 'onBlur', 'onClick'])
const forward = useForwardedListener(attrs)
const focusEvents = useFocusEvents(attrs, () => root.value)
const rawProps = withDefaults(
  defineProps<{
    /** Value the parent RadioGroup's model takes when this radio is selected. */
    value: string | number
    /** Label text; the default slot replaces it. */
    label?: string
    /** Disables this radio. The parent RadioGroup's `disabled` also disables it. */
    disabled?: boolean
    /** Secondary line under the label. */
    description?: string
    /**
     * How it moves: its appearance (`{ initial: { control: { opacity: 0, scale: 0.8 } } }`) and its
     * states, like `checked` or `invalid` (`{ states: { checked: { control: { scale: '1.1' } } } }`).
     * `false` turns its own animation off, built-in transitions too; animate the exposed `controlEl`/`dotEl` yourself.
     * @default true
     */
    motion?: RadioMotion
    /** Class and style overrides for each part. */
    ui?: Partial<{
      root: UiPartValue
      /** The box that sizes the circle; set `inlineSize` and `blockSize` here for a bigger swatch. */
      frame: UiPartValue
      /** The circle. */
      control: UiPartValue
      /** The dot inside the circle while selected. */
      dot: UiPartValue
      /** The wrapper around the label and the description, for laying them out in a custom tile. */
      text: UiPartValue
      label: UiPartValue
      description: UiPartValue
    }>
  }>(),
  { motion: undefined },
)
const props = withProviderDefaults(rawProps, { motion: true })

defineSlots<{
  /** Label content; replaces the `label` text. Receives `checked`. */
  default(props: { checked: boolean }): unknown
}>()

const injectedCtx = inject(radioGroupKey)
if (!injectedCtx) {
  throw new Error('Radio must be rendered inside a RadioGroup')
}
const ctx = injectedCtx

const isChecked = computed(() => ctx.isChecked(props.value))
const isDisabled = computed(() => props.disabled || ctx.disabled())

function onNativeChange() {
  ctx.select(props.value)
}

function onNativeClick(event: MouseEvent) {
  forward('onClick', event)
}

const dataState = computed(() => (isChecked.value ? 'checked' : 'unchecked'))

// First paint: no transitions; cleared on the element, so it doesn't re-render the radio.
let fresh = true
onMounted(() => {
  void nextTick(() => {
    fresh = false
    root.value?.removeAttribute('data-fresh')
  })
})

const inputId = useId()
const root = useTemplateRef<HTMLElement>('root')
const inputEl = useTemplateRef<HTMLInputElement>('inputEl')
const controlEl = useTemplateRef<HTMLElement>('controlEl')
const dotEl = useTemplateRef<HTMLElement>('dotEl')
const parts = useStateMotion({
  key: 'radio',
  mainPart: 'root',
  motion: () => props.motion,
  root: () => root.value,
  selectors: {
    root: '.ui-radio',
    control: '.ui-radio-control',
    label: '.ui-radio-label',
    description: '.ui-radio-description',
  },
  states: () => ({
    checked: isChecked.value,
    unchecked: !isChecked.value,
    invalid: ctx.invalid?.(),
    disabled: isDisabled.value,
  }),
})
const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.radio,
  () => props.ui,
)
const rootPart = computed(() =>
  resolveUiPart(
    cx,
    themedUi()?.root,
    'ui-radio',
    isDisabled.value && 'ui-radio--disabled',
    !props.motion && 'ui-radio--no-anim',
  ),
)
const framePart = computed(() => resolveUiPart(cx, themedUi()?.frame, 'ui-radio-frame'))
const controlPart = computed(() => resolveUiPart(cx, themedUi()?.control, 'ui-radio-control'))
const dotPart = computed(() => resolveUiPart(cx, themedUi()?.dot, 'ui-radio-dot'))
const textPart = computed(() => resolveUiPart(cx, themedUi()?.text, 'ui-radio-text'))
const labelPart = computed(() => resolveUiPart(cx, themedUi()?.label, 'ui-radio-label'))
const descriptionPart = computed(() =>
  resolveUiPart(cx, themedUi()?.description, 'ui-radio-description'),
)

defineExpose({
  /** Root element. */
  el: root,
  /** Native radio input. */
  inputEl,
  /** The circle that fills when selected. */
  controlEl,
  /** The dot inside it. */
  dotEl,
  /** Its elements by part name, for your own animation; a repeated part is an array. */
  get parts() {
    return parts()
  },
})
</script>
