<template>
  <Teleport to="body">
    <BaseTransition v-bind="transitionProps({ name: 'ui-tooltip' }, tooltipTransition)">
      <div
        v-if="forceMount || open"
        v-show="open"
        ref="positioner"
        :class="uiParts.positioner.class"
        :style="[positionerStyle, uiParts.positioner.style]"
        :data-ui-theme="themeScope"
        :data-state="isClosing ? 'closing' : 'open'"
        :data-side="resolvedSide"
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
          v-bind="$attrs"
        >
          <span class="ui-tooltip-content">
            <slot :content="content" :side="resolvedSide" :keys="keys"
              ><component
                :is="content"
                v-if="typeof content !== 'string'"
                v-bind="contentProps"
              /><template v-else>{{ content }}</template
              ><span v-if="keys.length" class="ui-tooltip-keys"
                ><Kbd v-for="key in keys" :key="key">{{ key }}</Kbd></span
              ></slot
            >
          </span>
        </div>
      </div>
    </BaseTransition>
  </Teleport>
</template>

<script lang="ts">
import type { Side } from '@floating-ui/dom'
import type { UiPartValue } from '../../classes'

export interface TooltipHostProps {
  /** Default side for targets whose `v-tooltip` value doesn't set one. @default 'top' */
  side?: Side
  /** Delay before a cold open, in milliseconds. Warm-group opens are instant. @default 400 */
  openDelay?: number
  /** Grace period after the pointer leaves, in milliseconds, so it can move onto the tooltip. @default 100 */
  closeDelay?: number
  /**
   * The `beforeClose` for every `v-tooltip` target; set `v-tooltip="{ beforeClose }"` to override one.
   * Return `true` to close the tooltip, `false` to keep it open, or a promise of either. The
   * tooltip stays open while the promise is pending.
   */
  beforeClose?: BeforeClose<TooltipCloseReason>
  /** Global default for every `v-tooltip` target; override it per target with `v-tooltip="{ forceMount }"`. @default false */
  forceMount?: boolean
  /**
   * How every `v-tooltip` moves, like Tooltip's `motion`: `false` shows and hides them at once, an
   * object moves them your way. Warm opens stay instant either way.
   */
  motion?: TooltipMotion
  /** Class and style overrides for each part. Set `--ui-tooltip-bg` and `--ui-tooltip-color` on `panel` to recolour it. */
  ui?: Partial<{ positioner: UiPartValue; panel: UiPartValue }>
}
</script>

<!-- Singleton behind v-tooltip; document delegation to every target -->
<script setup lang="ts">
import type { ElementAttrs } from '../../attrs'
import { useTooltipMotion } from '../../composables/useTooltipMotion'
import type { TooltipCloseReason } from '../../composables/useTooltip'
import type { BeforeClose, TooltipMotion } from '../../motion/types'
import '../shared/tooltip.css'
import '../shared/tokens.css'
import '../../motion/timing.css'
import {
  BaseTransition,
  computed,
  inject,
  onBeforeUnmount,
  onMounted,
  shallowRef,
  useId,
  useTemplateRef,
  watch,
} from 'vue'
import { transitionProps } from '../../motion/transitionProps'
import type { Component } from 'vue'
import { useListeners } from '../../composables/listen'
import { ssrDocument } from '../../ssr'
import { repeatsName, setDescribedBy, useTooltipCore } from '../../composables/useTooltip'
import { TOOLTIP_ATTR, tooltipTargetListeners, tooltipTargets } from '../../directives/vTooltip'
import { rowOnKey } from '../../composables/useFocusVisible'
import Kbd from '../Kbd/Kbd.vue'
import type { TooltipDirectiveOptions } from '../../directives/vTooltip'
import { useClassMerge, resolveUiPart } from '../../classes'
import { themeScopeKey, useThemedUi } from '../../theme'
import {
  elementScopeIds,
  stampScope,
  unstampScope,
  useOwnerScope,
} from '../../composables/ownerScope'

defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<TooltipHostProps & /* @vue-ignore */ ElementAttrs>(), {
  motion: undefined,
})

defineSlots<{
  /** Custom tooltip body; defaults to the text `content`, then the `keys` as `Kbd`s. */
  default(props: { content: string | Component; side: Side; keys: string[] }): unknown
}>()

const currentEl = shallowRef<HTMLElement | null>(null)
const config = shallowRef<TooltipDirectiveOptions | null>(null)
const open = shallowRef(false)

const positionerEl = useTemplateRef<HTMLElement>('positioner')
const panelEl = useTemplateRef<HTMLElement>('panel')

const core = useTooltipCore(open, {
  triggerEl: currentEl,
  positionerEl,
  side: () => config.value?.side ?? props.side ?? 'top',
  align: () => config.value?.align ?? 'center',
  // 8 is the core's own default gap.
  sideOffset: () => {
    const offset = config.value?.sideOffset
    return (typeof offset === 'function' ? offset() : offset) ?? 8
  },
  openDelay: () => config.value?.openDelay ?? props.openDelay ?? 400,
  closeDelay: () => config.value?.closeDelay ?? props.closeDelay ?? 100,
  beforeClose: () => config.value?.beforeClose ?? props.beforeClose,
  follow: () => config.value?.follow ?? false,
  held: () => held,
})
const {
  positionerStyle,
  panelStyle,
  placement,
  transformOrigin,
  isClosing,
  instant,
  traveling,
  morphing,
} = core

const content = computed(() => config.value?.content ?? '')
const contentProps = computed(() => config.value?.props ?? {})
const keys = computed(() => config.value?.keys ?? [])
// Per-target override with host default (like side/openDelay/closeDelay).
const forceMount = computed(() => config.value?.forceMount ?? props.forceMount ?? false)
const tooltipTransition = useTooltipMotion({
  name: 'TooltipHost',
  motion: () => props.motion,
  positioner: () => positionerEl.value,
  panel: () => panelEl.value,
  trigger: () => currentEl.value,
  instant: () => instant.value,
  placed: () => positionerStyle.value.visibility === 'visible',
})

// On a row the arrow keys reached while its field keeps the focus: it stays through the list's own
// scrolling, until another key or a real move of the pointer.
let held = false
function hold(row: HTMLElement | null) {
  const target = row?.hasAttribute(TOOLTIP_ATTR) ? row : null
  if (held && target === currentEl.value) return
  if (held) core.pointerLeave()
  held = !!target
  if (!target) return
  adopt(target)
  core.pointerEnter()
}

function findTarget(node: EventTarget | null): HTMLElement | null {
  if (!(node instanceof Element)) return null
  return node.closest<HTMLElement>(`[${TOOLTIP_ATTR}]`)
}

// The keyboard lands on the control, so a hint on what's inside it (a button's icon) shows then too.
const CONTROL = 'button, a[href], [role="menuitem"]'
function focusTarget(node: EventTarget | null): HTMLElement | null {
  const own = findTarget(node)
  if (own || !(node instanceof Element) || !node.matches(CONTROL)) return own
  return node.querySelector<HTMLElement>(`[${TOOLTIP_ATTR}]`)
}

function adopt(target: HTMLElement) {
  if (currentEl.value === target) return
  if (open.value) core.beginTravel()
  currentEl.value = target
  config.value = tooltipTargets.get(target) ?? null
}

// Only the current target matters, so one listener covers every target.
function onTargetChange(target: HTMLElement) {
  if (target !== currentEl.value) return
  config.value = tooltipTargets.get(target) ?? null
  if (!config.value) core.hide()
}
onMounted(() => tooltipTargetListeners.add(onTargetChange))
onBeforeUnmount(() => tooltipTargetListeners.delete(onTargetChange))

// pointerover/out bubble (enter/leave don't) — that's what makes delegation work.
useListeners(ssrDocument, {
  pointerover: (event: PointerEvent) => {
    const target = findTarget(event.target)
    // A row that scrolled under a resting pointer doesn't take it from the keyboard's.
    if (!target || held) return
    adopt(target)
    core.pointerEnter(event)
  },
  pointerout: (event: PointerEvent) => {
    const target = findTarget(event.target)
    if (!target || target !== currentEl.value) return
    const next = event.relatedTarget
    if (next instanceof Node && (target.contains(next) || positionerEl.value?.contains(next)))
      return
    core.pointerLeave(event)
  },
  keydown: [(event: KeyboardEvent) => rowOnKey(event, hold), true],
  pointermove: () => held && hold(null),
  focusin: (event: FocusEvent) => {
    const target = focusTarget(event.target)
    if (!target) return
    adopt(target)
    core.focusEnter()
  },
  focusout: (event: FocusEvent) => {
    const target = focusTarget(event.target)
    if (target && target === currentEl.value) core.focusLeave(event)
  },
  pointerdown: [
    (event: PointerEvent) => {
      const target = findTarget(event.target)
      if (target && target === currentEl.value) core.press(event)
    },
    true,
  ],
})

const tooltipId = useId()

// Inside a control, the control is what's read out.
const described = (el: HTMLElement) => el.closest<HTMLElement>(CONTROL) ?? el

// A hint that only repeats the target's name isn't added as its description.
watch(
  [open, currentEl, content] as const,
  ([isOpen, el], previous) => {
    const previousEl = previous?.[1]
    if (previousEl && previousEl !== el) setDescribedBy(described(previousEl), tooltipId, false)
    if (el)
      setDescribedBy(described(el), tooltipId, isOpen && !repeatsName(described(el), panelEl.value))
  },
  { flush: 'post' },
)

const cx = useClassMerge()
const hostUi = useThemedUi(
  (theme) => theme.tooltip,
  () => props.ui,
)
// The target's own `ui` replaces the host's for each part it names, as a local `ui` replaces a theme's.
const themedUi = () => {
  const own = config.value?.ui
  return own ? { ...hostUi(), ...own } : hostUi()
}
const themeScope = inject(themeScopeKey, undefined)
// Scoped CSS from the host's owner, and from the shown target's template (its `v-tooltip` ui).
const ownerScope = useOwnerScope(
  () => positionerEl.value,
  () => panelEl.value,
)
let targetScope: readonly string[] = []
watch(
  [currentEl, positionerEl, panelEl],
  ([target, ...els]) => {
    const next = target ? elementScopeIds(target) : []
    const keep = [...ownerScope(), ...next]
    for (const el of els) {
      if (!el) continue
      unstampScope(el, targetScope, keep)
      stampScope(el, next)
    }
    targetScope = next
  },
  { flush: 'sync' },
)

// Parts that follow only the theme and `ui`, resolved in one pass.
const uiParts = computed(() => {
  const ui = themedUi()
  return {
    positioner: resolveUiPart(cx, ui?.positioner, 'ui-tooltip-positioner'),
    panel: resolveUiPart(cx, ui?.panel, 'ui-tooltip-panel'),
  }
})
const resolvedSide = computed(() => placement.value.split('-')[0] as Side)

defineExpose({
  /** Panel element (`null` while closed). */
  panelEl,
  /** Positioning wrapper around the panel (`null` while closed). */
  positionerEl,
  /** The `v-tooltip` target the tooltip is attached to. */
  currentEl,
})
</script>
