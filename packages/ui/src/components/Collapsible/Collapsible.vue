<template>
  <div
    ref="root"
    :class="rootPart.class"
    :style="rootPart.style"
    :data-state="open ? 'open' : 'closed'"
    v-bind="attrs"
  >
    <span
      v-if="$slots.trigger"
      ref="triggerWrapper"
      :class="uiParts.trigger.class"
      :style="uiParts.trigger.style"
      @click="onToggle"
    >
      <slot name="trigger" :open="open" />
    </span>
    <div
      ref="panel"
      :id="panelId"
      role="region"
      :class="uiParts.panel.class"
      :style="[collapseStyle, uiParts.panel.style]"
      :data-state="collapseState"
      :aria-hidden="collapseState === 'closed' && !findable ? 'true' : undefined"
      :inert="collapseState === 'closed' && !findable"
    >
      <div ref="body" :class="uiParts.body.class" :style="uiParts.body.style">
        <slot />
      </div>
    </div>
  </div>
</template>

<!-- Single disclosure with auto-wired trigger slot; imperative aria-expanded/aria-controls via watchEffect -->
<script setup lang="ts">
import type { ElementAttrs } from '../../attrs'
import { useModelProp } from '../../composables/useModelProp'
import './Collapsible.css'
import { withProviderDefaults } from '../../config'
import '../shared/tokens.css'
import '../../motion/timing.css'
import {
  computed,
  getCurrentInstance,
  nextTick,
  onMounted,
  onScopeDispose,
  onUpdated,
  shallowRef,
  useAttrs,
  useId,
  useTemplateRef,
  watch,
  watchEffect,
} from 'vue'
import { prefersReducedMotion } from '../../composables/dom'
import { runHook } from '../../motion/hook'
import { useCollapse } from '../../composables/useCollapse'
import { useClassMerge, resolveUiPart } from '../../classes'
import type { UiPartValue } from '../../classes'
import { useThemedUi } from '../../theme'
import { useStateMotion } from '../../motion/useStateMotion'
import type { CollapsibleMotion, CollapsiblePart } from '../../motion/types'

defineOptions({ inheritAttrs: false })

const attrs = useAttrs()

const rawProps = withDefaults(
  defineProps<
    {
      /** Blocks toggling and marks the trigger `aria-disabled`. @default false */
      disabled?: boolean
      /**
       * A toggle outside the Collapsible (a caret in a header row with other buttons): it gets
       * `aria-expanded` and `aria-controls`, and focus returns to it on close. Its click is yours:
       * toggle `v-model:open`. A raw element or a component that exposes `el`.
       */
      triggerEl?: HTMLElement | { el: HTMLElement | null } | null
      /**
       * How it moves: its appearance (`{ initial: { panel: { opacity: 0 } } }`) and its states
       * (`{ states: { open: { trigger: { opacity: 0.7 } } } }`). `false` skips the height transition;
       * use the exposed `panelEl` for your own. @default true
       */
      motion?: CollapsibleMotion
      /** Class and style overrides for each part. */
      ui?: Partial<{
        root: UiPartValue
        trigger: UiPartValue
        panel: UiPartValue
        body: UiPartValue
      }>
    } & {
      /** Whether the panel is open. @default false */
      open?: boolean
      /** Read to tell a `v-model:open` from a starting value. */
      'onUpdate:open'?: (value: boolean) => void
    } & /* @vue-ignore */ ElementAttrs<'disabled'>
  >(),
  { open: undefined, disabled: false, motion: undefined },
)
const emit = defineEmits<{
  /** Fires when `open` changes (`v-model:open`). */
  'update:open': [value: boolean]
}>()
const open = useModelProp<boolean>(
  rawProps,
  'open',
  (value) => emit('update:open', value),
  () => false,
)
const props = withProviderDefaults(rawProps, { motion: true })

defineSlots<{
  /** Toggle control: clicks toggle the panel, and its first button receives `aria-expanded` and `aria-controls`. */
  trigger(props: { open: boolean }): unknown
  /** Panel content. */
  default(): unknown
}>()

const TRIGGER = 'button, [role="button"], a[href]'
const outsideTrigger = () => {
  const ref = props.triggerEl
  return ref instanceof HTMLElement ? ref : (ref?.el ?? null)
}
const slotTrigger = () =>
  triggerWrapper.value?.querySelector<HTMLElement>(TRIGGER) ??
  (triggerWrapper.value?.firstElementChild as HTMLElement | null | undefined)
const wiredTrigger = () => outsideTrigger() ?? slotTrigger()

function onToggle(event: MouseEvent) {
  if (props.disabled) return
  // Another control in the trigger row (a "⋯" beside the title) does its own thing.
  const control = (event.target as Element).closest?.(`${TRIGGER}, input, select, textarea`)
  if (control && control !== slotTrigger() && triggerWrapper.value?.contains(control)) return
  open.value = !open.value
}

const panelId = useId()

const root = useTemplateRef<HTMLElement>('root')
const triggerWrapper = useTemplateRef<HTMLElement>('triggerWrapper')
const panel = useTemplateRef<HTMLElement>('panel')
const body = useTemplateRef<HTMLElement>('body')

// Your `enter` / `leave`: the panel shows at once and your hook animates it; closing waits for
// `leave` before the panel goes. `shown` is what the panel follows.
const hooks = () =>
  typeof props.motion === 'object' && (props.motion.enter || props.motion.leave)
    ? props.motion
    : undefined
const shown = shallowRef(open.value)
let running: AbortController | undefined
watch(
  open,
  async (now) => {
    running?.abort()
    const hook = hooks()?.[now ? 'enter' : 'leave']
    const reduced = prefersReducedMotion()
    if (!hook || (reduced && hooks()?.reducedMotion !== 'run')) return void (shown.value = now)
    const controller = (running = new AbortController())
    if (now) {
      shown.value = true
      await nextTick()
    }
    const els = { ...parts(), body: body.value! } as Record<CollapsiblePart | 'body', HTMLElement>
    await runHook(
      'Collapsible',
      now ? 'enter' : 'leave',
      () => hook(els, { signal: controller.signal, reducedMotion: reduced }),
      controller.signal,
      Object.values(els),
    )
    if (!now && !controller.signal.aborted) shown.value = false
  },
  { flush: 'sync' },
)

const {
  style: collapseStyle,
  state: collapseState,
  findable,
} = useCollapse(shown, {
  el: panel,
  // The browser's find opens it on a match.
  onFind: () => (open.value = true),
  motion: () => props.motion !== false && !hooks(),
  // Its own motion="false" hands the height over; a provider's just makes it instant.
  handOff: () => rawProps.motion === false,
  // After the render that shows the state: focus, and the open state's after-hooks.
  onState: (now, before) => {
    if (before === 'closed') {
      openedFrom = document.activeElement as HTMLElement | null
      void nextTick(focusAutofocus)
    } else if (now === 'closing' || (now === 'closed' && before !== 'closing')) returnFocus()
    if (now === 'open' || now === 'closed')
      void nextTick(() =>
        openHooks()?.[now === 'open' ? 'onAfterEnter' : 'onAfterLeave']?.(parts()),
      )
  },
})

// Closed with focus inside, focus goes to the trigger, else to what had it before it opened.
let openedFrom: HTMLElement | null = null
function returnFocus() {
  const active = document.activeElement
  if (active !== document.body && !panel.value?.contains(active)) return
  const to = wiredTrigger() ?? openedFrom
  openedFrom = null
  if (to?.isConnected && !panel.value?.contains(to)) to.focus({ preventScroll: true })
}

// Opened, an `[autofocus]` field inside takes focus, as in a Dialog, every time it opens.
function focusAutofocus() {
  const field = body.value?.querySelector<HTMLElement>('[autofocus]')
  if (field && !field.closest('[inert]')) field.focus({ preventScroll: true })
}

// The open state's `onAfterEnter` / `onAfterLeave` wait for the height to settle, so they run from
// the collapse; the state player gets the motion without them.
type OpenHooks = { onAfterEnter?: (parts: object) => void; onAfterLeave?: (parts: object) => void }
const openHooks = (): OpenHooks | undefined => {
  const motion = props.motion
  return typeof motion === 'object' ? (motion.states?.open as OpenHooks | undefined) : undefined
}
const withoutHooks = new WeakMap<object, unknown>()
const stateMotion = () => {
  const motion = props.motion
  const open = openHooks()
  if (!open || typeof motion !== 'object' || !(open.onAfterEnter || open.onAfterLeave))
    return motion
  let own = withoutHooks.get(motion)
  if (!own) {
    const { onAfterEnter: _, onAfterLeave: __, ...values } = open
    own = { ...motion, states: { ...motion.states, open: values } }
    withoutHooks.set(motion, own)
  }
  return own
}

const parts = useStateMotion({
  key: 'collapsible',
  mainPart: 'root',
  motion: stateMotion,
  parts: () => ({ root: root.value, trigger: triggerWrapper.value, panel: panel.value }),
  states: () => ({ open: open.value, disabled: props.disabled }),
})

// A trigger slot that swaps in a different element gets the same wiring, on the sync's own effect.
let observed: HTMLElement | null = null
let observer: MutationObserver | undefined
onScopeDispose(() => observer?.disconnect())

// Reach into slot's real focusable child to keep expanded state + panel association in sync
function syncTrigger() {
  const wrapper = triggerWrapper.value
  if (wrapper !== observed && typeof MutationObserver !== 'undefined') {
    observer?.disconnect()
    observed = wrapper
    if (wrapper)
      (observer ??= new MutationObserver(() => syncTrigger())).observe(wrapper, {
        childList: true,
        subtree: true,
      })
  }
  const trigger = wiredTrigger()
  if (!trigger) return
  if (!trigger.id) trigger.id = `${panelId}-trigger`
  // A trigger with text names the region; an icon's label is an action ("Expand"), not a name.
  if (trigger.textContent?.trim()) panel.value?.setAttribute('aria-labelledby', trigger.id)
  else panel.value?.removeAttribute('aria-labelledby')
  trigger.setAttribute('aria-expanded', String(open.value))
  trigger.setAttribute('aria-controls', panelId)
  if (props.disabled) trigger.setAttribute('aria-disabled', 'true')
  else trigger.removeAttribute('aria-disabled')
}
// The regular build syncs as it mounts and updates (it renders `open` and `disabled`); Vapor watches.
if (getCurrentInstance()) {
  onMounted(syncTrigger)
  onUpdated(syncTrigger)
} else watchEffect(syncTrigger)

const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.collapsible,
  () => props.ui,
)
const rootPart = computed(() =>
  resolveUiPart(
    cx,
    themedUi()?.root,
    'ui-collapsible',
    props.disabled && 'ui-collapsible--disabled',
  ),
)
// Parts that follow only the theme and `ui`, resolved in one pass.
const uiParts = computed(() => {
  const ui = themedUi()
  return {
    trigger: resolveUiPart(cx, ui?.trigger, 'ui-collapsible-trigger'),
    panel: resolveUiPart(cx, ui?.panel, 'ui-collapsible-panel'),
    body: resolveUiPart(cx, ui?.body, 'ui-collapsible-body'),
  }
})

defineExpose({
  /** Root element. */
  el: root,
  /** Panel element, always mounted. */
  panelEl: panel,
  /** Its elements by part name, for your own animation; a repeated part is an array. */
  get parts() {
    return parts()
  },
})
</script>
