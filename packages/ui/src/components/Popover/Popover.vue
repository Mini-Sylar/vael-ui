<template>
  <span
    v-if="$slots.trigger && (openOnTriggerClick || openOnTriggerHover)"
    ref="triggerWrapper"
    class="ui-popover-trigger"
    @click="openOnTriggerClick && toggle($event)"
    @pointerdown="warm"
    @pointerenter="onHover"
    @pointerleave="onHover"
    @focusin="onHover"
    @focusout="onHover"
  >
    <slot name="trigger" v-bind="triggerProps" />
  </span>
  <slot v-else-if="$slots.trigger" name="trigger" v-bind="triggerProps" />
  <!-- The panel sets up on the first open: closed, a Popover costs its trigger, not a popover. -->
  <PopoverPanel
    v-if="mounted"
    ref="panel"
    v-bind="{ ...$attrs, ...panelProps }"
    :model="model"
    :anchor="triggerElRef"
    :panel-id="panelId"
    :trigger-id="triggerId"
    :scope-el="container"
    :hover-handler="onHover"
    @open-change="
      (value: boolean, details: PopoverOpenChangeDetails) => emit('open-change', value, details)
    "
    @after-enter="emit('after-enter')"
    @after-leave="emit('after-leave')"
  >
    <template v-if="$slots.default" #default="slotProps"><slot v-bind="slotProps" /></template>
  </PopoverPanel>
</template>

<script lang="ts">
// Import then export: the Vapor generator rewrites import paths, not export-from ones.
import type { PopoverAlign, PopoverExposed, PopoverProps, PopoverSide } from './popoverTypes'
export type { PopoverAlign, PopoverProps, PopoverSide }
</script>

<!--
  Trigger: #trigger slot (:ref="setTriggerEl") or triggerEl prop (decoupled), or
  openOnTriggerClick for Menu's fully-managed click-to-toggle contract instead.
  positionerStyle only on positioner (no inline style on panelEl — safe for GSAP/motion-v).
-->
<!-- Generic over your target names, so `target('…')` autocompletes from `motion.targets`. -->
<script setup lang="ts" generic="N extends string = string">
import type { ElementAttrs } from '../../attrs'
import { useModelProp } from '../../composables/useModelProp'
import {
  computed,
  onBeforeUnmount,
  onMounted,
  shallowRef,
  useAttrs,
  useId,
  useTemplateRef,
  watch,
  watchEffect,
} from 'vue'
import type { ComponentPublicInstance } from 'vue'
import PopoverPanel from './PopoverPanel.vue'
import type { PopoverCloseReason, PopoverOpenChangeDetails } from '../../composables/usePopover'
import {
  elementOf,
  resolvePastDisplayContents,
  useDOMTarget,
  withoutModel,
} from '../../composables/dom'
import { useOwnerScope, useRootScope } from '../../composables/ownerScope'
import {
  HIDDEN_STYLE,
  isVirtualElement,
  loadFloatingUi,
} from '../../composables/useFloatingPosition'
import { loadPopoverHover } from '../../composables/lazyParts'
import type { PopoverHover } from '../../composables/popoverHover'
import type { MotionPhase, MotionRef, PopoverMotion } from '../../motion/types'
import type { Placement } from '@floating-ui/dom'

defineOptions({ inheritAttrs: false })
const attrs = useAttrs()

const props = withDefaults(
  defineProps<
    Omit<PopoverProps, 'motion'> & {
      /**
       * How it moves: `false` for instantly, `{ spring }` to retime the built-in motion, states by part
       * (`initial: { panel: { … } }`), your `targets`, or `enter`/`leave` hooks for a library.
       * Unset, it follows the nearest ConfigProvider's style.
       */
      motion?: PopoverMotion<N>
    } & {
      /** Whether the popover is open. @default false */
      open?: boolean
      /** Read to tell a `v-model:open` from a starting value. */
      'onUpdate:open'?: (value: boolean) => void
    } & /* @vue-ignore */ ElementAttrs
  >(),
  {
    open: undefined,
    // Unset means "follow the app"; without this Vue would read a missing boolean prop as false.
    motion: undefined,
    side: 'bottom',
    align: 'center',
    sideOffset: 8,
    alignOffset: 0,
    closeOnEsc: true,
    closeOnOutside: true,
    closeOnHistoryBack: false,
    forceMount: false,
    scrollFade: true,
    openOnTriggerClick: false,
    openOnTriggerHover: false,
    openDelay: 500,
    closeDelay: 300,
  },
)
const open = useModelProp<boolean>(
  props,
  'open',
  (value) => emit('update:open', value),
  () => false,
)

const emit = defineEmits<{
  /** Fires when a close is requested; call `details.cancel()` to keep the panel open. */
  'open-change': [value: boolean, details: PopoverOpenChangeDetails]
  /** Fires once it has finished opening. */
  'after-enter': []
  /** Fires once it has finished closing. */
  'after-leave': []
  /** Fires when `open` changes (`v-model:open`). */
  'update:open': [value: boolean]
}>()

defineSlots<{
  /** Panel content; receives `close`, `open`, `isClosing`, `cancelClose`, `panelEl` and `placement`. */
  default(props: {
    close: () => void
    open: boolean
    isClosing: boolean
    cancelClose: () => void
    panelEl: HTMLElement | null
    placement: string
    /** Marks an element to animate under one of your `motion.targets` names: `:ref="target('rows')"`. */
    target: (name: N) => MotionRef
    phase: MotionPhase
  }): unknown
  /** Trigger markup; bind `:ref="setTriggerEl"` to position against it. Clicking it does nothing
   * unless you set `openOnTriggerClick`. */
  trigger(props: {
    open: boolean
    setTriggerEl: (el: Element | ComponentPublicInstance<any> | null) => void
  }): unknown
}>()

// Vapor's v-if fragment hides the panel from this component: hand the owner's scoped-CSS ids down.
useOwnerScope()

// Fetched at mount, as when the panel set up then, so the first open doesn't wait for it.
if (typeof window !== 'undefined') void loadFloatingUi()

const panel = useTemplateRef<
  PopoverExposed & {
    requestClose: (reason: PopoverCloseReason, event?: Event) => void
  }
>('panel')
let everOpened = false
// Set up, still closed, once the pointer or focus reaches the trigger: the click then opens at once.
const warmed = shallowRef(false)
const warm = () => (warmed.value = true)
// Or in idle time after mount, for a click with no hover first (touch).
let idleId: number | undefined
onMounted(() => {
  const idle = window.requestIdleCallback ?? ((run: () => void) => setTimeout(run, 200))
  idleId = idle(warm) as number
})
onBeforeUnmount(() => {
  if (idleId !== undefined) (window.cancelIdleCallback ?? clearTimeout)(idleId)
})
const mounted = computed(() => (everOpened ||= open.value || props.forceMount || warmed.value))
// Nothing below reads `open` in this render, so opening re-renders the panel only.
const model = { open }
const panelProps = computed(() => withoutModel(props))
const positionerEl = computed(() => panel.value?.positionerEl ?? null)
const requestClose = (reason: PopoverCloseReason, event?: Event) =>
  panel.value?.requestClose(reason, event)

const slotTriggerEl = shallowRef<Element | ComponentPublicInstance<any> | null>(null)
function setTriggerEl(el: Element | ComponentPublicInstance<any> | null) {
  slotTriggerEl.value = el
}
const triggerProps = {
  get open() {
    return open.value
  },
  setTriggerEl,
}

// openOnTriggerHover's timers load with a Popover that has it, as it's set up (popoverHover.ts).
let hover: PopoverHover | undefined
let hoverReady: Promise<unknown> | undefined
const loadHover = () =>
  (hoverReady ??= loadPopoverHover().then(
    (kit) =>
      (hover = kit.createPopoverHover(
        open,
        props,
        requestClose,
        computed(() => (props.triggerEl !== undefined ? triggerElRef.value : triggerWrapper.value)),
        positionerEl,
      )),
  ))
if (props.openOnTriggerHover) loadHover()
// Events from before it arrived replay in order once it has.
function onHover(event: Event) {
  if (event.type === 'pointerenter' || event.type === 'focusin') warm()
  if (!props.openOnTriggerHover) return
  if (hover) hover.on(event)
  else void loadHover().then(() => hover!.on(event))
}
onBeforeUnmount(() => hover?.stop())

function toggle(event: MouseEvent) {
  // Closing from the trigger runs @open-change and beforeClose like any other close.
  if (open.value) requestClose('trigger', event)
  else open.value = true
}

// Only wired when openOnTriggerClick is true — same resolvePastDisplayContents +
// MutationObserver mechanism Menu uses for its own auto-managed #trigger slot, since
// .ui-popover-trigger is `display: contents` and has no rect of its own to position against.
const triggerWrapper = useTemplateRef<HTMLElement>('triggerWrapper')
// Bumped when the wrapper's content changes, so the box is found again.
const triggerVersion = shallowRef(0)
watch(
  triggerWrapper,
  (el, _, onCleanup) => {
    if (!el) return
    const observer = new MutationObserver(() => triggerVersion.value++)
    observer.observe(el, { childList: true, subtree: true })
    onCleanup(() => observer.disconnect())
  },
  { immediate: true },
)
// Finding the box reads layout, so it waits for the first open: a closed popover reads none.
let triggerWanted = false
const resolvedWrapperEl = computed(() => {
  void triggerVersion.value
  const el = triggerWrapper.value
  if (!el || !(triggerWanted ||= open.value)) return null
  return resolvePastDisplayContents(el)
})

// The popover finds and wires its own `#trigger`: on a click, a hover, or both.
const wrapsTrigger = () => props.openOnTriggerClick || props.openOnTriggerHover
const triggerElRef = computed<HTMLElement | null>(() => {
  if (props.triggerEl !== undefined)
    return isVirtualElement(props.triggerEl)
      ? null
      : elementOf(props.triggerEl, 'Popover triggerEl')
  if (wrapsTrigger()) return elementOf(slotTriggerEl.value) ?? resolvedWrapperEl.value
  return elementOf(slotTriggerEl.value, 'Popover setTriggerEl')
})
// openOnTriggerHover on a `triggerEl` of yours: its events, and a swap to one under the pointer is an enter.
const HOVER_EVENTS = ['pointerenter', 'pointerleave', 'focusin', 'focusout'] as const
// Set up only with a `triggerEl` or openOnTriggerHover: a plain Popover costs nothing more.
if (props.openOnTriggerHover || props.triggerEl !== undefined)
  watch(
    () => (props.openOnTriggerHover && props.triggerEl !== undefined ? triggerElRef.value : null),
    (el, _, onCleanup) => {
      if (!el) return
      for (const type of HOVER_EVENTS) el.addEventListener(type, onHover)
      onCleanup(() => {
        for (const type of HOVER_EVENTS) el.removeEventListener(type, onHover)
      })
      if (el.matches(':hover')) onHover(new PointerEvent('pointerenter'))
    },
    { immediate: true },
  )
// Where the ARIA state goes: the wrapper is searched directly, no layout needed.
const ariaTriggerRoot = computed<HTMLElement | null>(() => {
  if (props.triggerEl !== undefined) return null
  if (wrapsTrigger()) return elementOf(slotTriggerEl.value) ?? triggerWrapper.value
  return triggerElRef.value
})

const panelId = useId()
// Named by our own #trigger, unless you name it yourself.
const triggerId = shallowRef<string>()
const TRIGGER_SELECTOR = 'button, a[href], [role="button"], [tabindex]'
// Our own #trigger only: a `triggerEl` prop can point at anything (Tour aims
// it at the highlighted element), which isn't a disclosure button.
watchEffect(() => {
  void triggerVersion.value
  const el = ariaTriggerRoot.value
  if (!el) return
  const trigger = el.matches(TRIGGER_SELECTOR)
    ? el
    : el.querySelector<HTMLElement>(TRIGGER_SELECTOR)
  if (!trigger) return
  if (!trigger.id) trigger.id = `${panelId}-trigger`
  triggerId.value = trigger.id
  trigger.setAttribute('aria-expanded', String(open.value))
  // The panel is a dialog unless you gave it another role.
  // Once per trigger, so an open doesn't read attrs.
  if (!trigger.hasAttribute('aria-haspopup') && !('role' in attrs))
    trigger.setAttribute('aria-haspopup', 'dialog')
  if (open.value) trigger.setAttribute('aria-controls', panelId)
  else trigger.removeAttribute('aria-controls')
})
useRootScope(() => triggerWrapper.value)

// A positioning context, or floating-ui's coordinates resolve against another ancestor.
const { el: container } = useDOMTarget(() => props.container ?? null, true, true)

defineExpose({
  /** Panel element (`null` while closed). */
  get panelEl(): HTMLElement | null {
    return panel.value?.panelEl ?? null
  },
  /** `'entering' | 'entered' | 'leaving' | 'left'`. */
  get phase(): MotionPhase {
    return panel.value?.phase ?? 'left'
  },
  /** Positioning wrapper around the panel (`null` while closed). */
  get positionerEl(): HTMLElement | null {
    return panel.value?.positionerEl ?? null
  },
  /** Resolved placement after flipping, e.g. `'bottom-start'`. */
  get placement(): Placement {
    return panel.value?.placement ?? 'bottom'
  },
  /** Computed position styles applied to the positioner. */
  get positionerStyle(): Record<string, string> {
    return panel.value?.positionerStyle ?? HIDDEN_STYLE
  },
  /** `true` while a `beforeClose` close is pending. */
  get isClosing(): boolean {
    return panel.value?.isClosing ?? false
  },
  /** Closes the panel, running `@open-change` and `beforeClose` first. */
  close: (): void => panel.value?.close(),
  /** Cancels a close pending in `beforeClose` and keeps the panel open. */
  cancelClose: (): void => panel.value?.cancelClose(),
})
</script>
