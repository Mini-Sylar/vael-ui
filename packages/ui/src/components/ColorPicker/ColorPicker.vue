<template>
  <div
    ref="root"
    :class="rootPart.class"
    :style="[rootPart.style, outside.is() && !inlinePresets && { display: 'none' }]"
    :data-state="isDisabled ? 'disabled' : undefined"
    :data-motion="props.motion ? undefined : 'off'"
    v-bind="rootAttrs"
  >
    <!-- presets-placement="inline": the presets sit beside the swatch, which still opens the panel. -->
    <span v-if="inlinePresets" role="group" :aria-label="labelText" class="ui-color-picker-inline">
      <button
        v-for="preset in presetList"
        :key="preset.value"
        type="button"
        :class="uiParts.preset.class"
        :style="[{ '--ui-color-picker-value': preset.value }, uiParts.preset.style]"
        :aria-label="preset.label"
        :aria-pressed="sameColor(preset.value, modelValue)"
        :disabled="isDisabled"
        @click="pick(preset.value)"
      >
        <slot
          name="preset"
          :color="preset.value"
          :label="preset.label"
          :selected="sameColor(preset.value, modelValue)"
        />
      </button>
    </span>
    <Popover
      ref="popover"
      :trigger-el="props.triggerEl"
      v-model:open="open"
      open-on-trigger-click
      side="bottom"
      align="start"
      role="dialog"
      tabindex="-1"
      :aria-label="labelText"
      :teleport-to="teleportTo"
      :motion="panelMotion"
      :ui="{
        panel: {
          class: uiParts.panel.class,
          style: [uiParts.panel.style, { '--ui-color-picker-radius': radius }],
        },
      }"
    >
      <template v-if="!outside.is()" #trigger>
        <!-- A click anywhere in the trigger opens the panel, so a custom trigger needs no wiring. -->
        <slot name="trigger" :color="modelValue" :open="open">
          <button
            ref="swatchEl"
            type="button"
            :class="uiParts.swatch.class"
            :style="[{ '--ui-color-picker-value': modelValue }, uiParts.swatch.style]"
            :id="fieldControl.id"
            :aria-label="labelText"
            :aria-labelledby="fieldControl.labelledBy()"
            :aria-describedby="fieldControl.describedBy()"
            aria-haspopup="dialog"
            :aria-expanded="open"
            :disabled="isDisabled"
          />
        </slot>
      </template>
      <template #default>
        <!-- Saturation across, brightness up: the whole plane is a target, so the thumb tracks the pointer 1:1. -->
        <div
          ref="areaEl"
          :class="uiParts.area.class"
          :style="[{ '--ui-color-picker-hue': hueColor }, uiParts.area.style]"
          role="slider"
          tabindex="0"
          :aria-label="messages.colorPicker.saturationAndBrightness"
          :aria-valuetext="`${Math.round(hsv.s * 100)}% ${messages.colorPicker.saturation}, ${Math.round(hsv.v * 100)}% ${messages.colorPicker.brightness}`"
          aria-valuemin="0"
          aria-valuemax="100"
          :aria-valuenow="Math.round(hsv.v * 100)"
          :data-dragging="dragging || undefined"
          @pointerdown="onAreaPointerdown"
          @pointermove="onAreaPointermove"
          @pointerup="onAreaPointerup"
          @pointercancel="onAreaPointerup"
          @keydown="onAreaKeydown"
        >
          <span
            ref="thumbEl"
            :class="uiParts.areaThumb.class"
            :style="[
              uiParts.areaThumb.style,
              {
                left: `${hsv.s * 100}%`,
                top: `${(1 - hsv.v) * 100}%`,
                '--ui-color-picker-value': modelValue,
              },
            ]"
          />
        </div>
        <Slider
          v-model="hue"
          :max="360"
          :step="1"
          :aria-label="messages.colorPicker.hue"
          :value-text="hueText"
          :ui="hueUi"
        />
        <div :class="uiParts.row.class" :style="uiParts.row.style">
          <Input
            :model-value="modelValue"
            size="sm"
            :ui="valueUi"
            :aria-label="messages.colorPicker.hex"
            autocapitalize="off"
            autocorrect="off"
            spellcheck="false"
            enterkeyhint="done"
            @change="onHexChange(($event.target as HTMLInputElement).value)"
          />
          <button
            v-if="showEyeDropper && eyeDropperSupported"
            type="button"
            :class="uiParts.eyedropper.class"
            :style="uiParts.eyedropper.style"
            :aria-label="messages.colorPicker.pickFromScreen"
            @click="pickFromScreen"
          >
            <svg viewBox="0 0 16 16" width="16" height="16" fill="none" aria-hidden="true">
              <path
                d="M10.5 2.5a1.6 1.6 0 0 1 2.3 2.3l-1.4 1.4.9.9-1.1 1.1-.9-.9-5.1 5.1a1 1 0 0 1-.5.3l-2.2.5.5-2.2a1 1 0 0 1 .3-.5l5.1-5.1-.9-.9 1.1-1.1.9.9 1.4-1.4Z"
                stroke="currentColor"
                stroke-width="1.5"
                stroke-linejoin="round"
              />
            </svg>
          </button>
        </div>
        <div
          v-if="presets && presets.length > 0 && !inlinePresets"
          :class="uiParts.presets.class"
          :style="uiParts.presets.style"
        >
          <button
            v-for="preset in presetList"
            :key="preset.value"
            type="button"
            :class="uiParts.preset.class"
            :style="[{ '--ui-color-picker-value': preset.value }, uiParts.preset.style]"
            :aria-label="preset.label"
            :aria-pressed="sameColor(preset.value, modelValue)"
            @click="pick(preset.value)"
          >
            <slot
              name="preset"
              :color="preset.value"
              :label="preset.label"
              :selected="sameColor(preset.value, modelValue)"
            />
          </button>
        </div>
        <slot :color="modelValue" :pick="pick" />
      </template>
    </Popover>
    <input v-if="name" type="hidden" :form="formAttr(attrs)" :name="name" :value="modelValue" />
  </div>
</template>

<script lang="ts">
/** A swatch with a name: `{ value: '#0ea5e9', label: 'Ocean' }`. */
export interface ColorPickerPreset {
  value: string
  label: string
}

interface Hsv {
  h: number
  s: number
  v: number
}

const HEX = /^#[0-9a-f]{6}$/i

function hexToHsv(hex: string, previous?: Hsv): Hsv {
  const n = Number.parseInt(hex.slice(1), 16)
  const r = ((n >> 16) & 255) / 255
  const g = ((n >> 8) & 255) / 255
  const b = (n & 255) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const d = max - min
  let h = previous?.h ?? 0
  if (d > 0) {
    if (max === r) h = 60 * (((g - b) / d) % 6)
    else if (max === g) h = 60 * ((b - r) / d + 2)
    else h = 60 * ((r - g) / d + 4)
    if (h < 0) h += 360
  }
  // A grey has no hue and black no saturation; the previous ones stay so the thumbs don't jump.
  return { h, s: max > 0 ? d / max : (previous?.s ?? 0), v: max }
}

function hsvToHex({ h, s, v }: Hsv): string {
  const f = (n: number) => {
    const k = (n + h / 60) % 6
    const c = v - v * s * Math.max(0, Math.min(k, 4 - k, 1))
    return Math.round(c * 255)
      .toString(16)
      .padStart(2, '0')
  }
  return `#${f(5)}${f(3)}${f(1)}`
}
</script>

<script setup lang="ts">
import type { FormControlAttrs } from '../../attrs'
import { useModelProp } from '../../composables/useModelProp'
import './ColorPicker.css'
import { withProviderDefaults } from '../../config'
import '../shared/tokens.css'
import '../../motion/timing.css'
import { computed, shallowRef, useAttrs, useTemplateRef, watch } from 'vue'
import Input from '../Input/Input.vue'
import Popover from '../Popover/Popover.vue'
import type { PopoverExposed } from '../Popover/popoverTypes'
import Slider from '../Slider/Slider.vue'
import { useClassMerge, resolveUiPart } from '../../classes'
import { endFieldScope } from '../../composables/fieldContext'
import { formAttr, useFieldControl } from '../../composables/useFieldControl'
import { omitAttrs } from '../../composables/forwardedListeners'
import type { UiPartValue } from '../../classes'
import { useThemedUi } from '../../theme'
import { useMessages, colorPickerMessages } from '../../messages'
import { outsideTrigger } from '../../composables/dom'
import { PRESS_FOCUS } from '../../composables/dragDom'
import type { TriggerRef } from '../Menu/menuTypes'
import { useFormReset } from '../../composables/useFormReset'
import { useStateMotion } from '../../motion/useStateMotion'
import type { ColorPickerMotion, PopoverMotion } from '../../motion/types'
import { useOwnerScope } from '../../composables/ownerScope'
import { takePointer } from '../../composables/pointerOwner'

defineOptions({ inheritAttrs: false })

const attrs = useAttrs()
// `form` belongs to the hidden input that posts the colour.
const rootAttrs = computed(() => omitAttrs(attrs, ['form']))

const rawProps = withDefaults(
  defineProps<
    {
      /**
       * Your own button, when the picker isn't drawn where it's used: an element, or a component
       * ref. ColorPicker then renders only its panel, so one can serve every row of a list. Toggle
       * `open` from the button, and give it `aria-haspopup="dialog"` and `aria-expanded`. Tab
       * steps into the panel, and focus goes back to the button as it closes.
       */
      triggerEl?: TriggerRef
      /** Colors offered as swatches, as `#rrggbb`, or `{ value, label }` to name one for screen readers ("Ocean" rather than its hex). */
      presets?: ReadonlyArray<string | ColorPickerPreset>
      /** Where the presets show: in the panel, or inline beside the swatch, which then opens the panel for any other color. @default 'panel' */
      presetsPlacement?: 'panel' | 'inline'
      /** Shows the eyedropper button in browsers that have one. @default true */
      showEyeDropper?: boolean
      /** Accessible label for the swatch and the panel. Translated as `colorPicker.label`. @default 'Color' */
      label?: string
      /** Native `name`, so a plain `<form>` submits the hex. */
      name?: string
      /** Disables the swatch. @default false */
      disabled?: boolean
      /** Swatch size. @default 'md' */
      size?: 'sm' | 'md' | 'lg'
      /** Where the panel is teleported to. @default 'body' */
      teleportTo?: string | HTMLElement
      /**
       * How it moves: the swatch's appearance (`{ initial: { swatch: { opacity: 0 } } }`) and states
       * (`{ states: { disabled: { swatch: { opacity: 0.5 } } } }`), and the panel's like Popover's
       * (`{ initial: { panel: { opacity: 0, y: -4 } } }`). `false` skips the built-in transitions;
       * use the exposed elements for your own. @default true
       */
      motion?: ColorPickerMotion
      /** Class and style overrides for each part. */
      ui?: Partial<{
        root: UiPartValue
        swatch: UiPartValue
        panel: UiPartValue
        value: UiPartValue
        presets: UiPartValue
        preset: UiPartValue
        /** The square that picks saturation and brightness. */
        area: UiPartValue
        /** The handle on that square. */
        areaThumb: UiPartValue
        /** The hue slider. */
        hue: UiPartValue
        /** The row with the hex field and the eyedropper. */
        row: UiPartValue
        /** The button that picks a colour from the screen. */
        eyedropper: UiPartValue
      }>
    } & {
      /** The color as `#rrggbb`. @default '#000000' */
      modelValue?: string
      /** Read to tell a `v-model` from a starting value. */
      'onUpdate:modelValue'?: (value: string) => void
      /** Whether the picker panel is open. @default false */
      open?: boolean
      /** Read to tell a `v-model:open` from a starting value. */
      'onUpdate:open'?: (value: boolean) => void
    } & /* @vue-ignore */ FormControlAttrs<'disabled' | 'name' | 'size'>
  >(),
  {
    open: undefined,
    showEyeDropper: true,
    presetsPlacement: 'panel',
    label: undefined,
    disabled: false,
    size: 'md',
    teleportTo: 'body',
    motion: undefined,
  },
)
const emit = defineEmits<{
  /** Fires when `modelValue` changes (`v-model`). */
  'update:modelValue': [value: string]
  /** Fires when `open` changes (`v-model:open`). */
  'update:open': [value: boolean]
}>()
const modelValue = useModelProp<string>(
  rawProps,
  'modelValue',
  (value) => emit('update:modelValue', value),
  () => '#000000',
)
const open = useModelProp<boolean>(
  rawProps,
  'open',
  (value) => emit('update:open', value),
  () => false,
)
// Hands a consumer's scoped CSS on to the teleported panel inside, and to its parts there.
useOwnerScope(
  '.ui-color-picker-area,.ui-color-picker-area-thumb,.ui-color-picker-hue,.ui-color-picker-row,.ui-color-picker-eyedropper,.ui-color-picker-value,.ui-color-picker-presets,.ui-color-picker-preset',
)

const props = withProviderDefaults(rawProps, { motion: true })

defineSlots<{
  /** Replaces the swatch; a click on it opens the panel. */
  trigger(props: { color: string; open: boolean }): unknown
  /** Content inside each preset swatch, such as a check on the selected one. */
  preset(props: { color: string; label: string; selected: boolean }): unknown
  /** Extra panel content under the presets: recent colors, a note, your own controls. */
  default(props: { color: string; pick: (color: string) => void }): unknown
}>()

const messages = useMessages({ colorPicker: colorPickerMessages })
const labelText = computed(() => props.label ?? messages.value.colorPicker.label)

// Inside a Field: its label names the swatch, its description describes it, its disabled holds.
const fieldControl = useFieldControl({})
// Its slider and value field are parts of it, not the Field's control.
endFieldScope()
const isDisabled = computed(() => props.disabled || fieldControl.disabled())

// A disabled picker stays shut whatever opens it.
watch(open, (value) => {
  if (value && isDisabled.value) open.value = false
})

const hsv = shallowRef<Hsv>(hexToHsv(HEX.test(modelValue.value) ? modelValue.value : '#000000'))
watch(
  modelValue,
  (value) => {
    if (!HEX.test(value)) return
    if (hsvToHex(hsv.value).toLowerCase() === value.toLowerCase()) return
    hsv.value = hexToHsv(value, hsv.value)
  },
  { immediate: true },
)
function setHsv(next: Hsv) {
  hsv.value = next
  modelValue.value = hsvToHex(next)
}
const hue = computed({
  get: () => hsv.value.h,
  set: (h) => setHsv({ ...hsv.value, h }),
})
const hueColor = computed(() => hsvToHex({ h: hsv.value.h, s: 1, v: 1 }))

function sameColor(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase()
}
function pick(color: string) {
  modelValue.value = color.toLowerCase()
}
function onHexChange(value: string) {
  const text = value.trim()
  const hex = text.startsWith('#') ? text : `#${text}`
  if (HEX.test(hex)) pick(hex)
}

const areaEl = useTemplateRef<HTMLElement>('areaEl')
const dragging = shallowRef(false)
function setFromPointer(event: PointerEvent) {
  const area = areaEl.value
  if (!area) return
  const rect = area.getBoundingClientRect()
  const s = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width))
  const v = 1 - Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height))
  setHsv({ h: hsv.value.h, s, v })
}
function onAreaPointerdown(event: PointerEvent) {
  if (event.button !== 0) return
  event.preventDefault()
  takePointer(event, areaEl.value)
  areaEl.value?.setPointerCapture(event.pointerId)
  areaEl.value?.focus(PRESS_FOCUS)
  dragging.value = true
  setFromPointer(event)
}
function onAreaPointermove(event: PointerEvent) {
  if (dragging.value) setFromPointer(event)
}
function onAreaPointerup(event: PointerEvent) {
  if (!dragging.value) return
  dragging.value = false
  areaEl.value?.releasePointerCapture(event.pointerId)
}
function onAreaKeydown(event: KeyboardEvent) {
  const step = event.shiftKey ? 0.1 : 0.01
  const moves: Record<string, [number, number]> = {
    ArrowLeft: [-step, 0],
    ArrowRight: [step, 0],
    ArrowUp: [0, step],
    ArrowDown: [0, -step],
  }
  const move = moves[event.key]
  if (!move) return
  event.preventDefault()
  setHsv({
    h: hsv.value.h,
    s: Math.min(1, Math.max(0, hsv.value.s + move[0])),
    v: Math.min(1, Math.max(0, hsv.value.v + move[1])),
  })
}

interface EyeDropperLike {
  open: () => Promise<{ sRGBHex: string }>
}
const eyeDropperSupported =
  typeof window !== 'undefined' && 'EyeDropper' in window && typeof window.EyeDropper === 'function'
async function pickFromScreen() {
  const Dropper = (window as unknown as { EyeDropper: new () => EyeDropperLike }).EyeDropper
  try {
    const result = await new Dropper().open()
    pick(result.sRGBHex)
  } catch {
    // Cancelled with Escape.
  }
}

const root = useTemplateRef<HTMLElement>('root')
// `triggerEl`: your own button opens it, so ColorPicker draws no swatch.
const outside = outsideTrigger(() => rawProps.triggerEl, 'ColorPicker')
useFormReset(modelValue, () => root.value)
const popover = useTemplateRef<PopoverExposed>('popover')
const swatchEl = useTemplateRef<HTMLButtonElement>('swatchEl')
const thumbEl = useTemplateRef<HTMLElement>('thumbEl')
// The swatch is this component's; the panel is Popover's, which plays the same `motion`.
const parts = useStateMotion({
  key: 'colorPicker',
  mainPart: 'swatch',
  motion: () => props.motion,
  parts: () => ({ swatch: swatchEl.value }),
  states: () => ({ disabled: isDisabled.value }),
})
const panelMotion = computed(() => rawProps.motion as PopoverMotion | undefined)
const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.colorPicker,
  () => props.ui,
)
const presetList = computed(() =>
  (props.presets ?? []).map((p) => (typeof p === 'string' ? { value: p, label: p } : p)),
)
const inlinePresets = computed(
  () => props.presetsPlacement === 'inline' && !!props.presets && props.presets.length > 0,
)
const rootPart = computed(() =>
  resolveUiPart(
    cx,
    themedUi()?.root,
    'ui-color-picker',
    `ui-color-picker--${props.size}`,
    inlinePresets.value && 'ui-color-picker--inline',
  ),
)
// Parts that follow only the theme and `ui`, resolved in one pass.
const uiParts = computed(() => {
  const ui = themedUi()
  return {
    swatch: resolveUiPart(cx, ui?.swatch, 'ui-color-picker-swatch'),
    panel: resolveUiPart(cx, ui?.panel, 'ui-color-picker-panel'),
    presets: resolveUiPart(cx, ui?.presets, 'ui-color-picker-presets'),
    preset: resolveUiPart(cx, ui?.preset, 'ui-color-picker-preset'),
    area: resolveUiPart(cx, ui?.area, 'ui-color-picker-area'),
    areaThumb: resolveUiPart(cx, ui?.areaThumb, 'ui-color-picker-area-thumb'),
    row: resolveUiPart(cx, ui?.row, 'ui-color-picker-row'),
    eyedropper: resolveUiPart(cx, ui?.eyedropper, 'ui-color-picker-eyedropper'),
  }
})
// Stable props: placing the panel re-renders its content, and the slider and field skip it.
const valueUi = computed(() => ({
  root: resolveUiPart(cx, themedUi()?.value, 'ui-color-picker-value'),
}))
const hueText = (value: number) => `${Math.round(value)}°`
const hueUi = computed(() => ({
  root: resolveUiPart(cx, themedUi()?.hue, 'ui-color-picker-hue'),
}))
// The teleported panel can't inherit the root's custom property, so it's read and passed along.
const radius = shallowRef('')
watch(open, (value) => {
  if (value && root.value)
    radius.value = getComputedStyle(root.value).getPropertyValue('--ui-color-picker-radius')
})

defineExpose({
  /** Root element. */
  el: root,
  /** The default swatch button; `null` with a `#trigger` slot or `triggerEl`. */
  swatchEl,
  /** The open panel; `null` while closed. */
  panelEl: computed(() => popover.value?.panelEl ?? null),
  /** The saturation and brightness plane; `null` while closed. */
  areaEl,
  /** The plane's thumb; `null` while closed. */
  thumbEl,
  /** Its elements by part name, for your own animation; a repeated part is an array. */
  get parts() {
    return {
      ...parts(),
      positioner: popover.value?.positionerEl ?? null,
      panel: popover.value?.panelEl ?? null,
    }
  },
})
</script>
