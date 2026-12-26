<template>
  <div
    ref="root"
    :class="rootClass()"
    :style="[rootStyle(), attrs.style as never]"
    :data-state="isInvalid() ? 'invalid' : 'idle'"
    :data-ui-frame="props.size"
    :data-focus-visible="focusVisible || undefined"
    :data-multiline="isMultiline || undefined"
    @mousedown="onFrameMousedown"
  >
    <span v-if="$slots.start" :class="uiParts().start.class" :style="uiParts().start.style"
      ><slot name="start"
    /></span>
    <!-- Vapor bug: :readonly="readonly || undefined" prevents `false` from rendering as attribute -->
    <textarea
      ref="textareaEl"
      v-bind="restAttrs()"
      :id="(restAttrs().id as string | undefined) ?? fieldControl.id"
      :class="uiParts().textarea.class"
      :style="[textareaStyle(), uiParts().textarea.style]"
      :value="modelValue"
      :placeholder="props.placeholder"
      :disabled="isDisabled()"
      :readonly="props.readonly || undefined"
      :rows="props.rows"
      :aria-describedby="fieldControl.describedBy()"
      :aria-invalid="isInvalid() || undefined"
      :aria-required="fieldControl.required() || undefined"
      :data-ui-display="hasSlot('display') ? 'all' : undefined"
      @input="onNativeInput"
      :onChange="modifiers.lazy || attrs.onChange ? onNativeChange : undefined"
      @focus="onNativeFocus"
      @blur="onNativeBlur"
    />
    <span
      v-if="$slots.display"
      :ref="overlay().track"
      :class="uiParts().display.class"
      :style="[uiParts().display.style, overlay().style.value]"
      aria-hidden="true"
    >
      <span
        ref="displayTrack"
        class="ui-textarea-display-track"
        :style="{ translate: `${-overlay().scroll.value.x}px ${-overlay().scroll.value.y}px` }"
      >
        <slot
          name="display"
          :value="modelValue"
          :placeholder="props.placeholder ?? ''"
          :focused="focused"
        />{{ '\u200b' }}</span
      >
    </span>
    <span v-if="$slots.end" :class="uiParts().end.class" :style="uiParts().end.style"
      ><slot name="end"
    /></span>
    <div v-if="$slots['bottom-start'] || $slots['bottom-end']" class="ui-textarea-bottom">
      <span
        v-if="$slots['bottom-start']"
        :class="uiParts().bottomStart.class"
        :style="uiParts().bottomStart.style"
        ><slot name="bottom-start"
      /></span>
      <span
        v-if="$slots['bottom-end']"
        :class="uiParts().bottomEnd.class"
        :style="uiParts().bottomEnd.style"
        ><slot name="bottom-end"
      /></span>
    </div>
  </div>
</template>

<!--
  Frame-click delegates to textarea (see Input.vue). Auto-grow: CSS-native field-sizing
  with JavaScript fallback (Firefox); no style conflicts with fallback blockSize.
-->
<script lang="ts">
const PLAIN = {
  textarea: plainPart('ui-textarea-el'),
  start: plainPart('ui-textarea-start'),
  end: plainPart('ui-textarea-end'),
  bottomStart: plainPart('ui-textarea-bottom-start'),
  bottomEnd: plainPart('ui-textarea-bottom-end'),
  display: plainPart('ui-textarea-display'),
}
</script>

<script setup lang="ts">
import type { TextareaAttrs } from '../../attrs'
import { useModelProp } from '../../composables/useModelProp'
import './Textarea.css'
import { injectDefaults, withProviderDefaults } from '../../config'
import '../shared/tokens.css'
import '../../motion/timing.css'
import {
  getCurrentInstance,
  getCurrentScope,
  onBeforeUnmount,
  onMounted,
  shallowRef,
  useAttrs,
  useSlots,
  useTemplateRef,
} from 'vue'
import { perRender, renderProps } from '../../composables/perRender'
import { watchRendered } from '../../composables/watchRendered'
import { autofocusOnMount } from '../../composables/autofocusOnMount'
import { useTextOverlay } from '../../composables/useTextOverlay'
import type { UseTextOverlayReturn } from '../../composables/useTextOverlay'
import { useSlotPresence } from '../../composables/dom'
import { useFieldControl } from '../../composables/useFieldControl'
import { omitAttrs, useForwardedListener } from '../../composables/forwardedListeners'
import { focusIsFromKeyboard } from '../../composables/useFocusVisible'
import { useFormReset } from '../../composables/useFormReset'
import { plainPart, useClassMerge, resolveUiPart, splitUiPart } from '../../classes'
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
        /** The text drawn over the textarea, with a `#display` slot. */
        display: UiPartValue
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
const props = withProviderDefaults(renderProps(rawProps), { size: 'md' })
const defaults = injectDefaults()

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
  frame: { el: () => root.value, size: () => rawProps.size ?? defaults?.value.size ?? 'md' },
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

const isInvalid = () => props.invalid || fieldControl.invalid()
const isDisabled = () => props.disabled || fieldControl.disabled()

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

// Only with autoGrow: the resize observer and input listener come and go with it. Turned on later,
// it sizes itself at once.
let stopGrow: (() => void) | undefined
function grow(on: boolean) {
  stopGrow?.()
  stopGrow = undefined
  const el = textareaEl.value
  if (!on || !el) return
  const onInput = () => supportsFieldSizing || adjustHeightFallback()
  const observer = new ResizeObserver(checkMultiline)
  observer.observe(el)
  el.addEventListener('input', onInput)
  stopGrow = () => {
    observer.disconnect()
    el.removeEventListener('input', onInput)
  }
}
onMounted(() => grow(!!props.autoGrow))
onBeforeUnmount(() => grow(false))
watchRendered(
  () => !!props.autoGrow,
  (on) => {
    grow(on)
    if (!on) return
    if (!supportsFieldSizing) adjustHeightFallback()
    checkMultiline()
  },
  { flush: 'post' },
)

const attrs = useAttrs()
autofocusOnMount(attrs, () => textareaEl.value)
const forward = useForwardedListener(attrs)
const restAttrs = perRender(() =>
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

const textareaStyle = () => ({
  '--ui-textarea-rows': String(props.rows),
  ...(props.maxRows != null ? { '--ui-textarea-max-rows': String(props.maxRows) } : {}),
})

const root = useTemplateRef<HTMLElement>('root')
useFormReset(modelValue, () => root.value)
const parts = useStateMotion({
  key: 'textarea',
  mainPart: 'root',
  motion: () => rawProps.motion,
  parts: () => ({ root: root.value, textarea: textareaEl.value }),
  states: () => ({
    invalid: rawProps.invalid || fieldControl.invalid(),
    disabled: rawProps.disabled || fieldControl.disabled(),
  }),
})
const slots = useSlots()
const hasSlot = getCurrentInstance() ? (name: string) => !!slots[name] : useSlotPresence(slots)
// Made with the first #display: most fields never show one.
const scope = getCurrentScope()
let textOverlay: UseTextOverlayReturn | undefined
const overlay = () =>
  (textOverlay ??= scope!.run(() => useTextOverlay(textareaEl, root, { multiline: true })))!
const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.textarea,
  () => props.ui,
)
// Same "override in the middle, attrs win last" ordering as Input.vue's
// root — see its comment.
const rootClass = () =>
  cx(
    'ui-textarea',
    `ui-textarea--${props.size}`,
    `ui-textarea--${props.variant ?? 'outline'}`,
    isDisabled() && 'ui-textarea--disabled',
    props.readonly && 'ui-textarea--readonly',
    props.autoGrow && 'ui-textarea--auto-grow',
    splitUiPart(themedUi()?.root).class,
    attrs.class as string | undefined,
  )
const rootStyle = () => splitUiPart(themedUi()?.root).style
// Parts that follow only the theme and `ui`, resolved in one pass.
const uiParts = perRender(() => {
  const ui = themedUi()
  return {
    textarea:
      ui?.textarea == null ? PLAIN.textarea : resolveUiPart(cx, ui?.textarea, 'ui-textarea-el'),
    start: ui?.start == null ? PLAIN.start : resolveUiPart(cx, ui?.start, 'ui-textarea-start'),
    end: ui?.end == null ? PLAIN.end : resolveUiPart(cx, ui?.end, 'ui-textarea-end'),
    bottomStart:
      ui?.bottomStart == null
        ? PLAIN.bottomStart
        : resolveUiPart(cx, ui?.bottomStart, 'ui-textarea-bottom-start'),
    bottomEnd:
      ui?.bottomEnd == null
        ? PLAIN.bottomEnd
        : resolveUiPart(cx, ui?.bottomEnd, 'ui-textarea-bottom-end'),
    display:
      ui?.display == null ? PLAIN.display : resolveUiPart(cx, ui?.display, 'ui-textarea-display'),
  }
})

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
