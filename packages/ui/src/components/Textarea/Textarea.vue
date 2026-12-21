<template>
  <div
    ref="root"
    :class="rootClass"
    :style="[rootStyle, attrs.style as never]"
    :data-state="dataState"
    :data-ui-frame="props.size"
    :data-focus-visible="focusVisible || undefined"
    :data-multiline="isMultiline || undefined"
    @mousedown="onFrameMousedown"
  >
    <span v-if="$slots.start" :class="uiParts.start.class" :style="uiParts.start.style"
      ><slot name="start"
    /></span>
    <!-- Vapor bug: :readonly="readonly || undefined" prevents `false` from rendering as attribute -->
    <textarea
      ref="textareaEl"
      v-bind="restAttrs"
      :id="(restAttrs.id as string | undefined) ?? fieldControl.id"
      :class="uiParts.textarea.class"
      :style="[textareaStyle, uiParts.textarea.style]"
      :value="modelValue"
      :placeholder="placeholder"
      :disabled="isDisabled"
      :readonly="readonly || undefined"
      :rows="rows"
      :aria-describedby="describedBy"
      :aria-invalid="isInvalid || undefined"
      :aria-required="fieldControl.required() || undefined"
      :data-ui-display="hasSlot('display') ? 'all' : undefined"
      @input="onNativeInput"
      @change="onNativeChange"
      @focus="onNativeFocus"
      @blur="onNativeBlur"
    />
    <span
      v-if="$slots.display"
      :ref="overlay.track"
      class="ui-textarea-display"
      :style="overlay.style.value"
      aria-hidden="true"
    >
      <span
        ref="displayTrack"
        class="ui-textarea-display-track"
        :style="{ translate: `${-overlay.scroll.value.x}px ${-overlay.scroll.value.y}px` }"
      >
        <slot
          name="display"
          :value="modelValue"
          :placeholder="placeholder ?? ''"
          :focused="focused"
        />{{ '\u200b' }}</span
      >
    </span>
    <span v-if="$slots.end" :class="uiParts.end.class" :style="uiParts.end.style"
      ><slot name="end"
    /></span>
    <div v-if="$slots['bottom-start'] || $slots['bottom-end']" :class="bottomClass">
      <span
        v-if="$slots['bottom-start']"
        :class="uiParts.bottomStart.class"
        :style="uiParts.bottomStart.style"
        ><slot name="bottom-start"
      /></span>
      <span
        v-if="$slots['bottom-end']"
        :class="uiParts.bottomEnd.class"
        :style="uiParts.bottomEnd.style"
        ><slot name="bottom-end"
      /></span>
    </div>
  </div>
</template>

<!--
  Frame-click delegates to textarea (see Input.vue). Auto-grow: CSS-native field-sizing
  with JavaScript fallback (Firefox); no style conflicts with fallback blockSize.
-->
<script setup lang="ts">
import type { TextareaAttrs } from '../../attrs'
import { useModelProp } from '../../composables/useModelProp'
import './Textarea.css'
import { withProviderDefaults } from '../../config'
import '../shared/tokens.css'
import '../../motion/timing.css'
import { computed, shallowRef, useAttrs, useSlots, useTemplateRef, watch } from 'vue'
import { autofocusOnMount } from '../../composables/autofocusOnMount'
import { useTextOverlay } from '../../composables/useTextOverlay'
import { useSlotPresence } from '../../composables/dom'
import { useFieldControl } from '../../composables/useFieldControl'
import { omitAttrs, useForwardedListener } from '../../composables/forwardedListeners'
import { focusIsFromKeyboard } from '../../composables/useFocusVisible'
import { useFormReset } from '../../composables/useFormReset'
import { useClassMerge, resolveUiPart, splitUiPart } from '../../classes'
import type { UiPartValue } from '../../classes'
import { useThemedUi } from '../../theme'
import { useStateMotion } from '../../motion/useStateMotion'
import type { TextareaMotion } from '../../motion/types'

defineOptions({ inheritAttrs: false })

const rawProps = withDefaults(
  defineProps<
    {
      /** Control size. @default 'md' */
      size?: 'sm' | 'md' | 'lg'
      /** `'ghost'` drops the frame's border and background, like Input's, for a field inline in a row
       * or card; hover fills it and focus brings the border back. `'plain'` drops the whole frame
       * (border, background, padding, hover and focus ring), for a field inside your own frame;
       * keyboard focus still rings the textarea itself. @default 'outline' */
      variant?: 'outline' | 'ghost' | 'plain'
      /**
       * Disables the textarea and blocks interaction. A disabled parent Field also disables it.
       * @default false
       */
      disabled?: boolean
      /** Makes the value read-only while keeping it focusable and selectable. @default false */
      readonly?: boolean
      /** Standalone override; ORed with the nearest Field's `error` state. @default false */
      invalid?: boolean
      /** Text shown while the textarea is empty. */
      placeholder?: string
      /** Native `rows` attribute; also sets the auto-grow minimum. @default 3 */
      rows?: number
      /** Grows the textarea to fit its content. @default false */
      autoGrow?: boolean
      /** Maximum rows `autoGrow` grows to; unset means no cap. */
      maxRows?: number
      /**
       * How it moves: its appearance (`{ initial: { root: { opacity: 0, y: 4 } } }`) and its states
       * (`{ states: { invalid: { root: { x: [0, -6, 6, 0] } } } }`). `false` turns its own animation
       * off.
       */
      motion?: TextareaMotion
      /** Class and style overrides for each part. */
      ui?: Partial<{
        root: UiPartValue
        textarea: UiPartValue
        start: UiPartValue
        end: UiPartValue
        bottomStart: UiPartValue
        bottomEnd: UiPartValue
      }>
    } & {
      /** Textarea value. Supports the `.trim` and `.lazy` modifiers. @default '' */
      modelValue?: string
      /** Read to tell a `v-model` from a starting value. */
      'onUpdate:modelValue'?: (value: string) => void
      /** Set by `v-model.trim` and `v-model.lazy`. */
      modelModifiers?: { trim?: true; lazy?: true }
    } & /* @vue-ignore */ TextareaAttrs<'disabled' | 'placeholder' | 'readonly' | 'rows' | 'size'>
  >(),
  {
    disabled: false,
    readonly: false,
    invalid: false,
    rows: 3,
    autoGrow: false,
    // Absent must read as unset, not `false` (Vue's boolean casting would turn motion off).
    motion: undefined,
  },
)
const emit = defineEmits<{
  /** Fires when `modelValue` changes (`v-model`). */
  'update:modelValue': [value: string]
}>()
const modelValue = useModelProp<string>(
  rawProps,
  'modelValue',
  (value) => emit('update:modelValue', value),
  () => '',
)
const modifiers = rawProps.modelModifiers ?? {}
const props = withProviderDefaults(rawProps, { size: 'md' })

defineSlots<{
  /** Inline leading content (centered on the resting height). */
  start(): unknown
  /** Inline trailing content (centered on the resting height). */
  end(): unknown
  /** Bottom-left of the action strip, such as an attachment button. */
  'bottom-start'(): unknown
  /** Bottom-right of the action strip, such as a character counter or send button. */
  'bottom-end'(): unknown
  /**
   * Draws the text yourself, over the textarea's own text and following its wrapping and scroll,
   * for highlighted mentions, tags or syntax. The textarea underneath keeps the caret, selection
   * and screen reader text; its own text is hidden. Give an element `pointer-events: auto` to let
   * it take hover.
   */
  display(props: { value: string; placeholder: string; focused: boolean }): unknown
}>()

function commit(value: string) {
  modelValue.value = modifiers.trim ? value.trim() : value
}
function onNativeInput(event: Event) {
  try {
    if (modifiers.lazy) return
    commit((event.target as HTMLTextAreaElement).value)
  } finally {
    forward('onInput', event)
  }
}
function onNativeChange(event: Event) {
  try {
    if (!modifiers.lazy) return
    commit((event.target as HTMLTextAreaElement).value)
  } finally {
    forward('onChange', event)
  }
}

const fieldControl = useFieldControl({
  filled: () => modelValue.value.length > 0,
  frame: { el: () => root.value, size: () => props.size },
})
const focusVisible = shallowRef(false)
const focused = shallowRef(false)
function onNativeFocus(event: FocusEvent) {
  focused.value = true
  try {
    focusVisible.value = focusIsFromKeyboard()
    fieldControl.onFocus()
  } finally {
    forward('onFocus', event)
  }
}
function onNativeBlur(event: FocusEvent) {
  focused.value = false
  try {
    focusVisible.value = false
    fieldControl.onBlur()
  } finally {
    forward('onBlur', event)
  }
}

function onFrameMousedown(event: MouseEvent) {
  const target = event.target as HTMLElement
  if (target.closest('button, a, input, select, textarea, [tabindex]')) return
  event.preventDefault()
  const field = textareaEl.value
  if (!field) return
  field.focus()
  // On a #display part that takes the pointer (a mention with a tooltip): the caret goes there.
  const track = displayTrack.value
  const at = track?.contains(target) ? textOffsetAt(track, event.clientX, event.clientY) : null
  if (at !== null) field.setSelectionRange(at, at)
}
const displayTrack = useTemplateRef<HTMLElement>('displayTrack')
// The text offset under a point in the display, which mirrors the value character for character.
function textOffsetAt(track: HTMLElement, x: number, y: number): number | null {
  const doc = track.ownerDocument
  const position = doc.caretPositionFromPoint?.(x, y)
  const range = position ? null : doc.caretRangeFromPoint?.(x, y)
  const node = position?.offsetNode ?? range?.startContainer
  if (!node || !track.contains(node)) return null
  const before = doc.createRange()
  before.setStart(track, 0)
  before.setEnd(node, position?.offset ?? range!.startOffset)
  return before.toString().length
}

const isInvalid = computed(() => props.invalid || fieldControl.invalid())
const isDisabled = computed(() => props.disabled || fieldControl.disabled())
const dataState = computed(() => (isInvalid.value ? 'invalid' : 'idle'))

const textareaEl = useTemplateRef<HTMLTextAreaElement>('textareaEl')

function adjustHeightFallback() {
  const el = textareaEl.value
  if (!el) return
  el.style.blockSize = 'auto'
  el.style.blockSize = `${el.scrollHeight}px`
}

// Pin slots to top when multiline (not re-centering as box grows) — compare against fixed one-line height, not resolved min-block-size (consumer-overridable).
const isMultiline = shallowRef(false)
function checkMultiline() {
  const el = textareaEl.value
  if (!el) return
  const cs = getComputedStyle(el)
  const oneLineHeight =
    parseFloat(cs.lineHeight) + parseFloat(cs.paddingBlockStart) + parseFloat(cs.paddingBlockEnd)
  isMultiline.value = el.clientHeight > oneLineHeight + 1
}

const supportsFieldSizing = typeof CSS !== 'undefined' && CSS.supports('field-sizing', 'content')

// Only with autoGrow: one watcher sets up the resize observer and input listener, and drops them
// when it's turned off. Turned on later, it sizes itself at once.
watch(
  () => props.autoGrow && textareaEl.value,
  (el, before, onCleanup) => {
    if (!el) return
    if (before === false) {
      if (!supportsFieldSizing) adjustHeightFallback()
      checkMultiline()
    }
    const onInput = () => supportsFieldSizing || adjustHeightFallback()
    const observer = new ResizeObserver(checkMultiline)
    observer.observe(el)
    el.addEventListener('input', onInput)
    onCleanup(() => {
      observer.disconnect()
      el.removeEventListener('input', onInput)
    })
  },
  { immediate: true },
)

const attrs = useAttrs()
autofocusOnMount(attrs, () => textareaEl.value)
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

const textareaStyle = computed(() => ({
  '--ui-textarea-rows': String(props.rows),
  ...(props.maxRows != null ? { '--ui-textarea-max-rows': String(props.maxRows) } : {}),
}))

const root = useTemplateRef<HTMLElement>('root')
useFormReset(modelValue, () => root.value)
const parts = useStateMotion({
  key: 'textarea',
  mainPart: 'root',
  motion: () => props.motion,
  parts: () => ({ root: root.value, textarea: textareaEl.value }),
  states: () => ({ invalid: isInvalid.value, disabled: isDisabled.value }),
})
const slots = useSlots()
const hasSlot = useSlotPresence(slots)
const overlay = useTextOverlay(textareaEl, root, { multiline: true })
const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.textarea,
  () => props.ui,
)
// Same "override in the middle, attrs win last" ordering as Input.vue's
// root — see its comment.
const rootSplit = computed(() => splitUiPart(themedUi()?.root))
const rootClass = computed(() =>
  cx(
    'ui-textarea',
    `ui-textarea--${props.size}`,
    `ui-textarea--${props.variant ?? 'outline'}`,
    isDisabled.value && 'ui-textarea--disabled',
    props.readonly && 'ui-textarea--readonly',
    props.autoGrow && 'ui-textarea--auto-grow',
    rootSplit.value.class,
    attrs.class as string | undefined,
  ),
)
const rootStyle = computed(() => rootSplit.value.style)
// Parts that follow only the theme and `ui`, resolved in one pass.
const uiParts = computed(() => {
  const ui = themedUi()
  return {
    textarea: resolveUiPart(cx, ui?.textarea, 'ui-textarea-el'),
    start: resolveUiPart(cx, ui?.start, 'ui-textarea-start'),
    end: resolveUiPart(cx, ui?.end, 'ui-textarea-end'),
    bottomStart: resolveUiPart(cx, ui?.bottomStart, 'ui-textarea-bottom-start'),
    bottomEnd: resolveUiPart(cx, ui?.bottomEnd, 'ui-textarea-bottom-end'),
  }
})
const bottomClass = computed(() => cx('ui-textarea-bottom'))

defineExpose({
  /** Root element (the frame around the textarea). */
  el: root,
  /** Native `<textarea>` element. */
  textareaEl,
  /** Its elements by part name, for your own animation; a repeated part is an array. */
  get parts() {
    return parts()
  },
})
</script>
