<template>
  <span
    v-if="$slots.trigger && (openOnTriggerClick || openOnTriggerHover)"
    ref="triggerWrapper"
    class="ui-popover-trigger"
    @click="openOnTriggerClick && toggle($event)"
    @pointerenter="hoverEnter"
    @pointerleave="hoverLeave"
    @focusin="focusEnter"
    @focusout="focusLeave"
  >
    <slot name="trigger" :open="open" :setTriggerEl="setTriggerEl" />
  </span>
  <slot v-else-if="$slots.trigger" name="trigger" :open="open" :setTriggerEl="setTriggerEl" />
  <Teleport v-if="panelMounted" :to="teleportTarget">
    <Transition
      name="ui-popover"
      appear
      v-bind="motionHooks"
      :css="!forceMount && motionTransition.css !== false"
    >
      <div
        v-if="forceMount || open"
        v-show="open"
        ref="positioner"
        :class="positionerPart.class"
        @pointerenter="panelEnter"
        @pointerleave="hoverLeave"
        @focusout="focusLeave"
        :style="[positionerStyle, { zIndex }, positionerPart.style]"
        :data-ui-theme="themeScope"
        :data-state="isClosing ? 'closing' : 'open'"
        :data-side="resolvedSide"
        :data-align="resolvedAlign"
      >
        <div
          v-if="surface"
          ref="surfaceLayer"
          class="ui-popover-surface"
          aria-hidden="true"
          :style="surface as StyleValue"
        >
          <span ref="surfacePill" class="ui-popover-surface-shape" />
          <span ref="surfaceBlob" class="ui-popover-surface-shape" />
        </div>
        <div
          :id="panelId"
          ref="panel"
          data-ui-presence
          :class="panelPart.class"
          :style="[{ transformOrigin }, panelWidthStyle(props.panelWidth), panelPart.style]"
          :data-state="open ? 'open' : 'closed'"
          v-bind="panelBindings"
        >
          <div :class="bodyPart.class" :style="bodyPart.style" v-scroll-mask="scrollFade">
            <!-- `swap`: one keyed root inside; the old view leaves as the new one comes in. -->
            <Transition
              v-if="motion.resolved.value.swap"
              :css="false"
              :mode="motion.resolved.value.swap === 'wait' ? 'out-in' : undefined"
              @enter="motion.swap.onEnter"
              @leave="motion.swap.onLeave"
            >
              <slot
                :close="close"
                :open="open"
                :isClosing="isClosing"
                :cancelClose="cancelClose"
                :panelEl="panelEl"
                :placement="placement"
                :target="target"
                :phase="phase"
              />
            </Transition>
            <slot
              v-else
              :close="close"
              :open="open"
              :isClosing="isClosing"
              :cancelClose="cancelClose"
              :panelEl="panelEl"
              :placement="placement"
              :target="target"
              :phase="phase"
            />
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script lang="ts">
import { panelWidthStyle } from '../../composables/panelWidth'
import type { PanelWidth } from '../../composables/panelWidth'
import type { Placement, Side } from '@floating-ui/dom'
import type { MotionPhase } from '../../motion/types'
import type { Align } from '../../composables/useFloatingPosition'
import type { UiPartValue } from '../../classes'

export type PopoverSide = Side
export type PopoverAlign = Align

/** Anything a template ref can resolve to — a plain element, or a component exposing `.el` (Button's convention). */
type TriggerRef = HTMLElement | { el: HTMLElement | null } | null | undefined

export interface PopoverProps {
  /** External trigger ref: a raw element or a component that exposes `el`. Use `#trigger` if the trigger can live here. */
  triggerEl?: TriggerRef
  /** Which side of the trigger the panel opens on. @default 'bottom' */
  side?: PopoverSide
  /** How the panel aligns against the trigger along that side. @default 'center' */
  align?: PopoverAlign
  /** Gap between the trigger and the panel, in pixels. @default 8 */
  sideOffset?: number
  /** Shifts the panel along the alignment axis, in pixels. @default 0 */
  alignOffset?: number
  /**
   * The panel's width: `'trigger'` for at least its trigger's width, or a width in px or any CSS
   * length (`'20rem'`). Unset, it fits its content.
   */
  panelWidth?: PanelWidth
  /** Escape key closes the panel. @default true */
  closeOnEsc?: boolean
  /** Clicking outside the panel closes it. @default true */
  closeOnOutside?: boolean
  /** Runs before the panel closes. Return `true` to close it, `false` to keep it open, or a promise of either, like `() => confirmAction(…).result`. The panel stays open while the promise is pending. */
  beforeClose?: BeforeClose<PopoverCloseReason>
  /** Keeps it mounted while closed, toggled with `v-show`, so its content keeps its state. vael-ui then leaves its motion to you. @default false */
  forceMount?: boolean
  /**
   * How it moves: `false` for instantly, `{ spring }` to retime the built-in motion, states by part
   * (`initial: { panel: { … } }`), your `targets`, or `enter`/`leave` hooks for a library.
   * Unset, it follows the nearest ConfigProvider's style.
   */
  motion?: PopoverMotion
  /** Teleport target: a CSS selector or element. Wins over `container` either way. */
  teleportTo?: string | HTMLElement
  /** Scopes the popover to an element. It teleports there instead of `body`, and its Escape handling
   * stays within it. Omit it for a page-level popover. */
  container?: DOMTarget
  /**
   * Masks the panel's top/bottom edge as its content scrolls under it, signaling there's more.
   * @default true
   */
  scrollFade?: boolean
  /** Clicking the `#trigger` slot toggles `open`, and the popover finds the trigger element itself
   * (no `setTriggerEl` needed). Otherwise you drive `open` yourself.
   * @default false
   */
  openOnTriggerClick?: boolean
  /** Pointing at the `#trigger` slot opens it after `openDelay`, and keyboard focus on it opens
   * it at once: a hover card. It stays while the pointer is on the trigger or the panel, and
   * closes `closeDelay` after it leaves both. Touch doesn't hover: pair it with your own tap.
   * @default false
   */
  openOnTriggerHover?: boolean
  /** With `openOnTriggerHover`: ms the pointer rests on the trigger before it opens. @default 500 */
  openDelay?: number
  /** With `openOnTriggerHover`: ms after the pointer leaves the trigger and panel before it
   * closes, so it can cross the gap between them. @default 300 */
  closeDelay?: number
  /** Class and style overrides for each part. */
  ui?: Partial<{
    positioner: UiPartValue
    /** The panel: a non-modal `role="dialog"` named by the `#trigger`, with `data-state="open"` or
     * `"closed"`. Attributes you set on Popover land here and win, `role` and `aria-label` too. */
    panel: UiPartValue
    /** Holds your content inside the panel and carries its `1rem` padding. */
    body: UiPartValue
  }>
}

/** What a template ref to Popover gives you; Popover is generic, so `InstanceType<typeof Popover>` can't. */
export interface PopoverExposed {
  panelEl: HTMLElement | null
  phase: MotionPhase
  positionerEl: HTMLElement | null
  placement: Placement
  positionerStyle: Record<string, string>
  isClosing: boolean
  close: () => void
  cancelClose: () => void
}
</script>

<!--
  Trigger: #trigger slot (:ref="setTriggerEl") or triggerEl prop (decoupled), or
  openOnTriggerClick for Menu's fully-managed click-to-toggle contract instead.
  positionerStyle only on positioner (no inline style on panelEl — safe for GSAP/motion-v).
-->
<!-- Generic over your target names, so `target('…')` autocompletes from `motion.targets`. -->
<script setup lang="ts" generic="N extends string = string">
import type { PopoverCloseReason } from '../../composables/usePopover'
import type { BeforeClose } from '../../motion/types'
import './Popover.css'
import '../shared/tokens.css'
import '../../motion/timing.css'
import {
  computed,
  inject,
  onBeforeUnmount,
  shallowRef,
  useAttrs,
  useId,
  useTemplateRef,
  watch,
  watchEffect,
} from 'vue'
import { useAttrListeners } from '../../composables/forwardedListeners'
import type { ComponentPublicInstance, StyleValue } from 'vue'
import { usePopover } from '../../composables/usePopover'
import type { PopoverOpenChangeDetails } from '../../composables/usePopover'
import {
  elementOf,
  useDOMTarget,
  resolvePastDisplayContents,
  type DOMTarget,
} from '../../composables/dom'
import { useClassMerge, resolveUiPart } from '../../classes'
import { themeScopeKey, useThemedUi } from '../../theme'
import { useOwnerScope, useRootScope } from '../../composables/ownerScope'
import { vScrollMask } from '../../directives/vScrollMask'
import { useComponentMotion } from '../../motion/useComponentMotion'
import { loadSurface } from '../../composables/lazyParts'
import { whenPlaced } from '../../composables/useSelectPanelMotion'
import type { MotionRef, PopoverMotion } from '../../motion/types'

defineOptions({ inheritAttrs: false })

/** Whether the popover is open. @default false */
const open = defineModel<boolean>('open', { default: false })

const props = withDefaults(
  defineProps<
    Omit<PopoverProps, 'motion'> & {
      /**
       * How it moves: `false` for instantly, `{ spring }` to retime the built-in motion, states by part
       * (`initial: { panel: { … } }`), your `targets`, or `enter`/`leave` hooks for a library.
       * Unset, it follows the nearest ConfigProvider's style.
       */
      motion?: PopoverMotion<N>
    }
  >(),
  {
    // Unset means "follow the app"; without this Vue would read a missing boolean prop as false.
    motion: undefined,
    side: 'bottom',
    align: 'center',
    sideOffset: 8,
    alignOffset: 0,
    closeOnEsc: true,
    closeOnOutside: true,
    forceMount: false,
    scrollFade: true,
    openOnTriggerClick: false,
    openOnTriggerHover: false,
    openDelay: 500,
    closeDelay: 300,
  },
)

const emit = defineEmits<{
  /** Fires when a close is requested; call `details.cancel()` to keep the panel open. */
  'open-change': [value: boolean, details: PopoverOpenChangeDetails]
  /** Fires once it has finished opening. */
  'after-enter': []
  /** Fires once it has finished closing. */
  'after-leave': []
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

const unwrapEl = elementOf

const slotTriggerEl = shallowRef<Element | ComponentPublicInstance<any> | null>(null)
function setTriggerEl(el: Element | ComponentPublicInstance<any> | null) {
  slotTriggerEl.value = el
}

// openOnTriggerHover: open after resting on the trigger, stay while on it or the panel, close a
// moment after leaving both. Touch has no hover; keyboard focus opens it at once.
let openTimer: ReturnType<typeof setTimeout> | undefined
let closeTimer: ReturnType<typeof setTimeout> | undefined
const stopTimers = () => {
  clearTimeout(openTimer)
  clearTimeout(closeTimer)
}
const hovers = (event: PointerEvent) => props.openOnTriggerHover && event.pointerType !== 'touch'
function hoverEnter(event: PointerEvent) {
  if (!hovers(event)) return
  stopTimers()
  if (!open.value) openTimer = setTimeout(() => (open.value = true), props.openDelay)
}
function panelEnter(event: PointerEvent) {
  if (hovers(event)) clearTimeout(closeTimer)
}
function hoverLeave(event: PointerEvent) {
  if (!hovers(event)) return
  stopTimers()
  if (open.value) closeTimer = setTimeout(() => requestClose('hover', event), props.closeDelay)
}
function focusEnter(event: FocusEvent) {
  if (!props.openOnTriggerHover) return
  clearTimeout(closeTimer)
  if ((event.target as Element).matches?.(':focus-visible')) open.value = true
}
function focusLeave(event: FocusEvent) {
  if (!props.openOnTriggerHover || !open.value) return
  const to = event.relatedTarget as Node | null
  if (to && (triggerWrapper.value?.contains(to) || positionerEl.value?.contains(to))) return
  requestClose('hover', event)
}
onBeforeUnmount(stopTimers)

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
  if (props.triggerEl !== undefined) return unwrapEl(props.triggerEl, 'Popover triggerEl')
  if (wrapsTrigger()) return unwrapEl(slotTriggerEl.value) ?? resolvedWrapperEl.value
  return unwrapEl(slotTriggerEl.value, 'Popover setTriggerEl')
})
// Where the ARIA state goes: the wrapper is searched directly, no layout needed.
const ariaTriggerRoot = computed<HTMLElement | null>(() => {
  if (props.triggerEl !== undefined) return null
  if (wrapsTrigger()) return unwrapEl(slotTriggerEl.value) ?? triggerWrapper.value
  return triggerElRef.value
})

const positionerEl = useTemplateRef<HTMLElement>('positioner')
const surfaceLayer = useTemplateRef<HTMLElement>('surfaceLayer')
const surfacePill = useTemplateRef<HTMLElement>('surfacePill')
const surfaceBlob = useTemplateRef<HTMLElement>('surfaceBlob')
// Vue nulls refs as a close begins, before the leave: the blob must still follow the panel out.
let lastBlob: HTMLElement | null = null
watch(surfaceBlob, (el) => el && (lastBlob = el))
const panelEl = useTemplateRef<HTMLElement>('panel')

const motion = useComponentMotion({
  name: 'Popover',
  role: 'overlay',
  key: 'popover',
  mainPart: 'panel',
  parts: () => ({ panel: panelEl.value }),
  root: () => panelEl.value,
  motion: () => props.motion,
  // The built-in look as data, played by the CSS engine: it opens from a touch further than it
  // closes to (the close should get out of the way), scaling from the trigger via the panel's own
  // transform-origin, on the enter tokens. forceMount leaves the motion to you.
  defaults: () => ({ panel: { opacity: 0, scale: '0.97' } }),
  exitDefaults: () => ({ panel: { opacity: 0, scale: '0.99' } }),
  timing: () => ({ duration: 'var(--ui-duration-enter)', easing: 'var(--ui-ease-out)' }),
  owns: () => !props.forceMount,
  // morph: 'trigger' grows from the trigger.
  trigger: () => triggerElRef.value,
  ready: placed,
  mirror: () => (motion.resolved.value.surface ? lastBlob : null),
  resizes: true,
})
const { target, phase } = motion
// `surface`: a layer of shapes above the page and behind the panel: a pill on the trigger and a
// blob that moves exactly as the panel does, both in the panel's colour, so they melt into one
// shape under your filter. The trigger is cut out of the layer, so the real one shows through.
// The panel goes clear while open: the blob is its body, and your filter never touches text.
const surface = computed(() => motion.resolved.value.surface)
// The panel's own colour while the blob stands in for it.
const panelFill: { value?: string } = {}
// Closed: the panel's own background and shadow again.
watch(phase, (now) => {
  if (now !== 'left' || !panelFill.value) return
  panelFill.value = undefined
  panelEl.value?.style.removeProperty('background')
  panelEl.value?.style.removeProperty('box-shadow')
})
// The shapes' maths (motion/surface.ts) loads only for a popover with a `surface`, before it opens.
let surfaceKit: typeof import('../../motion/surface') | undefined
function measureSurface() {
  surfaceKit?.measureSurface(
    {
      trigger: triggerElRef.value,
      panel: panelEl.value,
      positioner: positionerEl.value,
      layer: surfaceLayer.value,
      pill: surfacePill.value,
      blob: surfaceBlob.value,
    },
    panelFill,
  )
}
// Placed: floating-ui has put it where it opens. A panel that's never placed opens anyway.
function placed(): Promise<void> {
  return whenPlaced(() => positionerStyle.value.visibility === 'visible').then(() => {
    if (!surface.value) return
    return loadSurface().then((kit) => {
      surfaceKit = kit
      measureSurface()
    })
  })
}
const motionTransition = motion.transition
// Whether this open's after-enter (or this close's after-leave) has been emitted.
let told = false
const motionHooks = computed(() => {
  const { css: _css, ...hooks } = motionTransition.value
  return {
    ...hooks,
    onBeforeEnter: (el: Element) => {
      hooks.onBeforeEnter?.(el)
      phase.value = 'entering'
      told = false
    },
    // Once per open and per close: v-if and v-show each run an enter, and each calls this.
    onAfterEnter: () => {
      phase.value = 'entered'
      if (!told) emit('after-enter')
      told = true
    },
    onBeforeLeave: () => {
      phase.value = 'leaving'
      told = false
    },
    onAfterLeave: () => {
      phase.value = 'left'
      if (!told) emit('after-leave')
      told = true
    },
  }
})
const attrs = useAttrs()
const panelAttrs = useAttrListeners(
  () => panelEl.value,
  () => attrs,
)
const panelId = useId()
// Named by our own #trigger, unless you name it yourself.
const triggerId = shallowRef<string>()
// A non-modal dialog by default (APG), named by the trigger; your attrs win. One cached object.
const panelBindings = computed(() => {
  const own = panelAttrs.value
  const named = 'aria-label' in own || 'aria-labelledby' in own
  return {
    ...('role' in own ? undefined : { role: 'dialog', 'aria-modal': 'false' as const }),
    'aria-labelledby': named ? undefined : triggerId.value,
    ...own,
  }
})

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
  if (open.value) trigger.setAttribute('aria-controls', panelId)
  else trigger.removeAttribute('aria-controls')
})
const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.popover,
  () => props.ui,
)
const themeScope = inject(themeScopeKey, undefined)
// A consumer's scoped CSS reaches the teleported panel and every part in it.
useOwnerScope(
  () => positionerEl.value,
  () => panelEl.value,
  '.ui-popover-body',
)
useRootScope(() => triggerWrapper.value)

const { el: container } = useDOMTarget(() => props.container ?? null)
// teleportTo has no default of its own, so an explicit teleportTo="body" is still
// distinguishable from never setting it, and can win over container either way.
const teleportTarget = computed<string | HTMLElement>(
  () => props.teleportTo || container.value || 'body',
)

// Positioner needs `container` to be a positioning context, or floating-ui's absolute
// coordinates resolve against whatever ancestor is positioned instead — same trick
// useDialog.ts uses for a contained Dialog's panel.
watch(
  container,
  (el) => {
    if (el && getComputedStyle(el).position === 'static') el.style.position = 'relative'
  },
  { immediate: true },
)

const {
  positionerStyle,
  placement,
  transformOrigin,
  maxHeight,
  isClosing,
  close,
  requestClose,
  cancelClose,
  layerIndex,
} = usePopover(open, {
  tabIntoPanel: true,
  triggerEl: triggerElRef,
  positionerEl,
  side: () => props.side,
  align: () => props.align,
  sideOffset: () => props.sideOffset,
  alignOffset: () => props.alignOffset,
  matchReferenceWidth: () => props.panelWidth === 'trigger',
  closeOnEsc: () => props.closeOnEsc,
  closeOnOutside: () => props.closeOnOutside,
  beforeClose: () => props.beforeClose,
  onOpenChange: (value, details) => emit('open-change', value, details),
  scope: container,
})
// Moved while open (scroll, flip, shift): the shapes follow.
watch(positionerStyle, () => open.value && measureSurface(), { flush: 'post' })

// The panel's Teleport and Transition wait for the first open; closed, it skips them.
let everShown = false
const panelMounted = computed(() => (everShown ||= open.value || props.forceMount))

// Same shared-layer-stack stacking Dialog uses (see Dialog.vue's rootStyle.zIndex) - deliberately --ui-z-dialog, not --ui-z-popover, so both families compare on one shared axis.
const zIndex = computed(() => `calc(var(--ui-z-dialog, 50) + ${Math.max(0, layerIndex())})`)

// v-scroll-mask on body (not panel) — panel's solid surface must sit behind fade.
const bodyStyle = computed(() =>
  maxHeight.value != null ? { maxHeight: `${maxHeight.value}px`, overflowY: 'auto' as const } : {},
)

const positionerPart = computed(() =>
  resolveUiPart(cx, themedUi()?.positioner, 'ui-popover-positioner'),
)
const panelPart = computed(() => resolveUiPart(cx, themedUi()?.panel, 'ui-popover-panel'))
const bodyPart = computed(() => {
  const part = resolveUiPart(cx, themedUi()?.body, 'ui-popover-body')
  return { class: part.class, style: part.style ? [bodyStyle.value, part.style] : bodyStyle.value }
})

// Resolved placement (post-flip), not raw side/align props.
const resolvedSide = computed(() => placement.value.split('-')[0] as PopoverSide)
const resolvedAlign = computed<PopoverAlign>(() => {
  const align = placement.value.split('-')[1]
  return align === 'start' || align === 'end' ? align : 'center'
})

// Expose placement/positionerStyle reactively for anchored companion visuals (arrows, connectors).
defineExpose({
  /** Panel element (`null` while closed). */
  panelEl,
  /** `'entering' | 'entered' | 'leaving' | 'left'`. */
  phase,
  /** Positioning wrapper around the panel (`null` while closed). */
  positionerEl,
  /** Resolved placement after flipping, e.g. `'bottom-start'`. */
  placement,
  /** Computed position styles applied to the positioner. */
  positionerStyle,
  /** `true` while a `beforeClose` close is pending. */
  isClosing,
  /** Closes the panel, running `@open-change` and `beforeClose` first. */
  close,
  /** Cancels a close pending in `beforeClose` and keeps the panel open. */
  cancelClose,
})
</script>
