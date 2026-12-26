<template>
  <div
    ref="root"
    :class="rootPart.class"
    :style="rootPart.style"
    :data-state="dataState"
    :data-focus-visible="focusVisible || undefined"
    @focusin="focusEvents.onFocusin"
    @focusout="focusEvents.onFocusout"
    v-bind="rootAttrs"
  >
    <div ref="cellsEl" :class="uiParts.cells.class" :style="uiParts.cells.style" aria-hidden="true">
      <template v-for="(cell, index) in cells" :key="index">
        <span
          v-if="groupStarts.has(index)"
          :class="uiParts.separator.class"
          :style="uiParts.separator.style"
        >
          <slot name="separator" :index="groupStarts.get(index)!">
            <span class="ui-otp-separator-dash" />
          </slot>
        </span>
        <span
          ref="cellEls"
          :class="cellPart.class"
          :style="cellPart.style"
          :data-active="cell.active || undefined"
          :data-filled="cell.filled || undefined"
        >
          <slot
            name="cell"
            :char="cell.char"
            :index="index"
            :active="cell.active"
            :filled="cell.filled"
          >
            <span
              :key="`${index}-${cell.char ?? 'empty'}`"
              class="ui-otp-cell-char"
              :class="!cell.char && placeholderChar && 'ui-otp-cell-char--placeholder'"
              >{{ cell.char ? (mask ? '•' : cell.char) : placeholderChar }}</span
            >
          </slot>
        </span>
      </template>
      <span
        v-if="!hasCustomCell"
        ref="ringEl"
        :class="uiParts.ring.class"
        :data-caret="activeCellEmpty || undefined"
        :style="[uiParts.ring.style, ringStyle]"
      />
    </div>
    <input
      ref="inputEl"
      :id="fieldControl.id"
      :type="mask ? 'password' : 'text'"
      :class="uiParts.input.class"
      :style="uiParts.input.style"
      :value="displayValue"
      :inputmode="type === 'numeric' ? 'numeric' : 'text'"
      autocomplete="one-time-code"
      autocapitalize="off"
      autocorrect="off"
      spellcheck="false"
      :disabled="isDisabled"
      :name="name"
      :form="formAttr(attrs)"
      :required="nativeRequired(attrs) || undefined"
      :aria-label="attrs['aria-label'] as string | undefined"
      :aria-labelledby="attrs['aria-labelledby'] as string | undefined"
      :aria-describedby="describedBy"
      :aria-invalid="isInvalid || undefined"
      :aria-required="fieldControl.required() || undefined"
      @input="onNativeInput"
      @focus="onNativeFocus"
      @blur="onNativeBlur"
      @pointerdown="onOverlayPointerDown"
      @keyup="updateActive"
    />
  </div>
</template>

<!-- Invisible input for caret/paste handling; cellEls keyed on index (not char) to avoid remount on content change. -->
<script setup lang="ts">
import type { FormControlAttrs } from '../../attrs'
import { autofocusOnMount } from '../../composables/autofocusOnMount'
import { useModelProp } from '../../composables/useModelProp'
import './OtpInput.css'
import { withProviderDefaults } from '../../config'
import '../shared/tokens.css'
import '../../motion/timing.css'
import {
  computed,
  nextTick,
  onMounted,
  onScopeDispose,
  shallowRef,
  useAttrs,
  useSlots,
  useTemplateRef,
  watch,
} from 'vue'
import { indicatorGlide } from '../../composables/lazyParts'
import { useSlotPresence } from '../../composables/dom'
import { useTabIndicator } from '../../composables/useTabIndicator'
import { formAttr, nativeRequired, useFieldControl } from '../../composables/useFieldControl'
import { omitAttrs, useFocusEvents } from '../../composables/forwardedListeners'
import { focusIsFromKeyboard } from '../../composables/useFocusVisible'
import { useFormReset } from '../../composables/useFormReset'
import { useClassMerge, resolveUiPart } from '../../classes'
import type { UiPartValue } from '../../classes'
import { useThemedUi } from '../../theme'
import { useStateMotion } from '../../motion/useStateMotion'
import type { OtpInputMotion } from '../../motion/types'

defineOptions({ inheritAttrs: false })

const attrs = useAttrs()

const rawProps = withDefaults(
  defineProps<
    {
      /** Number of cells, and the maximum code length. @default 6 */
      length?: number
      /** Restricts input to digits or to alphanumeric characters. @default 'numeric' */
      type?: 'numeric' | 'alphanumeric'
      /** Shows a bullet instead of the entered character in every filled cell, and keeps screen readers from reading the code. @default false */
      mask?: boolean
      /** Disables the input and blocks interaction. A disabled parent Field also disables it. @default false */
      disabled?: boolean
      /** Standalone override; ORed with the nearest Field's `error` state. @default false */
      invalid?: boolean
      /** Control size. @default 'md' */
      size?: 'sm' | 'md' | 'lg'
      /** `'field'` draws one box around the whole code, like a phone's verification field, instead of a box per cell. @default 'cells' */
      variant?: 'cells' | 'field'
      /** One character shown in each empty cell, such as `0` or `•`. */
      placeholder?: string
      /** Native `name` on the input, for plain `<form>` submission. */
      name?: string
      /** Splits the cells into groups with a separator between them: a group size (`3` for `123-456`), or each group's size (`[3, 4]`). */
      groups?: number | number[]
      /** Animates its states, like a shake when the code is wrong: `{ states: { invalid: { root: { x: [0, -6, 6, -3, 0] } } } }`. */
      motion?: OtpInputMotion
      /** Class and style overrides for each part. */
      ui?: Partial<{
        root: UiPartValue
        input: UiPartValue
        /** The row that holds the cells and separators; set `gap` or `justifyContent` here. */
        cells: UiPartValue
        cell: UiPartValue
        /** The ring that slides to the active cell. */
        ring: UiPartValue
        separator: UiPartValue
      }>
    } & {
      /** Entered code. @default '' */
      modelValue?: string
      /** Read to tell a `v-model` from a starting value. */
      'onUpdate:modelValue'?: (value: string) => void
    } & /* @vue-ignore */ FormControlAttrs<'disabled' | 'name' | 'placeholder' | 'size' | 'type'>
  >(),
  {
    length: 6,
    type: 'numeric',
    mask: false,
    disabled: false,
    invalid: false,
    variant: 'cells',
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
const props = withProviderDefaults(rawProps, { size: 'md' })

const emit = defineEmits<{
  /** Fires with the code each time it changes to a full `length` characters, not on every re-render. */
  complete: [code: string]
  /** Fires when `modelValue` changes (`v-model`). */
  'update:modelValue': [value: string]
}>()

defineSlots<{
  /** Custom content for one cell. */
  cell(props: { char: string | null; index: number; active: boolean; filled: boolean }): unknown
  /** Replaces the dash between groups. `index` counts separators from 0. */
  separator(props: { index: number }): unknown
}>()

/** Cell index that starts each group after the first, mapped to its separator's index. */
const groupStarts = computed(() => {
  const starts = new Map<number, number>()
  const sizes =
    typeof props.groups === 'number'
      ? props.groups > 0
        ? Array.from(
            { length: Math.ceil(props.length / props.groups) },
            () => props.groups as number,
          )
        : []
      : (props.groups ?? [])
  let at = 0
  for (const size of sizes.slice(0, -1)) {
    at += size
    if (at > 0 && at < props.length) starts.set(at, starts.size)
  }
  return starts
})

function strip(text: string): string {
  return props.type === 'numeric' ? text.replace(/[^0-9]/g, '') : text.replace(/[^a-zA-Z0-9]/g, '')
}

const fieldControl = useFieldControl({ filled: () => modelValue.value.length > 0 })
const isDisabled = computed(() => props.disabled || fieldControl.disabled())
const isInvalid = computed(() => props.invalid || fieldControl.invalid())

const focusEvents = useFocusEvents(attrs, () => root.value)

// The label, description and `required` belong to the input, so the wrapper doesn't get them.
const rootAttrs = computed(() =>
  omitAttrs(attrs, [
    'aria-label',
    'aria-labelledby',
    'aria-describedby',
    'onFocus',
    'onBlur',
    'required',
    'form',
    'autofocus',
  ]),
)
const describedBy = computed(() => fieldControl.describedBy())

const slots = useSlots()
const hasSlot = useSlotPresence(slots)
const hasCustomCell = computed(() => hasSlot('cell'))

const inputEl = useTemplateRef<HTMLInputElement>('inputEl')
autofocusOnMount(attrs, () => inputEl.value)
const cellEls = useTemplateRef<HTMLElement[]>('cellEls')
const activeIndex = shallowRef(-1)
const isFocused = shallowRef(false)
const focusVisible = shallowRef(false)

function updateActive() {
  const el = inputEl.value
  if (!el || !isFocused.value) {
    activeIndex.value = -1
    return
  }
  const pos = el.selectionStart ?? displayValue.value.length
  activeIndex.value = Math.min(pos, props.length - 1)
}

// preventDefault on pointerdown suppresses the browser's own default
// focus+caret placement (and the mousedown/click that would follow) —
// without this, the native caret lands wherever the invisible input's own
// unstyled text metrics put it (usually the end) for one paint, then jumps
// to the cell actually clicked once this handler corrects it afterward.
// Focusing and setting the selection here ourselves is the only write, so
// there's nothing to visibly flash to first.
function onOverlayPointerDown(event: PointerEvent) {
  if (event.button === 2) return
  const els = cellEls.value
  const el = inputEl.value
  if (!el) return
  event.preventDefault()
  let index = els && els.length > 0 ? els.length - 1 : 0
  if (els) {
    // Click anywhere in cell i's box targets index i (not split at midpoint).
    for (let i = 0; i < els.length; i++) {
      if (event.clientX <= els[i]!.getBoundingClientRect().right) {
        index = i
        break
      }
    }
  }
  // Clamp caret to filled prefix (can't sit past first empty slot). A filled
  // cell selects its character, so typing replaces it and Backspace clears it.
  index = Math.min(index, displayValue.value.length)
  el.focus()
  el.setSelectionRange(index, index < displayValue.value.length ? index + 1 : index)
  updateActive()
}

function onDocumentSelectionChange() {
  if (document.activeElement !== inputEl.value) return
  updateActive()
}
onMounted(() => document.addEventListener('selectionchange', onDocumentSelectionChange))
// This scope disposes on every render, including SSR, where the listener
// above was never attached (onMounted never runs) and `document` doesn't exist.
onScopeDispose(() => {
  if (typeof document !== 'undefined') {
    document.removeEventListener('selectionchange', onDocumentSelectionChange)
  }
})

// No native maxlength: it would cut a pasted "123-456" before the dash is
// stripped. New characters overwrite the ones after the caret, in a partial code or a full one.
function onNativeInput(event: Event) {
  const target = event.target as HTMLInputElement
  const caret = target.selectionStart ?? target.value.length
  const before = strip(target.value.slice(0, caret))
  const after = strip(target.value.slice(caret))
  const added = before.length + after.length - displayValue.value.length
  const next = (before + (added > 0 ? after.slice(added) : after)).slice(0, props.length)
  modelValue.value = next
  if (target.value !== next) {
    target.value = next
    const pos = Math.min(before.length, props.length)
    target.setSelectionRange(pos, pos)
  }
  updateActive()
}
function onNativeFocus() {
  isFocused.value = true
  focusVisible.value = focusIsFromKeyboard()
  fieldControl.onFocus()
  updateActive()
}
function onNativeBlur() {
  isFocused.value = false
  focusVisible.value = false
  activeIndex.value = -1
  fieldControl.onBlur()
}

// Clamped view used for display/completeness: a bound modelValue can be longer than `length`.
const displayValue = computed(() => modelValue.value.slice(0, props.length))

const placeholderChar = computed(() => [...(props.placeholder ?? '')][0] ?? '')
const cells = computed(() => {
  const value = displayValue.value
  return Array.from({ length: props.length }, (_, index) => {
    const char = value[index] ?? null
    return {
      char,
      filled: char !== null,
      active: activeIndex.value === index,
    }
  })
})

const dataState = computed(() => {
  if (isInvalid.value) return 'invalid'
  return displayValue.value.length === props.length ? 'complete' : 'idle'
})

watch(displayValue, (value) => {
  if (value.length === props.length) emit('complete', value)
})
// A value set from your code (cleared after a wrong code) fires no input or selection event: once
// the input shows it, the caret, and the ring with it, are read again.
watch(displayValue, () => updateActive(), { flush: 'post' })

// Skip pop-in animation on first paint (pre-filled model shouldn't pop all cells on load).
const skipTransition = shallowRef(true)
onMounted(() => {
  void nextTick(() => {
    skipTransition.value = false
  })
})

// One ring (and caret) glides between cells, following ConfigProvider's `indicator`.
const cellsEl = useTemplateRef<HTMLElement>('cellsEl')
const ringEl = useTemplateRef<HTMLElement>('ringEl')
const activeCellEmpty = computed(
  () => activeIndex.value >= 0 && activeIndex.value >= displayValue.value.length,
)
const { style: ringStyle } = useTabIndicator(activeIndex, {
  listEl: cellsEl,
  orientation: 'horizontal',
  selector: '.ui-otp-cell[data-active]',
  matchCross: true,
  indicatorEl: ringEl,
  position: 'translate',
  glide: indicatorGlide,
})
// Like a native caret, it stays solid when it moves and blinks once it rests.
watch(activeIndex, () => {
  // Only the caret blink restarts; the ring's own glide keeps going.
  for (const animation of ringEl.value?.getAnimations?.({ subtree: true }) ?? []) {
    if (animation instanceof CSSAnimation) animation.currentTime = 0
  }
})

const root = useTemplateRef<HTMLElement>('root')
useFormReset(modelValue, () => root.value)
useStateMotion({
  key: 'otpInput',
  mainPart: 'root',
  motion: () => props.motion,
  root: () => root.value,
  selectors: { root: '.ui-otp', cell: '.ui-otp-cell' },
  states: () => ({
    invalid: isInvalid.value,
    complete: dataState.value === 'complete',
    disabled: isDisabled.value,
    focus: isFocused.value,
  }),
  // Cell by cell, each with its index (a shake that ripples): filled, and where the caret is.
  repeated: ['cell'],
  each: (_, __, index) => ({
    filled: index < modelValue.value.length,
    current: index === activeIndex.value,
  }),
})
const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.otpInput,
  () => props.ui,
)
const rootPart = computed(() =>
  resolveUiPart(
    cx,
    themedUi()?.root,
    'ui-otp',
    `ui-otp--${props.size}`,
    props.variant === 'field' && 'ui-otp--field',
    isDisabled.value && 'ui-otp--disabled',
    skipTransition.value && 'ui-otp--no-anim',
  ),
)
// Parts that follow only the theme and `ui`, resolved in one pass.
const uiParts = computed(() => {
  const ui = themedUi()
  return {
    input: resolveUiPart(cx, ui?.input, 'ui-otp-input'),
    cells: resolveUiPart(cx, ui?.cells, 'ui-otp-cells'),
    ring: resolveUiPart(cx, ui?.ring, 'ui-otp-ring'),
    separator: resolveUiPart(cx, ui?.separator, 'ui-otp-separator'),
  }
})
const cellPart = computed(() =>
  resolveUiPart(cx, themedUi()?.cell, 'ui-otp-cell', hasCustomCell.value && 'ui-otp-cell--custom'),
)

// Asked for while disabled (a code being checked), focus arrives once it's enabled again.
let focusWhenEnabled = false
function focus() {
  if (isDisabled.value) {
    focusWhenEnabled = true
    return
  }
  focusWhenEnabled = false
  inputEl.value?.focus()
}
watch(isDisabled, (disabled) => {
  if (!disabled && focusWhenEnabled) void nextTick(focus)
})

defineExpose({
  /** Root element. */
  el: root,
  /** Focuses the field. Called while it's disabled, it focuses as soon as it's enabled again. */
  focus,
  /** Invisible native `<input>` that receives typing and paste. */
  inputEl,
  /** Cell elements, one per character slot. */
  cellEls,
  /** The ring and caret that glide to the active cell. `null` with a custom `#cell` slot. */
  ringEl,
})
</script>
