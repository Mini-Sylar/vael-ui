<template>
  <Teleport v-if="panelMounted" :to="teleportTarget">
    <BaseTransition
      v-bind="
        transitionProps({ name: 'ui-popover', appear: true }, motionHooks, {
          css: motionTransition.css !== false,
        })
      "
    >
      <div
        v-if="forceMount || open"
        v-show="open"
        ref="positioner"
        :class="uiParts.positioner.class"
        @pointerenter="onHover"
        @pointerleave="onHover"
        @focusout="onHover"
        :style="[positionerStyle, { zIndex }, uiParts.positioner.style]"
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
          :class="uiParts.panel.class"
          :style="[{ transformOrigin }, panelWidthStyle(props.panelWidth), uiParts.panel.style]"
          :data-state="open ? 'open' : 'closed'"
          v-bind="panelBindings"
        >
          <div :class="bodyPart.class" :style="bodyPart.style" v-scroll-mask="scrollFade">
            <!-- `swap`: one keyed root inside; the old view leaves as the new one comes in. -->
            <BaseTransition
              v-if="motion.resolved.value.swap"
              v-bind="
                transitionProps({
                  css: false,
                  mode: motion.resolved.value.swap === 'wait' ? 'out-in' : undefined,
                  onEnter: motion.swap.onEnter,
                  onLeave: motion.swap.onLeave,
                })
              "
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
            </BaseTransition>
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
    </BaseTransition>
  </Teleport>
</template>

<script setup lang="ts" generic="N extends string = string">
import './Popover.css'
import '../shared/tokens.css'
import '../../motion/timing.css'
import {
  BaseTransition,
  computed,
  getCurrentScope,
  inject,
  useAttrs,
  useTemplateRef,
  watch,
} from 'vue'
import { anchorGlideKey } from '../../composables/anchorGlideKey'
import { isVirtualElement } from '../../composables/useFloatingPosition'
import { transitionProps } from '../../motion/transitionProps'
import { useAttrListeners } from '../../composables/forwardedListeners'
import type { Ref, StyleValue } from 'vue'
import { usePopover } from '../../composables/usePopover'
import type { PopoverOpenChangeDetails } from '../../composables/usePopover'
import { useClassMerge, resolveUiPart } from '../../classes'
import { themeScopeKey, useThemedUi } from '../../theme'
import { useOwnerScope } from '../../composables/ownerScope'
import { panelWidthStyle } from '../../composables/panelWidth'
import type { PopoverAlign, PopoverProps, PopoverSide } from './popoverTypes'
import { vScrollMask } from '../../directives/vScrollMask'
import { useComponentMotion } from '../../motion/useComponentMotion'
import { loadAnchorGlide, loadSurface } from '../../composables/lazyParts'
import { whenPlaced } from '../../composables/useSelectPanelMotion'
import type { MotionPhase, MotionRef, PopoverMotion } from '../../motion/types'

defineOptions({ inheritAttrs: false })

interface PopoverPanelProps extends Omit<PopoverProps, 'motion'> {
  motion?: PopoverMotion<N>
  /** The element the panel anchors to, resolved by Popover.vue. */
  anchor: HTMLElement | null
  panelId: string
  triggerId?: string
  scopeEl?: HTMLElement | null
  hoverHandler?: (event: Event) => void
  /** Popover.vue's own open ref, so an open re-renders the panel and not Popover.vue too. */
  model: { open: Ref<boolean> }
}

const props = withDefaults(defineProps<PopoverPanelProps>(), {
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
})
const open = props.model.open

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
}>()

// The trigger lives in Popover.vue; the panel anchors to what it resolves.
const triggerElRef = computed(() => props.anchor)
const onHover = (event: Event) => props.hoverHandler?.(event)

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
  // transform-origin, on the enter tokens.
  defaults: () => ({ panel: { opacity: 0, scale: '0.97' } }),
  exitDefaults: () => ({ panel: { opacity: 0, scale: '0.99' } }),
  timing: () => ({ duration: 'var(--ui-duration-enter)', easing: 'var(--ui-ease-out)' }),
  owns: () => true,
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
const panelId = props.panelId
// A non-modal dialog by default (APG), named by the trigger; your attrs win. One cached object.
const panelBindings = computed(() => {
  const own = panelAttrs.value
  const named = 'aria-label' in own || 'aria-labelledby' in own
  return {
    ...('role' in own ? undefined : { role: 'dialog', 'aria-modal': 'false' as const }),
    'aria-labelledby': named ? undefined : props.triggerId,
    ...own,
  }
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

// Resolved, and made a positioning context, by Popover.vue at mount.
const container = computed(() => props.scopeEl ?? null)
// teleportTo has no default of its own, so an explicit teleportTo="body" is still
// distinguishable from never setting it, and can win over container either way.
// An anchor element changing while it shows: it travels there.
const glideContext = inject(anchorGlideKey, null)
const glideScope = getCurrentScope()!
if (typeof window !== 'undefined')
  void loadAnchorGlide().then(
    ({ useAnchorGlide }) =>
      glideScope.active &&
      glideScope.run(() =>
        useAnchorGlide({
          context: glideContext,
          positioner: () => positionerEl.value,
          anchor: () => triggerElRef.value,
          open: () => open.value,
          off: () => motion.resolved.value.off,
          motion: () => props.motion,
          bounds: () => container.value,
          swaps: () => !!motion.resolved.value.swap,
        }),
      ),
  )
const teleportTarget = computed<string | HTMLElement>(
  () => props.teleportTo || container.value || 'body',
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
  // A rect you passed places it; there's no element to wire or return focus to.
  referenceEl: computed(() =>
    isVirtualElement(props.triggerEl) ? props.triggerEl : triggerElRef.value,
  ),
  positionerEl,
  side: () => props.side,
  align: () => props.align,
  sideOffset: () => props.sideOffset,
  alignOffset: () => props.alignOffset,
  matchReferenceWidth: () => props.panelWidth === 'trigger',
  closeOnEsc: () => props.closeOnEsc,
  closeOnOutside: () => props.closeOnOutside,
  closeOnHistoryBack: () => props.closeOnHistoryBack,
  beforeClose: () => props.beforeClose,
  onOpenChange: (value, details) => emit('open-change', value, details),
  scope: container,
})
// Moved while open (scroll, flip, shift): the shapes follow.
watch(positionerStyle, () => open.value && measureSurface(), { flush: 'post' })
// An `[autofocus]` control inside takes focus once the panel shows, as in a Dialog: hidden, it can't.
watch(
  () => open.value && positionerStyle.value.visibility === 'visible',
  (shown) => {
    const panel = panelEl.value
    const auto = shown && panel?.querySelector<HTMLElement>('[autofocus]')
    if (auto && !panel!.contains(document.activeElement)) auto.focus({ preventScroll: true })
  },
  { flush: 'post' },
)

// The panel's Teleport and Transition wait for the first open; closed, it skips them.
let everShown = false
const panelMounted = computed(() => (everShown ||= open.value || props.forceMount))

// Same shared-layer-stack stacking Dialog uses (see Dialog.vue's rootStyle.zIndex) - deliberately --ui-z-dialog, not --ui-z-popover, so both families compare on one shared axis.
const zIndex = computed(() => `calc(var(--ui-z-dialog, 50) + ${Math.max(0, layerIndex())})`)

// v-scroll-mask on body (not panel) — panel's solid surface must sit behind fade.
const bodyStyle = computed(() =>
  maxHeight.value != null ? { maxHeight: `${maxHeight.value}px`, overflowY: 'auto' as const } : {},
)

// Parts that follow only the theme and `ui`, resolved in one pass.
const uiParts = computed(() => {
  const ui = themedUi()
  return {
    positioner: resolveUiPart(cx, ui?.positioner, 'ui-popover-positioner'),
    panel: resolveUiPart(cx, ui?.panel, 'ui-popover-panel'),
  }
})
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
  /** @internal For Popover.vue's trigger. */
  requestClose,
})
</script>
