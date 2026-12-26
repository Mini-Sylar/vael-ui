<template>
  <Dialog
    ref="dialog"
    v-model:open="open"
    v-model:maximized="maximized"
    :position="side"
    :size="size"
    :title="title"
    :description="description"
    :role="role"
    :initial-focus="initialFocus"
    :show-close="showClose"
    :modal="modal"
    :flush="flush"
    :maximizable="maximizable"
    :close-on-esc="closeOnEsc"
    :close-on-overlay="closeOnOverlay"
    :close-on-history-back="closeOnHistoryBack"
    :before-close="beforeClose"
    :force-mount="forceMount"
    :motion="drawerMotion"
    :teleport-to="teleportTo"
    :container="container"
    :scroll-target="scrollTarget"
    :scroll-fade="scrollFade"
    :ui="dialogUi"
    v-bind="$attrs"
    @open-change="(value, details) => emit('open-change', value, details)"
  >
    <template #default="slotProps"><slot v-bind="slotProps" /></template>
    <template v-if="$slots.header" #header="slotProps">
      <slot name="header" v-bind="slotProps" />
    </template>
    <template v-if="$slots.title" #title><slot name="title" /></template>
    <template v-if="$slots.footer" #footer="slotProps">
      <slot name="footer" v-bind="slotProps" />
    </template>
  </Dialog>
</template>

<script lang="ts">
import type { DialogProps } from '../Dialog/Dialog.vue'

/** A drawer always anchors to a viewport edge — `center` is Dialog's own territory. */
export type DrawerSide = 'left' | 'right' | 'top' | 'bottom'

export interface DrawerProps extends Omit<DialogProps, 'position'> {
  /** Which viewport edge the panel slides in from. @default 'right' */
  side?: DrawerSide
}
</script>

<!-- A thin, edge-only view of Dialog: same engine (useDialog, layer stack,
  focus trap, scroll lock), just a narrower API that can't be pointed at
  `position="center"` — that's a plain dialog, not a drawer. -->
<script setup lang="ts">
import type { ElementAttrs } from '../../attrs'
import { useModelProp } from '../../composables/useModelProp'
import { computed, provide, useTemplateRef } from 'vue'
import Dialog from '../Dialog/Dialog.vue'
import { edgePanelKey } from '../Dialog/dialogTypes'
import type { DialogOpenChangeDetails } from '../../composables/useDialog'
import { overStyleKey, useMotionStyle } from '../../motion/context'
import type { DialogMotion, MotionPhase, MotionRef } from '../../motion/types'
import { useOwnerScope } from '../../composables/ownerScope'
import { resolveUiPart, useClassMerge } from '../../classes'
import { useThemedUi } from '../../theme'

defineOptions({ inheritAttrs: false })

// Every side is an edge: top and bottom span theirs and slide in from it, as left and right do.
provide(edgePanelKey, true)

// Hands a consumer's scoped CSS on to the teleported panel inside.
useOwnerScope()

const props = withDefaults(
  defineProps<
    DrawerProps & {
      /** Whether the drawer is open. @default false */
      open?: boolean
      /** Read to tell a `v-model:open` from a starting value. */
      'onUpdate:open'?: (value: boolean) => void
      /**
       * Whether the panel fills the viewport. Dialog's built-in toggle manages it unless you bind it.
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
    side: 'right',
    size: 'md',
    role: 'dialog',
    showClose: true,
    modal: true,
    closeOnEsc: true,
    closeOnOverlay: true,
    closeOnHistoryBack: false,
    forceMount: false,
    scrollFade: true,
    motion: undefined,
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

const themedUi = useThemedUi(
  (theme) => theme.drawer,
  () => props.ui,
)
const cx = useClassMerge()
// Its own classes on Dialog's parts, so a theme's `drawer` reaches them and not a dialog's.
const dialogUi = computed(() => ({
  root: resolveUiPart(cx, themedUi()?.root, 'ui-drawer'),
  overlay: resolveUiPart(cx, themedUi()?.overlay, 'ui-drawer-overlay'),
  panel: resolveUiPart(cx, themedUi()?.panel, 'ui-drawer-panel'),
  header: resolveUiPart(cx, themedUi()?.header, 'ui-drawer-header'),
  title: resolveUiPart(cx, themedUi()?.title, 'ui-drawer-title'),
  description: resolveUiPart(cx, themedUi()?.description, 'ui-drawer-description'),
  body: resolveUiPart(cx, themedUi()?.body, 'ui-drawer-body'),
  footer: resolveUiPart(cx, themedUi()?.footer, 'ui-drawer-footer'),
  maximize: resolveUiPart(cx, themedUi()?.maximize, 'ui-drawer-maximize'),
  close: resolveUiPart(cx, themedUi()?.close, 'ui-drawer-close'),
}))

const emit = defineEmits<{
  /** Fires before the drawer closes, with the reason. Call `details.cancel()` to keep it open. */
  'open-change': [value: boolean, details: DialogOpenChangeDetails]
  /** Fires when `open` changes (`v-model:open`). */
  'update:open': [value: boolean]
  /** Fires when `maximized` changes (`v-model:maximized`). */
  'update:maximized': [value: boolean]
}>()

defineSlots<{
  /** Panel content; receives `close`, `open`, `isClosing`, `cancelClose`, `panelEl`, `target` and `phase`. */
  default(props: {
    close: () => void
    open: boolean
    isClosing: boolean
    cancelClose: () => void
    panelEl: HTMLElement | null
    /** Marks an element to animate under one of your `motion.targets` names: `:ref="target('rows')"`. */
    target: (name: string) => MotionRef
    phase: MotionPhase
  }): unknown
  /** Replaces the default title and description header. */
  header(props: { close: () => void }): unknown
  /** The title's content, inside its heading: a long name with `v-truncate` on it, an icon. */
  title(): unknown
  /** Action row at the end of the panel. */
  footer(props: { close: () => void }): unknown
}>()

// A style's `drawer` key, under your own `motion`: drawers styled apart from the `dialog` key.
const style = useMotionStyle()
const drawerMotion = computed(() => overStyleKey<DialogMotion>(style?.value?.drawer, props.motion))

const dialog = useTemplateRef('dialog')
defineExpose({
  /** Panel element (null while closed). */
  panelEl: computed(() => dialog.value?.panelEl ?? null),
  /** Backdrop element. `null` while closed or when `modal` is `false`. */
  overlayEl: computed(() => dialog.value?.overlayEl ?? null),
  /** `true` while a `beforeClose` close is pending. */
  isClosing: computed(() => dialog.value?.isClosing ?? false),
  /** Closes the drawer, running `beforeClose` first. */
  close: () => dialog.value?.close(),
  /** Cancels a close pending in `beforeClose` and keeps the drawer open. */
  cancelClose: () => dialog.value?.cancelClose(),
})
</script>
