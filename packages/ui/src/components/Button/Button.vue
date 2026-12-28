<template>
  <span
    v-if="$slots.badge || badgePlacement !== undefined"
    :class="['ui-button-badge-wrapper', wrapperRoot().class]"
    :style="wrapperRoot().style"
  >
    <component
      :is="nativeTag(as)"
      ref="root"
      v-bind="rootAttrs()"
      :class="[partUi().root.class, slotClasses()]"
      :style="partUi().root.style"
      @click="onRootClick"
      v-on="holdMs() || actsAsButton() ? pressHandlers() : {}"
    >
      <template v-if="holdMs()">
        <span
          class="ui-button-hold"
          :style="{ '--ui-hold-duration': `${holdMs()}ms` }"
          aria-hidden="true"
        />
        <span :id="holdHintId" hidden>{{ messages.button.hold }}</span>
      </template>
      <span ref="innerEl" :class="partUi().inner.class" :style="partUi().inner.style">
        <span v-if="lean()" :class="partUi().label.class" :style="partUi().label.style"
          ><slot v-bind="slotProps"
        /></span>
        <template v-else>
          <span
            class="ui-button-loader"
            aria-hidden="true"
            :data-idle="loaderShown() ? undefined : ''"
          >
            <slot v-if="loaderShown()" name="loader" v-bind="slotProps">
              <LoaderMark :type="loaderType" />
            </slot>
          </span>
          <span :class="partUi().content.class" :style="partUi().content.style">
            <span
              v-if="$slots.leading"
              :class="partUi().leading.class"
              :style="partUi().leading.style"
              aria-hidden="true"
            >
              <slot name="leading" />
            </span>
            <span :class="partUi().label.class" :style="partUi().label.style"
              ><slot v-bind="slotProps"
            /></span>
          </span>
          <span
            v-if="$slots.trailing"
            :class="partUi().trailing.class"
            :style="partUi().trailing.style"
            aria-hidden="true"
          >
            <slot name="trailing" />
          </span>
        </template>
      </span>
    </component>
    <span
      v-if="$slots.badge"
      :class="partUi().badge.class"
      :style="partUi().badge.style"
      :data-placement="resolvedBadgePlacement()"
    >
      <slot name="badge" />
    </span>
  </span>
  <component
    :is="nativeTag(as)"
    v-else
    ref="root"
    v-bind="rootAttrs()"
    :class="[partUi().root.class, slotClasses()]"
    :style="partUi().root.style"
    @click="onRootClick"
    v-on="holdMs() || actsAsButton() ? pressHandlers() : {}"
  >
    <template v-if="holdMs()">
      <span
        class="ui-button-hold"
        :style="{ '--ui-hold-duration': `${holdMs()}ms` }"
        aria-hidden="true"
      />
      <span :id="holdHintId" hidden>{{ messages.button.hold }}</span>
    </template>
    <span ref="innerEl" :class="partUi().inner.class" :style="partUi().inner.style">
      <span v-if="lean()" :class="partUi().label.class" :style="partUi().label.style"
        ><slot v-bind="slotProps"
      /></span>
      <template v-else>
        <span
          class="ui-button-loader"
          aria-hidden="true"
          :data-idle="loaderShown() ? undefined : ''"
        >
          <slot v-if="loaderShown()" name="loader" v-bind="slotProps">
            <LoaderMark :type="loaderType" />
          </slot>
        </span>
        <span :class="partUi().content.class" :style="partUi().content.style">
          <span
            v-if="$slots.leading"
            :class="partUi().leading.class"
            :style="partUi().leading.style"
            aria-hidden="true"
          >
            <slot name="leading" />
          </span>
          <span :class="partUi().label.class" :style="partUi().label.style"
            ><slot v-bind="slotProps"
          /></span>
        </span>
        <span
          v-if="$slots.trailing"
          :class="partUi().trailing.class"
          :style="partUi().trailing.style"
          aria-hidden="true"
        >
          <slot name="trailing" />
        </span>
      </template>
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

// iOS Safari only applies :active to a touch while the page listens for touches: one passive,
// empty listener, added once, lets every button show its press on a phone.
let touchPressArmed = false

// A part with nothing to merge: its class alone, one object shared by every button.
const plain = (name: string) => ({ class: `ui-button-${name}`, style: undefined })
const PLAIN = {
  inner: plain('inner'),
  leading: plain('leading'),
  trailing: plain('trailing'),
  content: plain('content'),
  label: plain('label'),
  badge: plain('badge'),
}
</script>

<!--
  Loading: aria-disabled + click guard (preserves focus); the loader's wrapper stays mounted and its
  spinner mounts on the first load, then stays (interruptible crossfade).
  Dual render paths: the badge wrapper renders only with a badge in play (`#badge` slot, or
  `badgePlacement` set to reserve the structure) so a plain button keeps its `:deep()`/sibling
  selectors; when it IS the outer node it mirrors the consumer's own `ui.root`/class/style so
  class-based placement still resolves (Button.css forces the wrapper paint-free regardless of
  what that class contains — see its own comment). Badge is a sibling of the button, not a child,
  so it never inherits the button's own `:active` press-scale. `defineExpose({ el })` is the inner
  button either way.
-->
<script setup lang="ts">
import type { LinkAttrs } from '../../attrs'
import './Button.css'
import { defaultsKey } from '../../config'
import '../shared/tokens.css'
import '../../motion/timing.css'
import { elementOf, nativeTag, prefersReducedMotion } from '../../composables/dom'
import '../shared/loader-spinner.css'
import LoaderMark from '../internal/LoaderMark.vue'
import type { LoaderSource } from '../../composables/loaderType'
import {
  computed,
  getCurrentInstance,
  inject,
  nextTick,
  onBeforeUpdate,
  onScopeDispose,
  shallowRef,
  toRaw,
  useAttrs,
  useId,
  useSlots,
  useTemplateRef,
  watch,
} from 'vue'
import { useMessages, buttonMessages } from '../../messages'
import { useComponentHaptic } from '../../composables/componentHaptic'
import { loadButtonHold, loadButtonLoading } from '../../composables/lazyParts'
import type { ButtonHold } from '../../composables/buttonHold'
import { buttonGroupKey } from '../../composables/buttonGroup'
import type { Component, ShallowRef, StyleValue } from 'vue'
import { useClassMerge, resolveUiPart, splitUiPart } from '../../classes'
import { useStateMotion } from '../../motion/useStateMotion'
import type { ButtonMotion } from '../../motion/types'
import type { ClassValue, UiPartValue } from '../../classes'
import { useThemedUi } from '../../theme'

// Manual attrs binding intercepts onClick; rest still fall through.
defineOptions({ inheritAttrs: false })

const rawProps = withDefaults(
  defineProps<
    {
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
      /** Renders a square icon-only button; pair it with an `aria-label`. Its hit area grows to 2.5rem; where that would cover another control, such as a chip's title beside its ×, hide it with `:ui="{ inner: 'after:hidden' }"`. @default false */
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
      /** Opt-in standalone toggle: `v-model:pressed` turns it on and off and sets `aria-pressed`.
       * Style the on state with `[aria-pressed='true']`, or Tailwind's `aria-pressed:`. */
      pressed?: boolean
      /** Read to tell a `v-model` that starts out `undefined` from no toggle. */
      'onUpdate:pressed'?: (pressed: boolean) => void
      /** Animates its states, like a label that sinks while pressed: `{ states: { active: { label: { scale: '0.94' } } } }`. `false` also turns off the press scale. */
      motion?: ButtonMotion
    } & /* @vue-ignore */ LinkAttrs<'disabled' | 'size' | 'type' | 'value'>
  >(),
  {
    // Absent reads as unset, so a button that can't load sets up nothing for it (below).
    loading: undefined,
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
    pressed: undefined,
  },
)
const instance = getCurrentInstance()
// A vdom button renders again whenever a prop changes, so it reads its props untracked: no
// dependency per prop on every button. Vapor updates binding by binding, so it tracks them.
// What must follow a prop between renders (a computed, a watcher) reads `rawProps`.
const props = instance ? toRaw(rawProps) : rawProps
const defaults = inject(defaultsKey, undefined)
const sizeNow = () => props.size ?? defaults?.value.size ?? 'md'
// Off here or on the provider: Button.css drops the press scale.
const motionOff = () => props.motion === false || defaults?.value.motion === false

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
// Read in the render, where slots are current: no hook to watch them.
const slotClasses = () =>
  slots.leading
    ? slots.trailing
      ? 'ui-button--has-leading ui-button--has-trailing'
      : 'ui-button--has-leading'
    : slots.trailing
      ? 'ui-button--has-trailing'
      : undefined
const attrs = useAttrs()

const emit = defineEmits<{ 'update:pressed': [pressed: boolean] }>()
// As defineModel does: with no v-model it keeps its own state, dropped once the prop moves from
// the value it had when that state was set. Checked as it's read: no hook on every button.
const ownPressed = shallowRef<boolean>()
const DROPPED = Symbol()
let ownFor: boolean | undefined | typeof DROPPED = DROPPED
const pressedNow = () => {
  const own = ownPressed.value
  if (ownFor !== props.pressed) ownFor = DROPPED
  if (own !== undefined && ownFor !== DROPPED) return own
  return props.pressed ?? (props['onUpdate:pressed'] ? false : undefined)
}
const setPressed = (next: boolean) => {
  const bound = instance?.vnode.props
  if (!(bound && 'pressed' in bound && 'onUpdate:pressed' in bound)) {
    ownFor = props.pressed
    ownPressed.value = next
  }
  emit('update:pressed', next)
}
const group = inject(buttonGroupKey, null)
const groupToggle = () => !!group?.toggles() && props.value !== undefined
// Toggle state when this button has one; otherwise whatever aria-pressed you passed, untouched.
const ariaPressed = () => {
  if (groupToggle()) return String(group!.isPressed(props.value!))
  const on = pressedNow()
  if (on !== undefined) return String(on)
  return attrs['aria-pressed'] as string | boolean | undefined
}

// In-flight promises from `run` and `loading="auto"`: counted only once either is used.
let pending: ShallowRef<number> | undefined
const isLoading = computed(() =>
  rawProps.loading === 'auto' ? (pending ??= shallowRef(0)).value > 0 : !!rawProps.loading,
)
async function run<T>(fn: () => T | Promise<T>): Promise<T> {
  const count = (pending ??= shallowRef(0))
  count.value++
  try {
    return await fn()
  } finally {
    count.value--
  }
}
// The spinner mounts the first time it loads, then stays for the crossfade (its wrapper always is).
let loadedOnce = false
const loaderShown = () => (loadedOnce ||= isLoading.value)
// A plain label (no icon beside it, no `loading`, no themed content): no loader or content box.
const lean = () =>
  props.loading === undefined && !slots.leading && !slots.trailing && !themedUi()?.content

const isButtonTag = () => props.as === 'button'
// A plain tag with no semantics of its own (div, span, a without href) acts as a button.
const actsAsButton = () => {
  const tag = props.as
  if (tag === 'button') return false
  if (
    typeof tag !== 'string' ||
    !/^(?!(?:button|input|select|textarea|summary)$)[a-z][a-z0-9]*$/.test(tag)
  )
    return false
  return !((tag === 'a' || tag === 'area') && attrs.href != null)
}
const role = () => (attrs.role as string | undefined) ?? (actsAsButton() ? 'button' : undefined)
// Non-button tags use aria-disabled (no native disabled attribute); your own aria-disabled stays.
const ariaDisabled = () => {
  if (isButtonTag() && props.disabled) return undefined
  if (isLoading.value || props.disabled) return true
  return attrs['aria-disabled'] as boolean | 'true' | 'false' | undefined
}
// An explicit incoming tabindex (e.g. a roving-tabindex tablist) always wins
// — this only supplies the non-button-tag disabled fallback otherwise.
const rootTabindex = () => {
  if (attrs.tabindex !== undefined) return attrs.tabindex as number | string
  if (!isButtonTag() && props.disabled) return -1
  return actsAsButton() ? 0 : undefined
}

// Hold: the fill runs while you hold, and only the click fired on completion gets through.
const messages = useMessages({ button: buttonMessages })
const haptic = useComponentHaptic()
const holdMs = () => (props.hold === true ? 1200 : props.hold || 0)
// A hidden element inside the button: left out of its name, still read as its description.
const holdHintId = useId()
const describedBy = () => {
  const own = attrs['aria-describedby'] as string | undefined
  return holdMs() ? (own ? `${own} ${holdHintId}` : holdHintId) : own || undefined
}
// The hold's state, made the first time a button holds (or something asks for it).
let holdRefs:
  | { holding: ShallowRef<boolean>; held: ShallowRef<boolean>; progress: ShallowRef<number> }
  | undefined
const holdState = () =>
  (holdRefs ??= { holding: shallowRef(false), held: shallowRef(false), progress: shallowRef(0) })
// 0 to 1 while holding, for your own stages; also `--ui-hold-progress` on the button for CSS.
const holdProgress = () => (holdMs() ? holdState().progress.value : 0)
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
        ms: () => holdMs(),
        blocked: () => isLoading.value || !!props.disabled,
        el: () => el(),
        ...holdState(),
        complete: () => {
          haptic.impact('heavy')
          completing = true
          el()?.click()
          completing = false
        },
      })),
  ))
if (rawProps.hold) loadHold()
const releaseHold = () => {
  pressed$ = false
  holdKit?.release()
}
onScopeDispose(() => holdKit?.dispose())

// A hold, or a plain tag acting as a button, listens for more than clicks: made the first time one
// renders, so a plain button carries none of it.
let handlers: ReturnType<typeof makePressHandlers> | undefined
const pressHandlers = () => (handlers ??= makePressHandlers())
function makePressHandlers() {
  const startHold = () => {
    pressed$ = true
    if (holdKit) holdKit.start()
    else void loadHold().then(() => pressed$ && holdKit?.start())
  }
  // A plain tag acting as a button: Enter clicks on keydown, Space on keyup, as a native button does.
  let spaceDown = false
  return {
    keydown: (event: KeyboardEvent) => {
      if (holdMs() && (event.key === ' ' || event.key === 'Enter')) {
        event.preventDefault()
        if (!event.repeat) startHold()
      }
      if (!actsAsButton() || holdMs() || event.target !== event.currentTarget) return
      if (event.key === ' ') {
        event.preventDefault()
        spaceDown = true
      } else if (event.key === 'Enter') {
        event.preventDefault()
        el()?.click()
      }
    },
    keyup: (event: KeyboardEvent) => {
      const click = event.key === ' ' && spaceDown
      if (event.key === ' ') spaceDown = false
      if (event.key === ' ' || event.key === 'Enter') releaseHold()
      if (click) el()?.click()
    },
    blur: () => {
      spaceDown = false
      releaseHold()
    },
    pointerdown: (event: PointerEvent) => {
      if (event.button === 0 && holdMs()) startHold()
    },
    pointerup: releaseHold,
    pointerleave: releaseHold,
    pointercancel: releaseHold,
    contextmenu: (event: Event) => holdMs() && event.preventDefault(),
  }
}

const clickBlocked = () => (holdMs() && !completing) || (!isButtonTag() && !!props.disabled)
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
  if (groupToggle()) group!.toggle(props.value!)
  else {
    const on = pressedNow()
    if (on !== undefined) setPressed(!on)
  }
}

// A blocked component link is stopped before its own click handler (a router's navigates).
const restAttrs = () => {
  const rest: Record<string, unknown> = {}
  for (const key in attrs) if (key !== 'onClick') rest[key] = attrs[key]
  const guard =
    (props.disabled || holdMs()) &&
    (typeof props.as !== 'string' || !/^[a-z][a-z0-9]*$/.test(props.as))
  if (guard) rest.onClickCapture = [onClickCapture, rest.onClickCapture].flat().filter(Boolean)
  return rest
}

// Set over your attributes; one that comes out unset removes yours, as a template binding does.
// Read once per render, so a plain function: a computed would only add its own upkeep.
const rootAttrs = () => {
  const out: Record<string, unknown> = restAttrs()
  const button = isButtonTag()
  // Deletes only a key you passed: a delete puts the object in V8's slow mode.
  const set = (key: string, value: unknown) => {
    if (value !== undefined && (key !== 'disabled' || value)) out[key] = value
    else if (key in out) delete out[key]
  }
  set('value', props.value)
  set('aria-pressed', ariaPressed())
  set('role', role())
  set('type', button ? props.type : undefined)
  set('disabled', button ? props.disabled : undefined)
  set('aria-disabled', ariaDisabled())
  set('aria-busy', isLoading.value || undefined)
  set('tabindex', rootTabindex())
  const hold = holdMs() ? holdState() : undefined
  set(
    'data-hold',
    hold ? (hold.held.value ? 'done' : hold.holding.value ? 'holding' : '') : undefined,
  )
  set('data-motion', motionOff() ? 'off' : undefined)
  set('aria-describedby', describedBy())
  return out
}

const rootRef = useTemplateRef<unknown>('root')
const innerEl = useTemplateRef<HTMLElement>('innerEl')
// A component `as` (a Vapor one exposes no element) resolves through its rendered root.
// Read as it's asked for: a computed would only add its own upkeep to every button.
const el = (): HTMLElement | null =>
  elementOf(rootRef.value) ?? innerEl.value?.closest<HTMLElement>('.ui-button') ?? null
// Getters: only a slot that reads `el` re-renders the button once it mounts.
const slotProps = {
  run,
  get loading() {
    return isLoading.value
  },
  get el() {
    return el()
  },
  get holdProgress() {
    return holdProgress()
  },
}
// Found when motion asks, not held as template refs: a plain button sets up none of them.
const part = (selector: string) => innerEl.value?.querySelector<HTMLElement>(selector) ?? null

// The server renders no press and no change: it sets up neither.
const client = typeof window !== 'undefined'
// Idle without touches, so armed on any device: no media query per button.
if (!touchPressArmed && client) {
  touchPressArmed = true
  document.addEventListener('touchstart', () => {}, { passive: true })
}

// Loading starts or stops: read before the update (pre), settle after it (nextTick from inside the
// flush lands after the render). The settling loads at setup, so the first change animates too.
if (rawProps.loading !== undefined && client) {
  const kit = loadButtonLoading().then((m) =>
    m.createButtonLoading({
      motionOff: () => motionOff() || prefersReducedMotion(),
      inline: () => props.loader === 'inline',
      part,
    }),
  )
  watch(
    isLoading,
    (now) => {
      const root = el()
      if (!root) return
      // What sits beside the spinner, and where: it slides to its new place instead of jumping.
      const movers = [part(':scope > .ui-button-content'), part(':scope > .ui-button-trailing')]
      const before = {
        width: root.getBoundingClientRect().width,
        // The label is the content's last child.
        text: movers[0]?.lastElementChild?.textContent,
        movers,
        lefts: movers.map((m) => m?.getBoundingClientRect().left),
      }
      void nextTick(() => kit.then((k) => k.settle(root, now, before)))
    },
    { flush: 'pre' },
  )
  onScopeDispose(() => void kit.then((k) => k.dispose()))
}
useStateMotion({
  key: 'button',
  role: 'press',
  mainPart: 'root',
  motion: () => rawProps.motion,
  parts: () => ({
    root: el(),
    leading: part(':scope > .ui-button-content > .ui-button-leading'),
    // A plain label is the content itself.
    content: part(':scope > .ui-button-content') ?? part(':scope > .ui-button-label'),
    label:
      part(':scope > .ui-button-content > .ui-button-label') ?? part(':scope > .ui-button-label'),
    trailing: part(':scope > .ui-button-trailing'),
    badge:
      el()
        ?.closest('.ui-button-badge-wrapper')
        ?.querySelector<HTMLElement>(':scope > .ui-button-badge') ?? null,
  }),
  states: () => ({ loading: isLoading.value, disabled: !!rawProps.disabled || !!ariaDisabled() }),
})
const cx = useClassMerge()
// Theme from ConfigProvider; the instance ui prop merges over it per part.
const themedUi = useThemedUi(
  (theme) => theme.button,
  () => props.ui,
)
// Every part's class and style in one pass: once per render in vdom (its props aren't tracked, so a
// computed would go stale), a computed in Vapor.
const resolveParts = () => {
  const ui = themedUi()
  return {
    root: resolveUiPart(
      cx,
      ui?.root,
      'ui-button',
      `ui-button--${props.variant}`,
      `ui-button--${sizeNow()}`,
      `ui-button--loader-${props.loader}`,
      props.icon && 'ui-button--icon',
      props.pill && 'ui-button--pill',
      props.block && 'ui-button--block',
      isLoading.value && 'ui-button--loading',
      props.disabled && 'ui-button--disabled',
    ),
    inner: ui?.inner == null ? PLAIN.inner : resolveUiPart(cx, ui.inner, 'ui-button-inner'),
    leading:
      ui?.leading == null ? PLAIN.leading : resolveUiPart(cx, ui.leading, 'ui-button-leading'),
    trailing:
      ui?.trailing == null ? PLAIN.trailing : resolveUiPart(cx, ui.trailing, 'ui-button-trailing'),
    content:
      ui?.content == null ? PLAIN.content : resolveUiPart(cx, ui.content, 'ui-button-content'),
    label: ui?.label == null ? PLAIN.label : resolveUiPart(cx, ui.label, 'ui-button-label'),
    badge: ui?.badge == null ? PLAIN.badge : resolveUiPart(cx, ui.badge, 'ui-button-badge'),
  }
}
let parts: ReturnType<typeof resolveParts> | undefined
const partsComputed = instance ? undefined : computed(resolveParts)
if (instance) onBeforeUpdate(() => (parts = undefined))
const partUi = () => partsComputed?.value ?? (parts ??= resolveParts())
const resolvedBadgePlacement = () => props.badgePlacement ?? 'top-end'
// The consumer's own root class and style, mirrored onto the wrapper when it's the outer node.
const wrapperRoot = () => {
  const uiRoot = splitUiPart(themedUi()?.root)
  return {
    class: cx(uiRoot.class, attrs.class as ClassValue),
    style: [uiRoot.style, attrs.style] as StyleValue,
  }
}

// Getters: a button nobody reads these from sets none of them up.
defineExpose({
  /** Root element (the button itself, even when a badge wrapper is rendered). */
  get el() {
    return el()
  },
  /** Whether the button is loading, from the `loading` prop or `'auto'` tracking. */
  loading: isLoading,
  /** Runs `fn` with the loading state shown until it settles. */
  run,
  /** Whether a `hold` press is in progress. */
  get holding() {
    return holdState().holding
  },
  /** With `hold`: 0 at rest, rising to 1 as the hold completes. */
  get holdProgress() {
    return holdState().progress
  },
})
</script>
