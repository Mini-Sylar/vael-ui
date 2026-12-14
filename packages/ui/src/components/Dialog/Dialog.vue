<template>
  <!-- The dialog's body sets up on its first open: closed, a Dialog costs a component, not a dialog. -->
  <DialogPanel
    v-if="mounted"
    ref="panel"
    v-bind="{ ...$attrs, ...forwardedProps(props) }"
    v-model:open="open"
    v-model:maximized="maximized"
    @open-change="
      (value: boolean, details: DialogOpenChangeDetails) => emit('open-change', value, details)
    "
    @after-enter="emit('after-enter')"
    @after-leave="emit('after-leave')"
  >
    <template v-if="$slots.header" #header="slotProps"
      ><slot name="header" v-bind="slotProps"
    /></template>
    <template v-if="$slots.title" #title><slot name="title" /></template>
    <template v-if="$slots.default" #default="slotProps"><slot v-bind="slotProps" /></template>
    <template v-if="$slots.footer" #footer="slotProps"
      ><slot name="footer" v-bind="slotProps"
    /></template>
  </DialogPanel>
</template>

<script lang="ts">
// Import then export: the Vapor generator rewrites import paths, not export-from ones.
import { edgePanelKey } from './dialogTypes'
import type { DialogExposed, DialogPosition, DialogProps, DialogSize } from './dialogTypes'
export { edgePanelKey }
export type { DialogExposed, DialogPosition, DialogProps, DialogSize }
</script>

<script setup lang="ts" generic="N extends string = string">
import type { ElementAttrs } from '../../attrs'
import { forwardedProps, useModelProp } from '../../composables/useModelProp'
import { computed, onBeforeUnmount, onMounted, shallowRef, useTemplateRef } from 'vue'
import DialogPanel from './DialogPanel.vue'
import { useOwnerScope } from '../../composables/ownerScope'
import type { DialogOpenChangeDetails } from '../../composables/useDialog'
import type { DialogMotion, MotionPhase, MotionRef } from '../../motion/types'

defineOptions({ inheritAttrs: false })

// Vapor's v-if fragment hides the panel as this root: hand the owner's scoped-CSS ids down.
useOwnerScope()

const props = withDefaults(
  defineProps<
    Omit<DialogProps, 'motion'> & {
      /**
       * How it moves: `false` for instantly, `{ spring }` to retime the built-in motion, states by part
       * (`initial: { panel: { … } }`), your `targets`, or `enter`/`leave` hooks for a library.
       * Unset, it follows the nearest ConfigProvider's style.
       */
      motion?: DialogMotion<N>
    } & {
      /** Whether the dialog is open. @default false */
      open?: boolean
      /** Read to tell a `v-model:open` from a starting value. */
      'onUpdate:open'?: (value: boolean) => void
      /**
       * Whether the panel fills the viewport. The built-in toggle manages it unless you bind `v-model:maximized`.
       * @default false
       */
      maximized?: boolean
      /** Read to tell a `v-model:maximized` from a starting value. */
      'onUpdate:maximized'?: (value: boolean) => void
    } & /* @vue-ignore */ ElementAttrs<'role' | 'size' | 'title'>
  >(),
  {
    open: undefined,
    maximized: undefined,
    // Unset means "follow the app"; without this Vue would read a missing boolean prop as false.
    motion: undefined,
    size: 'md',
    position: 'center',
    origin: 'center',
    role: 'dialog',
    showClose: true,
    modal: true,
    flush: false,
    closeOnEsc: true,
    closeOnOverlay: true,
    closeOnHistoryBack: false,
    forceMount: false,
    scrollFade: true,
    maximizable: false,
  },
)
const open = useModelProp<boolean>(
  props,
  'open',
  (value) => emit('update:open', value),
  () => false,
)
const maximized = useModelProp<boolean>(
  props,
  'maximized',
  (value) => emit('update:maximized', value),
  () => false,
)

const emit = defineEmits<{
  /** Fires when a close is requested; call `details.cancel()` to keep the dialog open. */
  'open-change': [value: boolean, details: DialogOpenChangeDetails]
  /** Fires once it has finished opening. */
  'after-enter': []
  /** Fires once it has finished closing. */
  'after-leave': []
  /** Fires when `open` changes (`v-model:open`). */
  'update:open': [value: boolean]
  /** Fires when `maximized` changes (`v-model:maximized`). */
  'update:maximized': [value: boolean]
}>()

defineSlots<{
  /** Body content; receives `close`, `open`, `isClosing`, `cancelClose`, `panelEl`, `target` and `phase`. */
  default(props: {
    close: () => void
    open: boolean
    isClosing: boolean
    cancelClose: () => void
    panelEl: HTMLElement | null
    /** Marks an element to animate under one of your `motion.targets` names: `:ref="target('rows')"`. */
    target: (name: N) => MotionRef
    phase: MotionPhase
  }): unknown
  /** Replaces the default title/description header. */
  header(props: { close: () => void }): unknown
  /** The title's content, inside its heading: a long name with `v-truncate` on it, an icon. */
  title(): unknown
  /** Action row at the end of the panel. */
  footer(props: { close: () => void }): unknown
}>()

// Mounted from the first open (or at once with `forceMount`), then kept, as its panel always was.
let everOpened = false
// Set up, still closed, in idle time after mount: the page loads without it, the first open doesn't wait.
const warmed = shallowRef(false)
let idleId: number | undefined
onMounted(() => {
  const idle = window.requestIdleCallback ?? ((run: () => void) => setTimeout(run, 200))
  idleId = idle(() => (warmed.value = true)) as number
})
onBeforeUnmount(() => {
  if (idleId !== undefined) (window.cancelIdleCallback ?? clearTimeout)(idleId)
})
const mounted = computed(() => (everOpened ||= open.value || props.forceMount || warmed.value))
const panel = useTemplateRef<DialogExposed>('panel')

defineExpose({
  /** Panel element (`null` while closed). */
  get panelEl(): HTMLElement | null {
    return panel.value?.panelEl ?? null
  },
  /** `'entering' | 'entered' | 'leaving' | 'left'`. */
  get phase(): MotionPhase {
    return panel.value?.phase ?? 'left'
  },
  /**
   * Backdrop element. `null` while closed or when `modal` is `false`.
   */
  get overlayEl(): HTMLElement | null {
    return panel.value?.overlayEl ?? null
  },
  /** `true` while a `beforeClose` close is pending. */
  get isClosing(): boolean {
    return panel.value?.isClosing ?? false
  },
  /** Closes the dialog, running `@open-change` and `beforeClose` first. */
  close: (): void => panel.value?.close(),
  /** Cancels a close pending in `beforeClose` and keeps the dialog open. */
  cancelClose: (): void => panel.value?.cancelClose(),
  /** Whether the panel is maximized. */
  get maximized(): boolean {
    return maximized.value
  },
})
</script>
