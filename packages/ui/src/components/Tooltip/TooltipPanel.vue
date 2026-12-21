<template>
  <Teleport :to="teleportTo">
    <BaseTransition
      v-bind="transitionProps({ name: 'ui-tooltip', appear: true }, tooltipTransition)"
    >
      <div
        v-if="forceMount || open"
        v-show="open"
        ref="positioner"
        :class="uiParts.positioner.class"
        :style="[positionerStyle, uiParts.positioner.style]"
        :data-ui-theme="themeScope"
        :data-state="isClosing ? 'closing' : 'open'"
        :data-side="resolvedSide"
        :data-align="resolvedAlign"
        :data-instant="instant || undefined"
        :data-traveling="traveling || undefined"
        :data-morphing="morphing || undefined"
      >
        <div
          :id="tooltipId"
          ref="panel"
          role="tooltip"
          :class="uiParts.panel.class"
          :style="[{ transformOrigin }, panelStyle, uiParts.panel.style]"
          v-bind="panelAttrs"
        >
          <span class="ui-tooltip-content">
            <slot :open="open" :isClosing="isClosing" />
          </span>
        </div>
      </div>
    </BaseTransition>
  </Teleport>
</template>

<script lang="ts">
import type { TooltipAlign, TooltipProps, TooltipSide } from './tooltipTypes'
</script>

<script setup lang="ts">
import '../shared/tooltip.css'
import '../shared/tokens.css'
import '../../motion/timing.css'
import { BaseTransition, computed, inject, useAttrs, useId, useTemplateRef, watch } from 'vue'
import { transitionProps } from '../../motion/transitionProps'
import { useAttrListeners } from '../../composables/forwardedListeners'
import { elementOf } from '../../composables/dom'
import { isVirtualElement } from '../../composables/useFloatingPosition'
import { repeatsName, setDescribedBy, useTooltip } from '../../composables/useTooltip'
import { useTooltipMotion } from '../../composables/useTooltipMotion'
import type { TooltipOpenChangeDetails } from '../../composables/useTooltip'
import type { Ref } from 'vue'
import { useClassMerge, resolveUiPart } from '../../classes'
import { themeScopeKey, useThemedUi } from '../../theme'
import { useOwnerScope } from '../../composables/ownerScope'

defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<
    TooltipProps & {
      /** The shell's own `open` ref: a write here reads back at once, as the core relies on. */
      model: { open: Ref<boolean> }
    }
  >(),
  {
    side: 'top',
    align: 'center',
    sideOffset: 8,
    alignOffset: 0,
    openDelay: 400,
    closeDelay: 100,
    interactive: true,
    closeOnEsc: true,
    forceMount: false,
    motion: undefined,
    teleportTo: 'body',
  },
)
const open = props.model.open

const emit = defineEmits<{
  /** Fires when a close is requested; call `details.cancel()` to keep the tooltip open. */
  'open-change': [value: boolean, details: TooltipOpenChangeDetails]
}>()

defineSlots<{
  /** Tooltip content; receives `open` and `isClosing`. */
  default(props: { open: boolean; isClosing: boolean }): unknown
}>()

// The shell resolves the trigger, from its slot or its prop.
const triggerElRef = computed<HTMLElement | null>(() =>
  isVirtualElement(props.triggerEl) ? null : (elementOf(props.triggerEl) ?? null),
)
const referenceRef = computed(() =>
  isVirtualElement(props.triggerEl) ? props.triggerEl : triggerElRef.value,
)

const positionerEl = useTemplateRef<HTMLElement>('positioner')
const panelEl = useTemplateRef<HTMLElement>('panel')
const attrs = useAttrs()
const panelAttrs = useAttrListeners(
  () => panelEl.value,
  () => attrs,
)
const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.tooltip,
  () => props.ui,
)
const themeScope = inject(themeScopeKey, undefined)
// A consumer's scoped CSS reaches the teleported panel.
useOwnerScope(
  () => positionerEl.value,
  () => panelEl.value,
)

const {
  positionerStyle,
  panelStyle,
  placement,
  transformOrigin,
  isClosing,
  instant,
  traveling,
  morphing,
  show,
  hide,
  cancelClose,
  replay,
} = useTooltip(open, {
  triggerEl: triggerElRef,
  referenceEl: referenceRef,
  positionerEl,
  side: () => props.side,
  align: () => props.align,
  sideOffset: () => props.sideOffset,
  alignOffset: () => props.alignOffset,
  follow: () => props.follow,
  openDelay: () => props.openDelay,
  closeDelay: () => props.closeDelay,
  interactive: () => props.interactive,
  closeOnEsc: () => props.closeOnEsc,
  beforeClose: () => props.beforeClose,
  onOpenChange: (value, details) => emit('open-change', value, details),
})

const tooltipId = useId()

const tooltipTransition = useTooltipMotion({
  name: 'Tooltip',
  motion: () => props.motion,
  positioner: () => positionerEl.value,
  panel: () => panelEl.value,
  trigger: () => triggerElRef.value,
  instant: () => instant.value,
  placed: () => positionerStyle.value.visibility === 'visible',
})

// A content resize while open morphs the box from the old size, inside useTooltip.

// Set aria-describedby only while visible, and not when the hint only repeats the trigger's name.
watch(
  [open, triggerElRef] as const,
  ([isOpen, el], previous) => {
    const previousEl = previous?.[1]
    if (previousEl && previousEl !== el) setDescribedBy(previousEl, tooltipId, false)
    if (el) setDescribedBy(el, tooltipId, isOpen && !repeatsName(el, panelEl.value))
  },
  { flush: 'post' },
)

// Parts that follow only the theme and `ui`, resolved in one pass.
const uiParts = computed(() => {
  const ui = themedUi()
  return {
    positioner: resolveUiPart(cx, ui?.positioner, 'ui-tooltip-positioner'),
    panel: resolveUiPart(cx, ui?.panel, 'ui-tooltip-panel'),
  }
})

// Resolved placement (post-flip), not raw side/align props.
const resolvedSide = computed(() => placement.value.split('-')[0] as TooltipSide)
const resolvedAlign = computed<TooltipAlign>(() => {
  const align = placement.value.split('-')[1]
  return align === 'start' || align === 'end' ? align : 'center'
})

defineExpose({
  /** Panel element (`null` while closed). */
  panelEl,
  /** Positioning wrapper around the panel (`null` while closed). */
  positionerEl,
  /** Resolved placement after flipping, e.g. `'top'` or `'bottom-start'`. */
  placement,
  /** Computed position styles applied to the positioner. */
  positionerStyle,
  /** `true` while a `beforeClose` close is pending. */
  isClosing,
  /** Opens the tooltip immediately, skipping `openDelay`; revives it if it's mid-close. */
  show,
  /** Closes the tooltip, running `@open-change` and `beforeClose` first. */
  hide,
  /** Cancels a close pending in `beforeClose` and keeps the tooltip open. */
  cancelClose,
  /** The shell's trigger events from before this panel set up, replayed in order. */
  replay,
})
</script>
