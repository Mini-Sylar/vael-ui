<template>
  <div
    ref="root"
    :class="rootClass"
    :style="[rootStyle, attrs.style as never]"
    :data-state="dataState"
    :data-ui-frame="props.size"
    :data-focus-visible="focusVisible || undefined"
    @mousedown="onFrameMousedown"
  >
    <span
      v-if="$slots.start"
      :ref="setStartEl"
      :class="uiParts.start.class"
      :style="uiParts.start.style"
      ><slot name="start"
    /></span>
    <!-- readonly || undefined: Vapor compiler requires undefined, not false, to omit the attribute -->
    <input
      ref="inputEl"
      v-bind="restAttrs"
      :id="(restAttrs.id as string | undefined) ?? fieldControl.id"
      :type="type"
      :class="uiParts.input.class"
      :style="uiParts.input.style"
      :value="modelValue"
      :placeholder="placeholder"
      :disabled="isDisabled"
      :readonly="readonly || undefined"
      :aria-describedby="describedBy"
      :aria-invalid="isInvalid || undefined"
      :aria-required="fieldControl.required() || undefined"
      :aria-busy="loading || undefined"
      :data-ui-display="overlayOn ? displayMode : undefined"
      @input="onNativeInput"
      @change="onNativeChange"
      @focus="onNativeFocus"
      @blur="onNativeBlur"
    />
    <span
      v-if="overlayOn"
      :ref="overlay.track"
      class="ui-input-display"
      :style="overlay.style.value"
      aria-hidden="true"
    >
      <span class="ui-input-display-track" :style="{ translate: `${-overlay.scroll.value.x}px 0` }">
        <slot
          name="display"
          :value="modelValue"
          :placeholder="placeholder ?? ''"
          :focused="focused"
        >
          <!-- The placeholder is the same text element, so the first value crossfades in too. -->
          <LazyAnimatedText
            :class="modelValue === '' && 'ui-input-display-placeholder'"
            :value="heldBlank ? '' : modelValue === '' ? (placeholder ?? '') : modelValue"
          />
        </slot>
      </span>
    </span>
    <BaseTransition
      v-if="clearMounted()"
      v-bind="
        transitionProps({
          name: 'ui-clear',
          appear: afterMount,
          onEnter: measureClearSpace,
          onLeave: startClearLeave,
          onLeaveCancelled: resetLeaveStyles,
        })
      "
    >
      <button
        v-if="clearable && modelValue !== '' && !isDisabled && !readonly"
        type="button"
        :class="uiParts.clear.class"
        :style="uiParts.clear.style"
        :aria-label="messages.input.clear"
        @click="onClear"
        @mousedown.prevent
      >
        <svg viewBox="0 0 16 16" width="12" height="12" fill="none" aria-hidden="true">
          <path
            d="M4 4l8 8M12 4l-8 8"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-linecap="round"
          />
        </svg>
      </button>
    </BaseTransition>
    <!-- Mounted from the first load on, so the next ones are read out (a live region added with
         its text already in is often missed). A field that never loads skips both. -->
    <template v-if="everLoaded">
      <span v-if="loading" class="ui-input-loader" aria-hidden="true"><LoaderMark /></span>
      <span role="status" class="ui-input-status">{{ loading ? messages.input.loading : '' }}</span>
    </template>
    <span v-if="$slots.end" ref="endEl" :class="uiParts.end.class" :style="uiParts.end.style"
      ><slot name="end"
    /></span>
  </div>
</template>

<script setup lang="ts">
import type { InputAttrs } from '../../attrs'
import { useModelProp } from '../../composables/useModelProp'
import './Input.css'
import '../shared/clear-transition.css'
import LoaderMark from '../internal/LoaderMark.vue'
import { withProviderDefaults } from '../../config'
import '../shared/tokens.css'
import '../../motion/timing.css'
import {
  BaseTransition,
  computed,
  inject,
  nextTick,
  onBeforeUnmount,
  onMounted,
  shallowRef,
  useAttrs,
  useSlots,
  useTemplateRef,
} from 'vue'
import { transitionProps } from '../../motion/transitionProps'
import { watchRendered } from '../../composables/watchRendered'
import { autofocusOnMount } from '../../composables/autofocusOnMount'
import LazyAnimatedText, { loadAnimatedText } from '../internal/LazyAnimatedText.vue'
import { useTextOverlay } from '../../composables/useTextOverlay'
import { inputPickedKey } from '../../composables/inputPicked'
import { useFieldControl } from '../../composables/useFieldControl'
import {
  measureClearSpace,
  resetLeaveStyles,
  startClearLeave,
  useSlotPresence,
} from '../../composables/dom'
import { useMessages, inputMessages } from '../../messages'
import { omitAttrs, useForwardedListener } from '../../composables/forwardedListeners'
import { focusIsFromKeyboard } from '../../composables/useFocusVisible'
import { useFormReset } from '../../composables/useFormReset'
import { useClassMerge, resolveUiPart, splitUiPart } from '../../classes'
import type { UiPartValue } from '../../classes'
import { useStateMotion } from '../../motion/useStateMotion'
import type { InputMotion } from '../../motion/types'
import { useThemedUi } from '../../theme'

defineOptions({ inheritAttrs: false })

const rawProps = withDefaults(
  defineProps<
    {
      /** Native input `type`. @default 'text' */
      type?: string
      /** Control size. @default 'md' */
      size?: 'sm' | 'md' | 'lg'
      /** `'ghost'` drops the frame's border and background, for an input inline in a row or toolbar;
       * hover fills it and focus brings the border back. `'plain'` drops the whole frame (border,
       * background, padding, hover and focus ring), for an input inside your own frame; keyboard focus
       * still rings the input itself. @default 'outline' */
      variant?: 'outline' | 'ghost' | 'plain'
      /** Disables the input and blocks interaction. A disabled parent Field also disables it. @default false */
      disabled?: boolean
      /** Makes the value read-only while keeping it focusable and selectable. @default false */
      readonly?: boolean
      /** Standalone override; ORed with the nearest Field's `error` state. @default false */
      invalid?: boolean
      /** Text shown while the input is empty. */
      placeholder?: string
      /** Shows a button that empties the input while it has text. @default false */
      clearable?: boolean
      /** Shows a spinner at the end while something loads for it, such as search results. @default false */
      loading?: boolean
      /**
       * Crossfades a placeholder or value that changes on its own, like AnimatedText. What you type
       * never animates. @default false
       */
      animated?: boolean
      /** Class and style overrides for each part. */
      ui?: Partial<{
        root: UiPartValue
        input: UiPartValue
        start: UiPartValue
        end: UiPartValue
        /** The clear button. */
        clear: UiPartValue
      }>
      /** Animates its states, like a shake when it turns invalid: `{ states: { invalid: { root: { x: [0, -6, 6, -3, 0] } } } }`. */
      motion?: InputMotion
    } & {
      /** Input value. Supports the `.trim` and `.lazy` modifiers. @default '' */
      modelValue?: string
      /** Read to tell a `v-model` from a starting value. */
      'onUpdate:modelValue'?: (value: string) => void
      /** Set by `v-model.trim` and `v-model.lazy`. */
      modelModifiers?: { trim?: true; lazy?: true }
    } & /* @vue-ignore */ InputAttrs<'disabled' | 'placeholder' | 'readonly' | 'size' | 'type'>
  >(),
  {
    type: 'text',
    disabled: false,
    readonly: false,
    invalid: false,
    clearable: false,
    loading: false,
    animated: false,
    // Absent must read as unset, not `false` (Vue's boolean casting would turn motion off).
    motion: undefined,
  },
)
const modelValue = useModelProp<string>(
  rawProps,
  'modelValue',
  (value) => emit('update:modelValue', value),
  () => '',
)
const modifiers = rawProps.modelModifiers ?? {}
const props = withProviderDefaults(rawProps, { size: 'md' })
// Latched: once on, they stay on (a computed with memory, not a watcher).
let loadedOnce = false
const everLoaded = computed(() => (loadedOnce ||= rawProps.loading))
// The clear button's Transition mounts the first time the button shows: as it is on the first
// render, entering when it comes later.
let clearOnce = false
let afterMount = false
onMounted(() => (afterMount = true))
const clearMounted = () =>
  (clearOnce ||=
    rawProps.clearable && modelValue.value !== '' && !isDisabled.value && !rawProps.readonly)

defineSlots<{
  /** Inline leading content, such as an icon, a Kbd hint or a copy Button. */
  start(): unknown
  /** Inline trailing content. */
  end(): unknown
  /**
   * Draws the text yourself, over the input's own text box and following its scroll, for a fancy
   * input: characters that animate in, gradients, highlighted tokens. The input underneath keeps
   * the caret, selection and screen reader text; its own text is hidden. Give an element
   * `pointer-events: auto` to let it take hover, say for a popover on a mention.
   */
  display(props: { value: string; placeholder: string; focused: boolean }): unknown
}>()

const emit = defineEmits<{
  /** Fires when the clear button empties the input. */
  clear: []
  /** Fires when `modelValue` changes (`v-model`). */
  'update:modelValue': [value: string]
}>()

function commit(value: string) {
  modelValue.value = modifiers.trim ? value.trim() : value
}
function onNativeInput(event: Event) {
  try {
    if (modifiers.lazy) return
    commit((event.target as HTMLInputElement).value)
  } finally {
    forward('onInput', event)
  }
}
function onNativeChange(event: Event) {
  try {
    if (!modifiers.lazy) return
    commit((event.target as HTMLInputElement).value)
  } finally {
    forward('onChange', event)
  }
}

const fieldStartInset = shallowRef(0)
const fieldControl = useFieldControl({
  filled: () => modelValue.value.length > 0,
  startInset: fieldStartInset,
  frame: { el: () => root.value, size: () => props.size },
})
const focusVisible = shallowRef(false)
const focused = shallowRef(false)
function onNativeFocus(event: FocusEvent) {
  try {
    focused.value = true
    focusVisible.value = focusIsFromKeyboard()
    fieldControl.onFocus()
  } finally {
    forward('onFocus', event)
  }
}
function onNativeBlur(event: FocusEvent) {
  try {
    focused.value = false
    focusVisible.value = false
    fieldControl.onBlur()
  } finally {
    forward('onBlur', event)
  }
}

// Focus stays in the input, or comes back to it from the clear button.
function onClear() {
  modelValue.value = ''
  emit('clear')
  inputEl.value?.focus()
}

function onFrameMousedown(event: MouseEvent) {
  const target = event.target as HTMLElement
  if (target.closest('button, a, input, select, textarea, [tabindex]')) return
  event.preventDefault()
  inputEl.value?.focus()
}

const messages = useMessages({ input: inputMessages })
const isInvalid = computed(() => props.invalid || fieldControl.invalid())
const isDisabled = computed(() => props.disabled || fieldControl.disabled())
const dataState = computed(() => (isInvalid.value ? 'invalid' : 'idle'))

const attrs = useAttrs()
const forward = useForwardedListener(attrs)
const restAttrs = computed(() =>
  fieldControl.own(
    omitAttrs(attrs, [
      'class',
      'style',
      'aria-describedby',
      'onInput',
      'onChange',
      'onFocus',
      'onBlur',
    ]),
  ),
)
// Yours first, then the Field's description and error.
const describedBy = computed(() => fieldControl.describedBy())

const root = useTemplateRef<HTMLElement>('root')
useFormReset(modelValue, () => root.value)
const inputEl = useTemplateRef<HTMLInputElement>('inputEl')
autofocusOnMount(attrs, () => inputEl.value)
const startEl = shallowRef<HTMLElement | null>(null)
const endEl = useTemplateRef<HTMLElement>('endEl')

useStateMotion({
  key: 'input',
  mainPart: 'root',
  motion: () => props.motion,
  parts: () => ({ root: root.value, input: inputEl.value, start: startEl.value, end: endEl.value }),
  states: () => ({ invalid: isInvalid.value, disabled: isDisabled.value, focus: focused.value }),
})

// `all` hides the input's text for #display; `animated` crossfades the placeholder, and the value
// while you're not in the field, so typing stays plain. A value picked from a list (Combobox)
// crossfades in focused too, until you type.
const slots = useSlots()
const hasSlot = useSlotPresence(slots)
const picked = inject(inputPickedKey, undefined)
const displayMode = computed(() => {
  if (hasSlot('display')) return 'all'
  if (!props.animated) return undefined
  if (modelValue.value === '') return 'placeholder'
  // A password is never drawn as text.
  if (props.type === 'password') return undefined
  return focused.value && !picked?.() ? undefined : 'value'
})
// Nothing to draw (no value, no placeholder): no overlay, so nothing to measure or mount. The first
// value still fades in: the overlay mounts blank and takes the value a frame later.
const overlayOn = computed(
  () =>
    displayMode.value === 'all' ||
    (displayMode.value !== undefined && (modelValue.value !== '' || !!props.placeholder)),
)
const heldBlank = shallowRef(false)
if (props.animated) {
  // Fetched at mount, as when the overlay was always there: ready before the first value comes.
  onMounted(() => void loadAnimatedText())
  // The template reads it, so each change re-renders: followed with no watcher.
  watchRendered(
    () => overlayOn.value,
    (on, was) => {
      if (!on || was || displayMode.value !== 'value' || props.placeholder) return
      heldBlank.value = true
      void loadAnimatedText().then(() =>
        nextTick(() => requestAnimationFrame(() => (heldBlank.value = false))),
      )
    },
  )
}
const overlay = useTextOverlay(inputEl, root)

// Measures the real <input>'s offset from the frame edge, rather than assuming a fixed gap.
function measureStartInset() {
  const frame = root.value
  const input = inputEl.value
  fieldStartInset.value =
    frame && input
      ? Math.round(input.getBoundingClientRect().left - frame.getBoundingClientRect().left)
      : 0
}
let startResizeObserver: ResizeObserver | undefined
// A function ref: an input without `#start` sets up nothing for it.
function setStartEl(el: unknown) {
  if (el === startEl.value) return
  startEl.value = el as HTMLElement | null
  startResizeObserver?.disconnect()
  if (!el) {
    fieldStartInset.value = 0
    return
  }
  // Called while it mounts, before it's in the page: the observer's first report measures it.
  startResizeObserver = new ResizeObserver(measureStartInset)
  startResizeObserver.observe(el as HTMLElement)
}
onBeforeUnmount(() => startResizeObserver?.disconnect())

const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.input,
  () => props.ui,
)
// Consumer attrs are higher-precedence escape hatch than ui.root
const rootSplit = computed(() => splitUiPart(themedUi()?.root))
const rootClass = computed(() =>
  cx(
    'ui-input',
    `ui-input--${props.size}`,
    `ui-input--${props.variant ?? 'outline'}`,
    isDisabled.value && 'ui-input--disabled',
    props.readonly && 'ui-input--readonly',
    rootSplit.value.class,
    attrs.class as string | undefined,
  ),
)
const rootStyle = computed(() => rootSplit.value.style)
// Parts that follow only the theme and `ui`, resolved in one pass.
const uiParts = computed(() => {
  const ui = themedUi()
  return {
    input: resolveUiPart(cx, ui?.input, 'ui-input-el'),
    start: resolveUiPart(cx, ui?.start, 'ui-input-start'),
    end: resolveUiPart(cx, ui?.end, 'ui-input-end'),
    clear: resolveUiPart(cx, ui?.clear, 'ui-input-clear'),
  }
})

defineExpose({
  /** Root element (the frame around the input). */
  el: root,
  /** Native `<input>` element. */
  inputEl,
})
</script>
