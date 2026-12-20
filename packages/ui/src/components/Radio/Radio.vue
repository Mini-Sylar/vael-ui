<template>
  <label
    ref="root"
    :class="rootPart.class"
    :style="rootPart.style"
    :data-state="dataState"
    :data-fresh="fresh.on || undefined"
    @focusin="focusEvents.onFocusin"
    @focusout="focusEvents.onFocusout"
    v-bind="rootAttrs"
  >
    <span :class="uiParts.frame.class" :style="uiParts.frame.style">
      <input
        ref="inputEl"
        type="radio"
        :id="inputId"
        :class="uiParts.input.class"
        :style="uiParts.input.style"
        :name="ctx.name()"
        :form="ctx.form?.()"
        :value="value"
        :checked="isChecked"
        :disabled="isDisabled"
        @change="onNativeChange"
        @click="onNativeClick"
        v-bind="inputAttrs"
      />
      <span
        ref="controlEl"
        :class="uiParts.control.class"
        :style="uiParts.control.style"
        aria-hidden="true"
      >
        <span ref="dotEl" :class="uiParts.dot.class" :style="uiParts.dot.style" />
      </span>
    </span>
    <span
      v-if="label || $slots.default || description"
      :class="uiParts.text.class"
      :style="uiParts.text.style"
    >
      <span
        v-if="label || $slots.default"
        :class="uiParts.label.class"
        :style="uiParts.label.style"
      >
        <slot v-if="$slots.default" :checked="isChecked">{{ label }}</slot>
        <template v-else>{{ label }}</template>
      </span>
      <span
        v-if="description"
        :class="uiParts.description.class"
        :style="uiParts.description.style"
        >{{ description }}</span
      >
    </span>
  </label>
</template>

<!-- Injects RadioGroup's name; APG roving arrows are native; throws outside group -->
<script setup lang="ts">
import type { FormControlAttrs } from '../../attrs'
import './Radio.css'
import { withProviderDefaults } from '../../config'
import '../shared/tokens.css'
import '../../motion/timing.css'
import { computed, inject, useAttrs, useId, useTemplateRef } from 'vue'
import { useFreshGuard } from '../../composables/dom'
import { radioGroupKey } from '../RadioGroup/radioGroupTypes'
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
  defineProps<
    {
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
        /** The native input, laid over the control as its hit area. */
        input: UiPartValue
      }>
    } & /* @vue-ignore */ FormControlAttrs<'disabled' | 'value'>
  >(),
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
const fresh = useFreshGuard(() => root.value)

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
// Parts that follow only the theme and `ui`, resolved in one pass.
const uiParts = computed(() => {
  const ui = themedUi()
  return {
    frame: resolveUiPart(cx, ui?.frame, 'ui-radio-frame'),
    control: resolveUiPart(cx, ui?.control, 'ui-radio-control'),
    dot: resolveUiPart(cx, ui?.dot, 'ui-radio-dot'),
    text: resolveUiPart(cx, ui?.text, 'ui-radio-text'),
    label: resolveUiPart(cx, ui?.label, 'ui-radio-label'),
    input: resolveUiPart(cx, ui?.input, 'ui-radio-input'),
    description: resolveUiPart(cx, ui?.description, 'ui-radio-description'),
  }
})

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
