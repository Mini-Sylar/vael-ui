<template>
  <span
    v-if="$slots.badge || badgePlacement !== undefined"
    :class="['ui-button-badge-wrapper', wrapperRootPart.class]"
    :style="wrapperRootPart.style"
  >
    <component
      :is="nativeTag(as)"
      ref="root"
      v-bind="restAttrs"
      :value="value"
      :aria-pressed="ariaPressed"
      :role="role"
      :type="isButtonTag ? type : undefined"
      :class="rootPart.class"
      :disabled="isButtonTag ? disabled : undefined"
      :aria-disabled="ariaDisabled"
      :aria-busy="isLoading || undefined"
      :tabindex="rootTabindex"
      :style="rootPart.style"
      :data-hold="holdMs ? (held ? 'done' : holding ? 'holding' : '') : undefined"
      :data-motion="motionOff ? 'off' : undefined"
      :aria-describedby="describedBy"
      @click="onRootClick"
      v-on="holdMs || actsAsButton ? pressHandlers : {}"
    >
      <span
        v-if="holdMs"
        class="ui-button-hold"
        :style="{ '--ui-hold-duration': `${holdMs}ms` }"
        aria-hidden="true"
      />
      <span v-if="holdMs" :id="holdHintId" hidden>{{ messages.button.hold }}</span>
      <span ref="innerEl" :class="innerPart.class" :style="innerPart.style">
        <span class="ui-button-loader" aria-hidden="true">
          <slot name="loader" v-bind="slotProps">
            <LoaderMark :type="loaderType" />
          </slot>
        </span>
        <span
          v-if="$slots.leading"
          ref="leadingEl"
          :class="leadingPart.class"
          :style="leadingPart.style"
          aria-hidden="true"
        >
          <slot name="leading" />
        </span>
        <span ref="contentEl" :class="contentPart.class" :style="contentPart.style">
          <span ref="labelEl" :class="labelPart.class" :style="labelPart.style"
            ><slot v-bind="slotProps"
          /></span>
        </span>
        <span
          v-if="$slots.trailing"
          ref="trailingEl"
          :class="trailingPart.class"
          :style="trailingPart.style"
          aria-hidden="true"
        >
          <slot name="trailing" />
        </span>
      </span>
    </component>
    <span
      v-if="$slots.badge"
      ref="badgeEl"
      :class="badgePart.class"
      :style="badgePart.style"
      :data-placement="resolvedBadgePlacement"
    >
      <slot name="badge" />
    </span>
  </span>
  <component
    :is="nativeTag(as)"
    v-else
    ref="root"
    v-bind="restAttrs"
    :value="value"
    :aria-pressed="ariaPressed"
    :role="role"
    :type="isButtonTag ? type : undefined"
    :class="rootPart.class"
    :disabled="isButtonTag ? disabled : undefined"
    :aria-disabled="ariaDisabled"
    :aria-busy="isLoading || undefined"
    :tabindex="rootTabindex"
    :style="rootPart.style"
    :data-hold="holdMs ? (held ? 'done' : holding ? 'holding' : '') : undefined"
    :data-motion="motionOff ? 'off' : undefined"
    :aria-describedby="describedBy"
    @click="onRootClick"
    v-on="holdMs || actsAsButton ? pressHandlers : {}"
  >
    <span
      v-if="holdMs"
      class="ui-button-hold"
      :style="{ '--ui-hold-duration': `${holdMs}ms` }"
      aria-hidden="true"
    />
    <span v-if="holdMs" :id="holdHintId" hidden>{{ messages.button.hold }}</span>
    <span ref="innerEl" :class="innerPart.class" :style="innerPart.style">
      <span class="ui-button-loader" aria-hidden="true">
        <slot name="loader" v-bind="slotProps">
          <LoaderMark :type="loaderType" />
        </slot>
      </span>
      <span
        v-if="$slots.leading"
        ref="leadingEl"
        :class="leadingPart.class"
        :style="leadingPart.style"
        aria-hidden="true"
      >
        <slot name="leading" />
      </span>
      <span ref="contentEl" :class="contentPart.class" :style="contentPart.style">
        <span ref="labelEl" :class="labelPart.class" :style="labelPart.style"
          ><slot v-bind="slotProps"
        /></span>
      </span>
      <span
        v-if="$slots.trailing"
        ref="trailingEl"
        :class="trailingPart.class"
        :style="trailingPart.style"
        aria-hidden="true"
      >
        <slot name="trailing" />
      </span>
    </span>
  </component>
</template>

<script lang="ts">
export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'outline'
  | 'ghost'
  | 'link'
  | 'text'
  | 'danger'
export type ButtonSize = 'sm' | 'md' | 'lg'
export type ButtonLoaderPlacement = 'overlay' | 'inline'
</script>

<!--
  Loading: aria-disabled + click guard (preserves focus); loader stays mounted (interruptible crossfade).
  Dual render paths: the badge wrapper renders only with a badge in play (`#badge` slot, or
  `badgePlacement` set to reserve the structure) so a plain button keeps its `:deep()`/sibling
  selectors; when it IS the outer node it mirrors the consumer's own `ui.root`/class/style so
  class-based placement still resolves (Button.css forces the wrapper paint-free regardless of
  what that class contains — see its own comment). Badge is a sibling of the button, not a child,
  so it never inherits the button's own `:active` press-scale. `defineExpose({ el })` is the inner
  button either way.
-->
<script setup lang="ts">
import './Button.css'
import { defaultsKey, withProviderDefaults } from '../../config'
import '../shared/tokens.css'
import '../../motion/timing.css'
import { elementOf, nativeTag, useSlotPresence } from '../../composables/dom'
import '../shared/loader-spinner.css'
import LoaderMark from '../internal/LoaderMark.vue'
import type { LoaderSource } from '../../composables/loaderType'
import {
  computed,
  inject,
  onScopeDispose,
  shallowRef,
  useAttrs,
  useId,
  useSlots,
  useTemplateRef,
} from 'vue'
import { useMessages, buttonMessages } from '../../messages'
import { useComponentHaptic } from '../../composables/componentHaptic'
import { loadButtonHold } from '../../composables/lazyParts'
import type { ButtonHold } from '../../composables/buttonHold'
import { buttonGroupKey } from '../ButtonGroup/ButtonGroup.vue'
import type { Component, StyleValue } from 'vue'
import { useAsyncLoading } from '../../composables/useAsyncLoading'
import { useClassMerge, resolveUiPart, splitUiPart } from '../../classes'
import { useStateMotion } from '../../motion/useStateMotion'
import type { ButtonMotion } from '../../motion/types'
import type { ClassValue, UiPartValue } from '../../classes'
import { useThemedUi } from '../../theme'

// Manual attrs binding intercepts onClick; rest still fall through.
defineOptions({ inheritAttrs: false })

const rawProps = withDefaults(
  defineProps<{
    /** `true` and `false` set the loading state directly. With `'auto'`, the button stays loading
     * until every overlapping promise your `@click` handler returns settles.
     * @default false
     */
    loading?: boolean | 'auto'
    /** Disables the button and blocks interaction. @default false */
    disabled?: boolean
    /** Visual style of the button. @default 'primary' */
    variant?: ButtonVariant
    /** Button size. @default 'md' */
    size?: ButtonSize
    /**
     * `'overlay'` centers the loader over the fading content; `'inline'` slides a spinner in at the start.
     * @default 'overlay'
     */
    loader?: ButtonLoaderPlacement
    /** The loading animation: a built-in name, or your own component. Unset, it follows the nearest ConfigProvider's `loaderType`. @default 'ring' */
    loaderType?: LoaderSource
    /** Renders a square icon-only button; pair it with an `aria-label`. @default false */
    icon?: boolean
    /** Gives the button a fully rounded pill shape. @default false */
    pill?: boolean
    /** Stretches the button to its container's full inline size. @default false */
    block?: boolean
    /** Native `type` attribute; applied only when `as` is `'button'`. @default 'button' */
    type?: 'button' | 'submit' | 'reset'
    /** Root tag or component, such as `as="a"` or your router's link component for a link styled as a button. @default 'button' */
    as?: string | Component
    /** Where the `#badge` slot sits. Setting it reserves the wrapper up front, so a `v-if`'d `#badge`
     * keeps a stable DOM position. @default 'top-end' */
    badgePlacement?: 'top-start' | 'top-end' | 'bottom-start' | 'bottom-end'
    /** In a `ButtonGroup` with a `v-model`, what this button turns on and off. Still the native
     * `value` attribute, for a submit button in a form. Style the on state with
     * `[aria-pressed='true']`, or Tailwind's `aria-pressed:`. */
    value?: string | number
    /**
     * Acts only after a press and hold, for a destructive action: a fill sweeps across while you
     * hold, and `@click` fires when it completes. Letting go early cancels. `true` holds for
     * 1200ms; a number sets the milliseconds. Space and Enter hold too.
     * @default false
     */
    hold?: boolean | number
    /** Class and style overrides for each part. */
    ui?: Partial<{
      root: UiPartValue
      /** Holds the loader, `leading`, `content` and `trailing` in a centred row; give it `flex: 1` and `justify-content: start` to fill a full-width button from its edge. */
      inner: UiPartValue
      /** Wraps the `#leading` slot and carries the gap to the label. */
      leading: UiPartValue
      /** Wraps the `#trailing` slot and carries the gap to the label. */
      trailing: UiPartValue
      /** Wraps the label (`display: inline-block`); override for stacked layouts. */
      content: UiPartValue
      /** The label itself, nested one level inside `content`. */
      label: UiPartValue
      badge: UiPartValue
    }>
    /** Animates its states, like a label that sinks while pressed: `{ states: { active: { label: { scale: '0.94' } } } }`. `false` also turns off the press scale. */
    motion?: ButtonMotion
  }>(),
  {
    loading: false,
    disabled: false,
    variant: 'primary',
    loader: 'overlay',
    icon: false,
    pill: false,
    block: false,
    type: 'button',
    as: 'button',
    hold: false,
    // Absent must read as unset, not `false` (Vue's boolean casting would turn motion off).
    motion: undefined,
  },
)
const props = withProviderDefaults(rawProps, { size: 'md' })
const defaults = inject(defaultsKey, undefined)
// Off here or on the provider: Button.css drops the press scale.
const motionOff = computed(() => rawProps.motion === false || defaults?.value.motion === false)

defineSlots<{
  /** Button label; receives the loading state, the root element, `run` and, with `hold`, how far the hold has got. */
  default(props: {
    loading: boolean
    el: HTMLElement | null
    run: <T>(fn: () => T | Promise<T>) => Promise<T>
    /** With `hold`: 0 at rest, rising to 1 as the hold completes. */
    holdProgress: number
  }): unknown
  /** Custom loader visuals; the library still handles placement and the crossfade. */
  loader(props: { loading: boolean; el: HTMLElement | null }): unknown
  /** Icon before the label, in an optically aligned `1em` box. */
  leading(): unknown
  /** Icon after the label, in an optically aligned `1em` box. */
  trailing(): unknown
  /** Badge content, placed in a wrapper the library positions. */
  badge(): unknown
}>()

const slots = useSlots()
const hasSlot = useSlotPresence(slots)
const attrs = useAttrs()

/** Opt-in standalone toggle: `v-model:pressed` turns it on and off and sets `aria-pressed`.
 * Style the on state with `[aria-pressed='true']`, or Tailwind's `aria-pressed:`. */
const pressed = defineModel<boolean | undefined>('pressed', { default: undefined })
const group = inject(buttonGroupKey, null)
const groupToggle = computed(() => !!group?.toggles() && props.value !== undefined)
// Toggle state when this button has one; otherwise whatever aria-pressed you passed, untouched.
const ariaPressed = computed(() => {
  if (groupToggle.value) return String(group!.isPressed(props.value!))
  if (pressed.value !== undefined) return String(pressed.value)
  return attrs['aria-pressed'] as string | boolean | undefined
})

const { loading: autoLoading, run } = useAsyncLoading()
const isLoading = computed(() => (props.loading === 'auto' ? autoLoading.value : props.loading))

const isButtonTag = computed(() => props.as === 'button')
// A plain tag with no semantics of its own (div, span, a without href) acts as a button.
const actsAsButton = computed(() => {
  const tag = props.as
  if (
    typeof tag !== 'string' ||
    !/^(?!(?:button|input|select|textarea|summary)$)[a-z][a-z0-9]*$/.test(tag)
  )
    return false
  return !((tag === 'a' || tag === 'area') && attrs.href != null)
})
const role = computed(
  () => (attrs.role as string | undefined) ?? (actsAsButton.value ? 'button' : undefined),
)
// Non-button tags use aria-disabled (no native disabled attribute); your own aria-disabled stays.
const ariaDisabled = computed(() => {
  if (isButtonTag.value && props.disabled) return undefined
  if (isLoading.value || props.disabled) return true
  return attrs['aria-disabled'] as boolean | 'true' | 'false' | undefined
})
// An explicit incoming tabindex (e.g. a roving-tabindex tablist) always wins
// — this only supplies the non-button-tag disabled fallback otherwise.
const rootTabindex = computed(() => {
  if (attrs.tabindex !== undefined) return attrs.tabindex as number | string
  if (!isButtonTag.value && props.disabled) return -1
  return actsAsButton.value ? 0 : undefined
})

// Hold: the fill runs while you hold, and only the click fired on completion gets through.
const messages = useMessages({ button: buttonMessages })
const haptic = useComponentHaptic()
const holdMs = computed(() => (props.hold === true ? 1200 : props.hold || 0))
// A hidden element inside the button: left out of its name, still read as its description.
const holdHintId = useId()
const describedBy = computed(
  () =>
    [attrs['aria-describedby'], holdMs.value ? holdHintId : undefined].filter(Boolean).join(' ') ||
    undefined,
)
const holding = shallowRef(false)
const held = shallowRef(false)
// 0 to 1 while holding, for your own stages; also `--ui-hold-progress` on the button for CSS.
const holdProgress = shallowRef(0)
let completing = false
// The hold's timing loads with a Button that has `hold`, as it's set up (buttonHold.ts).
let holdKit: ButtonHold | undefined
let ready: Promise<unknown> | undefined
// Pressed before it arrived (a press right as the page loads): it starts then, if still held.
let pressed$ = false
// Loaded at setup with `hold`, or on the first press when `hold` was added later: no watcher.
const loadHold = () =>
  (ready ??= loadButtonHold().then(
    (kit) =>
      (holdKit ??= kit.createButtonHold({
        ms: () => holdMs.value,
        blocked: () => isLoading.value || !!props.disabled,
        el: () => el.value,
        holding,
        held,
        progress: holdProgress,
        complete: () => {
          haptic.impact('heavy')
          completing = true
          el.value?.click()
          completing = false
        },
      })),
  ))
if (rawProps.hold) loadHold()
function startHold() {
  pressed$ = true
  if (holdKit) holdKit.start()
  else void loadHold().then(() => pressed$ && holdKit?.start())
}
function releaseHold() {
  pressed$ = false
  holdKit?.release()
}
function onHoldPointerdown(event: PointerEvent) {
  if (event.button === 0 && holdMs.value) startHold()
}
function onHoldKeydown(event: KeyboardEvent) {
  if (!holdMs.value || (event.key !== ' ' && event.key !== 'Enter')) return
  event.preventDefault()
  if (!event.repeat) startHold()
}
function onHoldKeyup(event: KeyboardEvent) {
  if (event.key === ' ' || event.key === 'Enter') releaseHold()
}
onScopeDispose(() => holdKit?.dispose())

// A plain tag acting as a button: Enter clicks on keydown, Space on keyup, as a native button does.
let spaceDown = false
function onKeydown(event: KeyboardEvent) {
  onHoldKeydown(event)
  if (!actsAsButton.value || holdMs.value || event.target !== event.currentTarget) return
  if (event.key === ' ') {
    event.preventDefault()
    spaceDown = true
  } else if (event.key === 'Enter') {
    event.preventDefault()
    el.value?.click()
  }
}
function onKeyup(event: KeyboardEvent) {
  const click = event.key === ' ' && spaceDown
  if (event.key === ' ') spaceDown = false
  onHoldKeyup(event)
  if (click) el.value?.click()
}
function onBlur() {
  spaceDown = false
  releaseHold()
}

// Only a hold, or a plain tag acting as a button, listens for more than clicks.
const pressHandlers = {
  keydown: onKeydown,
  keyup: onKeyup,
  blur: onBlur,
  pointerdown: onHoldPointerdown,
  pointerup: releaseHold,
  pointerleave: releaseHold,
  pointercancel: releaseHold,
  contextmenu: (event: Event) => holdMs.value && event.preventDefault(),
}

const clickBlocked = () => (holdMs.value && !completing) || (!isButtonTag.value && !!props.disabled)
function onClickCapture(event: MouseEvent) {
  if (clickBlocked()) event.preventDefault()
}

// Detects promise-returning handlers to trigger auto-loading.
function onRootClick(event: MouseEvent) {
  // Guard clicks during loading (no native disabled—see template comment for focus preservation).
  if (isLoading.value) return
  if (clickBlocked()) return event.preventDefault()
  const raw = attrs.onClick as
    | ((e: MouseEvent) => unknown)
    | Array<(e: MouseEvent) => unknown>
    | undefined
  for (const handler of raw ? (Array.isArray(raw) ? raw : [raw]) : []) {
    const result = handler(event)
    if (
      props.loading === 'auto' &&
      result != null &&
      typeof (result as PromiseLike<unknown>).then === 'function'
    ) {
      // Rejections intentionally propagate (as one unhandled rejection);
      // swallowing them here would hide the consumer's errors.
      void run(() => result as Promise<unknown>)
    }
  }
  // Your @click runs first and can call preventDefault() to keep the toggle where it is.
  if (event.defaultPrevented) return
  if (groupToggle.value) group!.toggle(props.value!)
  else if (pressed.value !== undefined) pressed.value = !pressed.value
}

// A blocked component link is stopped before its own click handler (a router's navigates).
const restAttrs = computed(() => {
  const { onClick: _onClick, ...rest } = attrs
  const component = typeof props.as !== 'string' || !/^[a-z][a-z0-9]*$/.test(props.as)
  const guard = component && (props.disabled || holdMs.value)
  return guard
    ? { ...rest, onClickCapture: [onClickCapture, rest.onClickCapture].flat().filter(Boolean) }
    : rest
})

const rootRef = useTemplateRef<unknown>('root')
const innerEl = useTemplateRef<HTMLElement>('innerEl')
// A component `as` (a Vapor one exposes no element) resolves through its rendered root.
const el = computed(
  () => elementOf(rootRef.value) ?? innerEl.value?.closest<HTMLElement>('.ui-button') ?? null,
)
// Getters: only a slot that reads `el` re-renders the button once it mounts.
const slotProps = {
  run,
  get loading() {
    return isLoading.value
  },
  get el() {
    return el.value
  },
  get holdProgress() {
    return holdProgress.value
  },
}
const leadingEl = useTemplateRef<HTMLElement>('leadingEl')
const contentEl = useTemplateRef<HTMLElement>('contentEl')
const labelEl = useTemplateRef<HTMLElement>('labelEl')
const trailingEl = useTemplateRef<HTMLElement>('trailingEl')
const badgeEl = useTemplateRef<HTMLElement>('badgeEl')
useStateMotion({
  key: 'button',
  role: 'press',
  mainPart: 'root',
  motion: () => props.motion,
  parts: () => ({
    root: el.value,
    leading: leadingEl.value,
    content: contentEl.value,
    label: labelEl.value,
    trailing: trailingEl.value,
    badge: badgeEl.value,
  }),
  states: () => ({ loading: isLoading.value, disabled: !!props.disabled || !!ariaDisabled.value }),
})
const cx = useClassMerge()
// Theme from ConfigProvider; the instance ui prop merges over it per part.
const themedUi = useThemedUi(
  (theme) => theme.button,
  () => props.ui,
)
const rootPart = computed(() =>
  resolveUiPart(
    cx,
    themedUi()?.root,
    'ui-button',
    `ui-button--${props.variant}`,
    `ui-button--${props.size}`,
    `ui-button--loader-${props.loader}`,
    props.icon && 'ui-button--icon',
    props.pill && 'ui-button--pill',
    props.block && 'ui-button--block',
    hasSlot('leading') && 'ui-button--has-leading',
    hasSlot('trailing') && 'ui-button--has-trailing',
    isLoading.value && 'ui-button--loading',
    props.disabled && 'ui-button--disabled',
  ),
)
const badgePart = computed(() => resolveUiPart(cx, themedUi()?.badge, 'ui-button-badge'))
const resolvedBadgePlacement = computed(() => props.badgePlacement ?? 'top-end')
// The consumer's own root class/style, mirrored onto the wrapper when it's the outer node.
const wrapperRootPart = computed(() => {
  const uiRoot = splitUiPart(themedUi()?.root)
  return {
    class: cx(uiRoot.class, attrs.class as ClassValue),
    style: [uiRoot.style, attrs.style] as StyleValue,
  }
})
const innerPart = computed(() => resolveUiPart(cx, themedUi()?.inner, 'ui-button-inner'))
const leadingPart = computed(() => resolveUiPart(cx, themedUi()?.leading, 'ui-button-leading'))
const trailingPart = computed(() => resolveUiPart(cx, themedUi()?.trailing, 'ui-button-trailing'))
const contentPart = computed(() => resolveUiPart(cx, themedUi()?.content, 'ui-button-content'))
const labelPart = computed(() => resolveUiPart(cx, themedUi()?.label, 'ui-button-label'))

defineExpose({
  /** Root element (the button itself, even when a badge wrapper is rendered). */
  el,
  /** Whether the button is loading, from the `loading` prop or `'auto'` tracking. */
  loading: isLoading,
  /** Runs `fn` with the loading state shown until it settles. */
  run,
  /** Whether a `hold` press is in progress. */
  holding,
  /** With `hold`: 0 at rest, rising to 1 as the hold completes. */
  holdProgress,
})
</script>
