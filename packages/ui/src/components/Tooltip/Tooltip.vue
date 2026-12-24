<template>
  <slot v-if="$slots.trigger" name="trigger" v-bind="triggerProps" />
  <!-- The panel sets up on the first hover, focus or press: closed, a Tooltip costs its trigger. -->
  <TooltipPanel
    v-if="mounted"
    ref="panel"
    v-bind="{ ...$attrs, ...panelProps }"
    :model="model"
    :trigger-el="triggerAnchor"
    @open-change="
      (value: boolean, details: TooltipOpenChangeDetails) => emit('open-change', value, details)
    "
  >
    <template #default="slotProps"><slot v-bind="slotProps" /></template>
  </TooltipPanel>
</template>

<script lang="ts">
// Import then export: the Vapor generator rewrites import paths, not export-from ones.
import type { TooltipAlign, TooltipProps, TooltipSide } from './tooltipTypes'
export type { TooltipAlign, TooltipProps, TooltipSide }
</script>

<script setup lang="ts">
import type { ElementAttrs } from '../../attrs'
import { useModelProp } from '../../composables/useModelProp'
import { computed, nextTick, onScopeDispose, shallowRef, useTemplateRef, watch } from 'vue'
import type { ComponentPublicInstance } from 'vue'
import type { Placement } from '@floating-ui/dom'
import TooltipPanel from './TooltipPanel.vue'
import type { TooltipOpenChangeDetails } from '../../composables/useTooltip'
import { elementOf, withoutModel } from '../../composables/dom'
import { useOwnerScope } from '../../composables/ownerScope'
import { HIDDEN_STYLE, isVirtualElement } from '../../composables/useFloatingPosition'

defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<
    TooltipProps & {
      /** Whether the tooltip is open. @default false */
      open?: boolean
      /** Read to tell a `v-model:open` from a starting value. */
      'onUpdate:open'?: (value: boolean) => void
    } & /* @vue-ignore */ ElementAttrs
  >(),
  {
    open: undefined,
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
const open = useModelProp<boolean>(
  props,
  'open',
  (value) => emit('update:open', value),
  () => false,
)

const emit = defineEmits<{
  /** Fires when a close is requested; call `details.cancel()` to keep the tooltip open. */
  'open-change': [value: boolean, details: TooltipOpenChangeDetails]
  /** Fires when `open` changes (`v-model:open`). */
  'update:open': [value: boolean]
}>()

defineSlots<{
  /** Tooltip content; receives `open` and `isClosing`. */
  default(props: { open: boolean; isClosing: boolean }): unknown
  /** Trigger markup; bind `:ref="setTriggerEl"` to the triggering element. */
  trigger(props: {
    open: boolean
    setTriggerEl: (el: Element | ComponentPublicInstance<any> | null) => void
  }): unknown
}>()

// Vapor's v-if fragment hides the panel from this component: hand the owner's scoped-CSS ids down.
useOwnerScope()

// The ref itself, not its value: the panel's writes to it read back at once.
const model = { open }
const panelProps = computed(() => withoutModel(props))
type Panel = InstanceType<typeof TooltipPanel>
const panel = useTemplateRef<Panel>('panel')

const slotTriggerEl = shallowRef<Element | ComponentPublicInstance<any> | null>(null)
function setTriggerEl(el: Element | ComponentPublicInstance<any> | null) {
  slotTriggerEl.value = el
}
// A getter: a trigger that doesn't read `open` doesn't re-render this on every open.
const triggerProps = {
  get open() {
    return open.value
  },
  setTriggerEl,
}
const triggerElRef = computed<HTMLElement | null>(() =>
  props.triggerEl !== undefined
    ? isVirtualElement(props.triggerEl)
      ? null
      : elementOf(props.triggerEl, 'Tooltip triggerEl')
    : elementOf(slotTriggerEl.value, 'Tooltip setTriggerEl'),
)
// What the panel opens at: the trigger, or the rect you passed.
const triggerAnchor = computed(() =>
  isVirtualElement(props.triggerEl) ? props.triggerEl : triggerElRef.value,
)

let everOpened = false
const warmed = shallowRef(false)
const mounted = computed(() => (everOpened ||= open.value || props.forceMount || warmed.value))

// Until the panel sets up, the trigger's events wait here, then replay into it in order. These
// three set it up; the rest are what its own listeners hear, kept once one of those has come.
const WARMS = new Set(['pointerenter', 'focusin', 'pointerdown'])
const HEARD = [...WARMS, 'pointerleave', 'focusout', 'pointermove', 'pointerup', 'pointercancel']
let pending: Event[] = []
let bound: HTMLElement | null = null
const onTriggerEvent = (event: Event) => {
  if (!warmed.value && !WARMS.has(event.type)) return
  pending.push(event)
  warmed.value = true
}
const bind = (el: HTMLElement | null) => {
  for (const type of HEARD) bound?.removeEventListener(type, onTriggerEvent)
  bound = el
  for (const type of HEARD) bound?.addEventListener(type, onTriggerEvent)
}
// One watcher: the trigger is followed until the panel is ready, then its events replay into it.
watch(
  [panel, triggerElRef] as const,
  ([ready, el], [, before]) => {
    bind(ready ? null : el)
    // A `triggerEl` that arrives under the pointer missed its own enter, as in Popover.
    if (el !== before && props.triggerEl !== undefined && el?.matches(':hover')) {
      const enter = new PointerEvent('pointerenter')
      if (ready) void nextTick(() => panel.value?.replay(enter))
      else onTriggerEvent(enter)
    }
    if (!ready) return
    const events = pending
    pending = []
    for (const event of events) ready.replay(event)
  },
  { immediate: true, flush: 'sync' },
)
onScopeDispose(() => bind(null))

defineExpose({
  /** Panel element (`null` while closed). */
  get panelEl(): HTMLElement | null {
    return panel.value?.panelEl ?? null
  },
  /** Positioning wrapper around the panel (`null` while closed). */
  get positionerEl(): HTMLElement | null {
    return panel.value?.positionerEl ?? null
  },
  /** Resolved placement after flipping, e.g. `'top'` or `'bottom-start'`. */
  get placement(): Placement {
    return panel.value?.placement ?? props.side
  },
  /** Computed position styles applied to the positioner. */
  get positionerStyle(): Record<string, string> {
    return panel.value?.positionerStyle ?? HIDDEN_STYLE
  },
  /** `true` while a `beforeClose` close is pending. */
  get isClosing(): boolean {
    return panel.value?.isClosing ?? false
  },
  /** Opens the tooltip immediately, skipping `openDelay`; revives it if it's mid-close. */
  show(): void {
    if (panel.value) return panel.value.show()
    warmed.value = true
    void nextTick(() => panel.value?.show())
  },
  /** Closes the tooltip, running `@open-change` and `beforeClose` first. */
  hide: (): void => panel.value?.hide(),
  /** Cancels a close pending in `beforeClose` and keeps the tooltip open. */
  cancelClose: (): void => panel.value?.cancelClose(),
})
</script>
