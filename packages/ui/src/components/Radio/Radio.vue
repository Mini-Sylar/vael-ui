<template>
  <label
    ref="root"
    :class="rootPart().class"
    :style="rootPart().style"
    :data-state="isChecked() ? 'checked' : 'unchecked'"
    :data-fresh="fresh.on || undefined"
    :onFocusin="focusListened() ? focusEvents.onFocusin : undefined"
    :onFocusout="focusListened() ? focusEvents.onFocusout : undefined"
    v-bind="controlAttrs().root"
  >
    <span :class="uiParts().frame.class" :style="uiParts().frame.style">
      <input
        ref="inputEl"
        type="radio"
        :id="inputId"
        :class="uiParts().input.class"
        :style="uiParts().input.style"
        :name="ctx.name()"
        :form="ctx.form?.()"
        :value="own().value"
        :checked="isChecked()"
        :disabled="isDisabled()"
        @change="onNativeChange"
        :onClick="attrs.onClick ? onNativeClick : undefined"
        v-bind="controlAttrs().input"
      />
      <span
        ref="controlEl"
        :class="uiParts().control.class"
        :style="uiParts().control.style"
        aria-hidden="true"
      >
        <span ref="dotEl" :class="uiParts().dot.class" :style="uiParts().dot.style" />
      </span>
    </span>
    <span
      v-if="own().label || $slots.default || own().description"
      :class="uiParts().text.class"
      :style="uiParts().text.style"
    >
      <span
        v-if="own().label || $slots.default"
        :class="uiParts().label.class"
        :style="uiParts().label.style"
      >
        <slot v-if="$slots.default" :checked="isChecked()">{{ own().label }}</slot>
        <template v-else>{{ own().label }}</template>
      </span>
      <span
        v-if="own().description"
        :class="uiParts().description.class"
        :style="uiParts().description.style"
        >{{ own().description }}</span
      >
    </span>
  </label>
</template>

<!-- Injects RadioGroup's name; APG roving arrows are native; throws outside group -->
<script lang="ts">
const PLAIN = {
  frame: plainPart('ui-radio-frame'),
  control: plainPart('ui-radio-control'),
  dot: plainPart('ui-radio-dot'),
  text: plainPart('ui-radio-text'),
  label: plainPart('ui-radio-label'),
  input: plainPart('ui-radio-input'),
  description: plainPart('ui-radio-description'),
}
</script>

<script setup lang="ts">
import type { FormControlAttrs } from '../../attrs'
import './Radio.css'
import { withProviderDefaults } from '../../config'
import '../shared/tokens.css'
import '../../motion/timing.css'
import { inject, useAttrs, useId, useTemplateRef } from 'vue'
import { perRender, renderProps } from '../../composables/perRender'
import { useFreshGuard } from '../../composables/dom'
import { radioGroupKey } from '../RadioGroup/radioGroupTypes'
import {
  useControlAttrs,
  useFocusEvents,
  useForwardedListener,
} from '../../composables/forwardedListeners'
import { plainPart, useClassMerge, resolveUiPart } from '../../classes'
import type { UiPartValue } from '../../classes'
import { useThemedUi } from '../../theme'
import { useStateMotion } from '../../motion/useStateMotion'
import type { RadioMotion } from '../../motion/types'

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
const props = withProviderDefaults(renderProps(rawProps), { motion: true })
// For the template, whose types would take `props` itself for a ref: it has a `value`.
const own = () => props

defineSlots<{
  /** Label content; replaces the `label` text. Receives `checked`. */
  default(props: { checked: boolean }): unknown
}>()

const injectedCtx = inject(radioGroupKey)
if (!injectedCtx) {
  throw new Error('Radio must be rendered inside a RadioGroup')
}
const ctx = injectedCtx

const isChecked = () => ctx.isChecked(rawProps.value)
const isDisabled = () => props.disabled || ctx.disabled()

function onNativeChange() {
  ctx.select(props.value)
}

function onNativeClick(event: MouseEvent) {
  forward('onClick', event)
}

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
  motion: () => rawProps.motion,
  root: () => root.value,
  selectors: {
    root: '.ui-radio',
    control: '.ui-radio-control',
    label: '.ui-radio-label',
    description: '.ui-radio-description',
  },
  states: () => ({
    checked: isChecked(),
    unchecked: !isChecked(),
    invalid: ctx.invalid?.(),
    disabled: rawProps.disabled || ctx.disabled(),
  }),
})
const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.radio,
  () => props.ui,
)
const rootPart = perRender(() =>
  resolveUiPart(
    cx,
    themedUi()?.root,
    'ui-radio',
    isDisabled() && 'ui-radio--disabled',
    !props.motion && 'ui-radio--no-anim',
  ),
)
// Parts that follow only the theme and `ui`, resolved in one pass.
const uiParts = perRender(() => {
  const ui = themedUi()
  return {
    frame: ui?.frame == null ? PLAIN.frame : resolveUiPart(cx, ui?.frame, 'ui-radio-frame'),
    control:
      ui?.control == null ? PLAIN.control : resolveUiPart(cx, ui?.control, 'ui-radio-control'),
    dot: ui?.dot == null ? PLAIN.dot : resolveUiPart(cx, ui?.dot, 'ui-radio-dot'),
    text: ui?.text == null ? PLAIN.text : resolveUiPart(cx, ui?.text, 'ui-radio-text'),
    label: ui?.label == null ? PLAIN.label : resolveUiPart(cx, ui?.label, 'ui-radio-label'),
    input: ui?.input == null ? PLAIN.input : resolveUiPart(cx, ui?.input, 'ui-radio-input'),
    description:
      ui?.description == null
        ? PLAIN.description
        : resolveUiPart(cx, ui?.description, 'ui-radio-description'),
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
