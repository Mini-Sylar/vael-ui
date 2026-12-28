<template>
  <div ref="root" :class="part.root.class" :style="[labelVars, part.root.style]" v-bind="dataAttrs">
    <div :class="part.control.class" :style="[part.control.style, controlVars]">
      <label
        v-if="label || $slots.label"
        :for="controlId"
        :id="labelId"
        :class="part.label.class"
        :style="part.label.style"
      >
        <slot v-if="$slots.label" name="label"
          ><span class="ui-field-label-text">{{ label }}</span></slot
        >
        <span v-else class="ui-field-label-text">{{ label }}</span>
        <span
          v-if="required"
          :class="part.required.class"
          :style="part.required.style"
          aria-hidden="true"
        ></span>
      </label>
      <div
        v-if="$slots.prepend || $slots.append"
        :class="part.group.class"
        :style="part.group.style"
      >
        <span
          v-if="$slots.prepend"
          :ref="prependCell.setEl"
          :class="part.prepend.class"
          :style="part.prepend.style"
          :data-mixed="prependCell.mixed.value || undefined"
          @mousedown="onCellMousedown"
          ><FieldCellScope><slot name="prepend" /></FieldCellScope
        ></span>
        <slot />
        <span
          v-if="$slots.append"
          :ref="appendCell.setEl"
          :class="part.append.class"
          :data-mixed="appendCell.mixed.value || undefined"
          :style="part.append.style"
          @mousedown="onCellMousedown"
          ><FieldCellScope><slot name="append" /></FieldCellScope
        ></span>
      </div>
      <slot v-else />
    </div>
    <p
      v-if="description || $slots.description"
      :id="descriptionId"
      :class="part.description.class"
      :style="part.description.style"
    >
      <slot name="description">{{ description }}</slot>
    </p>
    <BaseTransition
      v-if="everErrored()"
      v-bind="transitionProps({ name: 'ui-field-error', appear: errorLater })"
    >
      <p v-if="error" :id="errorId" :class="part.error.class" :style="part.error.style">
        <slot name="error" :error="error">{{ error }}</slot>
      </p>
    </BaseTransition>
  </div>
</template>

<!-- Owns presentation + ARIA wiring; label inside control for overlap on float/inset placements; #prepend/#append wrap the control in a joined row -->
<script setup lang="ts">
import type { ElementAttrs } from '../../attrs'
import './Field.css'
import '../shared/tokens.css'
import '../../motion/timing.css'
import {
  BaseTransition,
  computed,
  onBeforeUnmount,
  provide,
  shallowRef,
  useId,
  useSlots,
  useTemplateRef,
  watchEffect,
} from 'vue'
import { transitionProps } from '../../motion/transitionProps'
import { useSlotPresence } from '../../composables/dom'
import { useClassMerge, resolveUiPart } from '../../classes'
import type { ShallowRef } from 'vue'
import type { UiPartValue } from '../../classes'
import { useThemedUi } from '../../theme'
import { fieldKey } from '../../composables/fieldContext'
import FieldCellScope from '../internal/FieldCellScope.vue'
import type { FieldContext } from '../../composables/fieldContext'
import { useStateMotion } from '../../motion/useStateMotion'
import type { FieldMotion } from '../../motion/types'

const props = withDefaults(
  defineProps<
    {
      /** Label text, linked to the wrapped control. */
      label?: string
      /** Help text below the control, linked via `aria-describedby`. */
      description?: string
      /** Error message, linked to the control with `aria-describedby`. */
      error?: string
      /** Shows a required marker and sets `aria-required` on the wrapped control. */
      required?: boolean
      /** Disables the wrapped control. */
      disabled?: boolean
      /**
       * `'top'` stacks above the control; `'float'` overlays its edge, moving up on focus or fill; `'inset'` sits inside it; `'start'`/`'end'` sit before/after it on the same line. With `'start'`/`'end'`, add `attached` to join the label to the control as one box, and `labelWidth` to line up a column of fields.
       * @default 'top'
       */
      labelPlacement?: 'top' | 'float' | 'inset' | 'start' | 'end'
      /** Draws a `start`/`end` label as a muted cell that shares the control's border. It stays the real `<label>`. Controls without a bordered frame (Switch, Slider…) keep a plain side label. Has no effect with `top`, `float` or `inset`. @default false */
      attached?: boolean
      /** Width of a `start`/`end` label: a number is pixels, a string any CSS length (`'8rem'`). Give fields the same width to line up their controls, or set `--ui-field-label-width` once on a parent. An `attached` label truncates with an ellipsis when its text is wider. @default 'max-content' */
      labelWidth?: number | string
      /** Aligns a `start`/`end` label's text. Use `'end'` for right-aligned form labels that sit next to the control. @default 'start' */
      labelAlign?: 'start' | 'end'
      /**
       * How it moves: its parts' appearance (`{ initial: { label: { opacity: 0, y: 4 } } }`) and its
       * states (`{ states: { invalid: { control: { x: [0, -6, 6, 0] } } } }`). `false` turns its own
       * animation off.
       */
      motion?: FieldMotion
      /** Class and style overrides for each part. Joined cells (an `attached` label, `#prepend`, `#append`) take their colors from `--ui-field-cell-bg` and `--ui-field-cell-color`. */
      ui?: Partial<{
        root: UiPartValue
        label: UiPartValue
        control: UiPartValue
        group: UiPartValue
        prepend: UiPartValue
        append: UiPartValue
        description: UiPartValue
        error: UiPartValue
        /** The required mark after the label. */
        required: UiPartValue
      }>
    } & /* @vue-ignore */ ElementAttrs<'disabled' | 'required'>
  >(),
  // Absent must read as unset, not `false` (Vue's boolean casting would turn motion off).
  { labelPlacement: 'top', attached: false, labelAlign: 'start', motion: undefined },
)

defineSlots<{
  /** The form control that the field labels and describes. */
  default(): unknown
  /** Replaces the label text, keeping the `<label>` element and its `for` wiring. */
  label(): unknown
  /** Cell joined to the control's leading edge. Text and icons share one segment, and each control (a Select, a Button) gets its own, so `$` plus a currency Select reads `[ $ | USD ]`. Put controls directly in the slot, not inside a wrapper element. The Field's label doesn't name them, so give each one an `aria-label`; the Field's `disabled` still applies. Next to a control without a frame (Switch, Slider…), the cell renders as plain text. */
  prepend(): unknown
  /** Cell joined to the control's trailing edge; same rules as `#prepend`. */
  append(): unknown
  /** Custom description content; replaces the `description` text. */
  description(): unknown
  /** Custom error content; renders only while `error` is set. */
  error(props: { error: string }): unknown
}>()

const controlId = useId()
const labelId = useId()
const descriptionId = useId()
const errorId = useId()

const slots = useSlots()
const hasSlot = useSlotPresence(slots)
const focused = shallowRef(false)
const filled = shallowRef(false)
const startInset = shallowRef(0)
// Framed controls register on mount; until then a joined Field assumes it has one.
const frames = shallowRef<(() => string | undefined)[]>([])

const describedBy = computed(() => {
  const ids: string[] = []
  if (props.description || slots.description) ids.push(descriptionId)
  if (props.error) ids.push(errorId)
  return ids.length ? ids.join(' ') : undefined
})
const isInvalid = () => !!props.error
// The error's Transition mounts with the first error; one that comes later enters as before.
const errorLater = !props.error
let erroredOnce = false
const everErrored = () => (erroredOnce ||= !!props.error)

provide<FieldContext>(fieldKey, {
  controlId,
  labelId,
  hasLabel: () => !!(props.label || slots.label),
  describedBy: () => describedBy.value,
  invalid: () => isInvalid(),
  required: () => !!props.required,
  disabled: () => !!props.disabled,
  reportFocus: (value) => {
    focused.value = value
  },
  reportFilled: (value) => {
    filled.value = value
  },
  reportStartInset: (value) => {
    startInset.value = value
  },
  registerFrame: (size) => {
    frames.value = [...frames.value, size]
    return () => (frames.value = frames.value.filter((entry) => entry !== size))
  },
})

// A float/inset label rests over the control, so it also clears a #prepend cell's width.
const prependWidth = shallowRef(0)

/** Children that take their own divided segment inside a Field #prepend/#append cell. */
const FIELD_CELL_CONTROL = '[data-ui-frame], button, .ui-button'

interface CellPart {
  node: Node
  control: boolean
}

function cellParts(cell: HTMLElement): CellPart[] {
  const parts: CellPart[] = []
  for (const node of cell.childNodes) {
    const isText = node.nodeType === Node.TEXT_NODE && node.textContent!.trim() !== ''
    const isElement = node.nodeType === Node.ELEMENT_NODE
    if (!isText && !isElement) continue
    parts.push({ node, control: isElement && (node as Element).matches(FIELD_CELL_CONTROL) })
  }
  return parts
}

function setNeighbour(el: Element, side: 'before' | 'after', part: CellPart | undefined): void {
  const attr = `data-cell-${side}`
  if (part) el.setAttribute(attr, part.control ? 'control' : 'text')
  else el.removeAttribute(attr)
}

/**
 * Tells each control in a cell what sits beside it, since CSS can't see bare text nodes:
 * `data-cell-before`/`data-cell-after` drive the dividers between segments. Returns whether the
 * cell mixes a control with anything else, which keeps the cell's own padding.
 */
function syncCell(cell: HTMLElement): boolean {
  const parts = cellParts(cell)
  parts.forEach((part, i) => {
    if (!part.control) return
    const el = part.node as Element
    setNeighbour(el, 'before', parts[i - 1])
    setNeighbour(el, 'after', parts[i + 1])
  })
  return parts.length > 1 && parts.some((part) => part.control)
}

// A function ref, so a Field without cells sets up nothing for them.
function useFieldCell(width?: ShallowRef<number>) {
  const mixed = shallowRef(false)
  let cell: HTMLElement | null = null
  let observers: { disconnect(): void }[] = []
  const stop = () => observers.forEach((observer) => observer.disconnect())
  onBeforeUnmount(stop)
  function setEl(el: unknown) {
    if (el === cell) return
    stop()
    const next = (cell = el as HTMLElement | null)
    mixed.value = next ? syncCell(next) : false
    // Called while it mounts, before it's in the page: its observer reports its width.
    if (width && !next) width.value = 0
    if (!next) return
    const mutations = new MutationObserver(() => (mixed.value = syncCell(next)))
    mutations.observe(next, { childList: true, characterData: true, subtree: true })
    observers = [mutations]
    if (!width) return
    const resize = new ResizeObserver(() => (width.value = next.offsetWidth))
    resize.observe(next)
    observers.push(resize)
  }
  return { mixed, setEl }
}

const prependCell = useFieldCell(prependWidth)
const appendCell = useFieldCell()

// A text or icon cell behaves like the control's own frame: clicking it focuses the control.
function onCellMousedown(event: MouseEvent) {
  const target = event.target as HTMLElement
  if (target.closest('button, a, input, select, textarea, [tabindex]')) return
  const control = document.getElementById(controlId)
  if (!control) return
  event.preventDefault()
  control.focus()
}

const controlVars = computed(() => ({
  '--ui-field-start-inset': `${startInset.value}px`,
  '--ui-field-prepend-width': `${prependWidth.value}px`,
}))

const isSide = () => props.labelPlacement === 'start' || props.labelPlacement === 'end'
const labelVars = computed(() =>
  isSide() && props.labelWidth != null
    ? {
        '--ui-field-label-width':
          typeof props.labelWidth === 'number' ? `${props.labelWidth}px` : props.labelWidth,
      }
    : undefined,
)

const isAttached = () => isSide() && props.attached
const joinStart = () => hasSlot('prepend') || (isAttached() && props.labelPlacement === 'start')
const joinEnd = () => hasSlot('append') || (isAttached() && props.labelPlacement === 'end')

const dataAttrs = computed(() => ({
  'data-placement': props.labelPlacement,
  'data-attached': isAttached() || undefined,
  'data-joined': joinStart() || joinEnd() || undefined,
  'data-join-start': joinStart() || undefined,
  'data-join-end': joinEnd() || undefined,
  'data-label-align': isSide() ? props.labelAlign : undefined,
  'data-invalid': isInvalid() || undefined,
  'data-disabled': props.disabled || undefined,
}))

const root = useTemplateRef<HTMLElement>('root')
// What the control reports once it's set up, written on the element: no re-render for it.
// Only what changed is written, so a fresh field with nothing to report touches no attribute.
let writtenTo: HTMLElement | undefined
const written: Record<string, string | undefined> = {}
watchEffect(
  () => {
    const el = root.value
    if (!el) return
    if (el !== writtenTo) {
      writtenTo = el
      for (const name in written) delete written[name]
    }
    const frameless = (joinStart() || joinEnd()) && !frames.value.length
    const size = frames.value[0]?.()
    write(el, 'data-frameless', frameless ? 'true' : undefined)
    write(el, 'data-frame-size', size ? String(size) : undefined)
    write(el, 'data-focused', focused.value ? 'true' : undefined)
    write(el, 'data-filled', filled.value ? 'true' : undefined)
  },
  { flush: 'post' },
)
function write(el: HTMLElement, name: string, value: string | undefined) {
  if (written[name] === value) return
  written[name] = value
  if (value === undefined) el.removeAttribute(name)
  else el.setAttribute(name, value)
}
const parts = useStateMotion({
  key: 'field',
  mainPart: 'root',
  motion: () => props.motion,
  root: () => root.value,
  selectors: {
    root: '.ui-field',
    label: '.ui-field-label',
    control: '.ui-field-control',
    description: '.ui-field-description',
    error: '.ui-field-error',
  },
  states: () => ({
    invalid: isInvalid(),
    disabled: !!props.disabled,
    focus: focused.value,
  }),
})
const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.field,
  () => props.ui,
)
// Every part's class and style in one pass: they all follow the same theme and `ui`.
const part = computed(() => {
  const ui = themedUi()
  return {
    root: resolveUiPart(cx, ui?.root, 'ui-field'),
    control: resolveUiPart(cx, ui?.control, 'ui-field-control'),
    label: resolveUiPart(cx, ui?.label, 'ui-field-label'),
    group: resolveUiPart(cx, ui?.group, 'ui-field-group'),
    prepend: resolveUiPart(cx, ui?.prepend, 'ui-field-prepend'),
    append: resolveUiPart(cx, ui?.append, 'ui-field-append'),
    description: resolveUiPart(cx, ui?.description, 'ui-field-description'),
    error: resolveUiPart(cx, ui?.error, 'ui-field-error'),
    required: resolveUiPart(cx, ui?.required, 'ui-field-required'),
  }
})

defineExpose({
  /** Root element. */
  el: root,
  /** Its elements by part name, for your own animation; a repeated part is an array. */
  get parts() {
    return parts()
  },
})
</script>
