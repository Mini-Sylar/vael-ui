<template>
  <Dialog
    ref="dialog"
    v-model:open="open"
    :force-mount="panelMounted"
    flush
    :before-close="beforeClose"
    :motion="sheetMotion"
    position="bottom"
    :close-on-esc="closeOnEsc"
    :close-on-overlay="closeOnOverlay"
    :modal="modal"
    :close-on-history-back="closeOnHistoryBack"
    :container="container"
    :teleport-to="teleportTo"
    :show-close="false"
    :scroll-fade="false"
    :ui="dialogUi"
    :aria-labelledby="title && !$slots.header ? titleId : undefined"
    :initial-focus="initialFocus"
    v-bind="$attrs"
  >
    <div ref="handle" :class="uiParts.handleZone.class" :style="uiParts.handleZone.style">
      <button
        v-if="resolvedSnapPoints.length > 1"
        ref="handleButton"
        type="button"
        :class="uiParts.handle.class"
        :style="uiParts.handle.style"
        :aria-label="messages.bottomSheet.resize"
        @keydown="onHandleKeydown"
      />
      <div v-else :class="uiParts.handle.class" :style="uiParts.handle.style" aria-hidden="true" />
    </div>
    <div v-if="title || $slots.header" :class="uiParts.header.class" :style="uiParts.header.style">
      <slot name="header" :close="requestDismiss">
        <h2 :id="titleId" :class="uiParts.title.class" :style="uiParts.title.style">{{ title }}</h2>
        <button
          type="button"
          :class="uiParts.close.class"
          :style="uiParts.close.style"
          :aria-label="messages.dialog.close"
          @click="requestDismiss"
        >
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none">
            <path
              d="M3 3l10 10M13 3L3 13"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linecap="round"
            />
          </svg>
        </button>
      </slot>
    </div>
    <div
      ref="content"
      v-scroll-mask="scrollFade"
      :class="uiParts.content.class"
      :style="uiParts.content.style"
      :data-dragging="isDragging || undefined"
    >
      <slot
        :active-snap="activeSnap"
        :is-dragging="isDragging"
        :is-closing="isClosing"
        :close="requestDismiss"
      />
    </div>
  </Dialog>
</template>

<script lang="ts">
import type { InjectionKey } from 'vue'
import type { SheetSnapPoint, SheetTiming } from '../../composables/useSheetDrag'
import type { UiPartValue } from '../../classes'
import type { DOMTarget } from '../../composables/dom'
import type { BeforeClose, CloseContext, DialogMotion, Spring } from '../../motion/types'
import type { DialogCloseReason } from '../../composables/useDialog'
export type { SheetSnapPoint }
/** Why the sheet is closing: a dialog's reasons, plus `'drag'` when it was dragged away. */
export type SheetCloseReason = DialogCloseReason | 'drag'

// A nested sheet says how many sheets it is, itself and those over it; parent recedes Vaul-style
// (no consumer wiring).
const nestingKey: InjectionKey<(sheet: symbol, count: number, timing: SheetTiming | null) => void> =
  Symbol('ui-bottom-sheet-nesting')

const DEFAULT_SNAP_POINTS: SheetSnapPoint[] = [
  { id: 'small', height: 0.6 },
  { id: 'large', height: 0.92 },
]

export interface BottomSheetProps {
  /** Renders the default header with a built-in close button, and names the sheet. */
  title?: string
  /** Returns the element to focus on open; return `panel` to focus the sheet itself (keeps a phone's keyboard down). Unset or `null`: an `[autofocus]` element, else the first control. */
  initialFocus?: (panel: HTMLElement) => HTMLElement | null | undefined
  /** Snap points, ordered smallest to largest: a fraction of the viewport's height, or `'fit'` for as
   * tall as the content, up to 92% (`[{ id: 'fit', height: 'fit' }]`). Unset, the sheet snaps at
   * 60% and 92%, or fills the viewport when `fullScreen` is set. */
  snapPoints?: SheetSnapPoint[]
  /** `id` of the snap point to open at. Unset, the sheet opens at the first (smallest). */
  initialSnap?: string
  /** Dragging past the smallest snap point closes the sheet. @default true */
  dismissible?: boolean
  /**
   * Panel width: `'full'` spans edge to edge; `'sm'`, `'md'` and `'lg'` cap and center it.
   * @default 'full'
   */
  width?: 'full' | 'sm' | 'md' | 'lg'
  /**
   * Uses a single snap point that covers the full viewport height. Shorthand for `[{ id: 'full', height: 1 }]` snap points.
   * @default false
   */
  fullScreen?: boolean
  /** Fades the content's top and bottom edges while there's more to scroll, like Dialog. @default true */
  scrollFade?: boolean
  /** Closes the sheet when you press Escape. @default true */
  closeOnEsc?: boolean
  /** Closes the sheet when you click the overlay. @default true */
  closeOnOverlay?: boolean
  /**
   * `false` disables the overlay, scroll lock and focus trap, so the page behind stays interactive.
   * @default true
   */
  modal?: boolean
  /**
   * Pushes a history entry on open, so the mobile back gesture or button closes the sheet.
   * The page doesn't navigate away.
   * @default false
   */
  closeOnHistoryBack?: boolean
  /**
   * Runs before the sheet closes. Return `true` to close it, `false` to keep it open, or a
   * promise of either. `reason` is `'drag'` when it was dragged away, and `velocity` is the
   * drag's release speed in px/s.
   */
  beforeClose?: BeforeClose<SheetCloseReason>
  /**
   * How the sheet moves. `false` makes it instant. Set your own `initial` and `exit` per part,
   * `targets`, or `linked`: elements outside the sheet that follow it, such as the page receding
   * while it's open. Linked elements follow a drag too. Your parts replace the built-in rise and
   * slide-out.
   */
  motion?: DialogMotion
  /** Teleport target: a CSS selector. Wins over `container` either way. */
  teleportTo?: string
  /** Element to contain the sheet in, instead of the viewport. Snap points use its height. */
  container?: DOMTarget
  /** Class and style overrides for each part. */
  ui?: Partial<{
    /** The box around the backdrop and panel: its `padding` is the room kept around the panel. */
    root: UiPartValue
    /** The backdrop. Its colour is `--ui-overlay`; a `background` here replaces it. */
    overlay: UiPartValue
    panel: UiPartValue
    handleZone: UiPartValue
    handle: UiPartValue
    header: UiPartValue
    title: UiPartValue
    close: UiPartValue
    content: UiPartValue
  }>
}
</script>

<!--
  Composes Dialog (position="bottom", force-mount from the first open); useSheetDrag only touches panelEl.
-->
<script setup lang="ts">
import type { ElementAttrs } from '../../attrs'
import { useModelProp } from '../../composables/useModelProp'
// Dialog import (and its CSS) must precede BottomSheet.css: this panel
// carries both .ui-dialog-panel and .ui-bottom-sheet-panel, and the latter's
// overrides (e.g. max-block-size) need to win the cascade.
import {
  computed,
  inject,
  onScopeDispose,
  provide,
  shallowRef,
  useId,
  useTemplateRef,
  watch,
} from 'vue'
import Dialog from '../Dialog/Dialog.vue'
import type { DialogExposed } from '../Dialog/dialogTypes'
import './BottomSheet.css'
import '../shared/tokens.css'
import '../../motion/timing.css'
import { useSheetDrag } from '../../composables/useSheetDrag'
import { askGuard, closeContext } from '../../composables/useCloseGuard'
import { flingTiming } from '../../motion/fling'
import { springOf } from '../../motion/springEasing'
import { motionSettingsKey, overStyleKey, useMotionStyle } from '../../motion/context'
import { gestureKey } from '../../motion/useComponentMotion'
import type { LinkedGesture } from '../../motion/useComponentMotion'
import { getFocusable, resolveDOMTarget } from '../../composables/dom'
import { vScrollMask } from '../../directives/vScrollMask'
import { useMessages, bottomSheetMessages, dialogMessages } from '../../messages'
import { useClassMerge, resolveUiPart } from '../../classes'
import { useThemedUi } from '../../theme'
import { useOwnerScope } from '../../composables/ownerScope'

defineOptions({ inheritAttrs: false })

// Hands a consumer's scoped CSS on to the teleported panel inside, and to its parts there.
useOwnerScope(
  '.ui-bottom-sheet-handle-zone,.ui-bottom-sheet-handle,.ui-bottom-sheet-header,.ui-bottom-sheet-title,.ui-bottom-sheet-close,.ui-bottom-sheet-content',
)

const props = withDefaults(
  defineProps<
    BottomSheetProps & {
      /** Whether the sheet is open. @default false */
      open?: boolean
      /** Read to tell a `v-model:open` from a starting value. */
      'onUpdate:open'?: (value: boolean) => void
    } & /* @vue-ignore */ ElementAttrs<'title' | 'width'>
  >(),
  {
    open: undefined,
    dismissible: true,
    width: 'full',
    fullScreen: false,
    scrollFade: true,
    closeOnEsc: true,
    closeOnOverlay: true,
    modal: true,
    closeOnHistoryBack: false,
    motion: undefined,
  },
)
const emit = defineEmits<{
  /** Fires when `open` changes (`v-model:open`). */
  'update:open': [value: boolean]
}>()
const open = useModelProp<boolean>(
  props,
  'open',
  (value) => emit('update:open', value),
  () => false,
)

const resolvedSnapPoints = computed<SheetSnapPoint[]>(
  () => props.snapPoints ?? (props.fullScreen ? [{ id: 'full', height: 1 }] : DEFAULT_SNAP_POINTS),
)

defineSlots<{
  /** Sheet content. */
  default(props: {
    activeSnap: string | null
    isDragging: boolean
    isClosing: boolean
    close: () => void
  }): unknown
  /** Replaces the default title and close-button row. */
  header(props: { close: () => void }): unknown
}>()

const messages = useMessages({ bottomSheet: bottomSheetMessages, dialog: dialogMessages })
const dialog = useTemplateRef<DialogExposed>('dialog')
const handle = useTemplateRef<HTMLElement>('handle')
const content = useTemplateRef<HTMLElement>('content')
const handleButton = useTemplateRef<HTMLElement>('handleButton')
const titleId = useId()

// The panel mounts on the first open and stays after, so its content keeps its state.
let everShown = false
const panelMounted = computed(() => (everShown ||= open.value))
const panelEl = computed(() => dialog.value?.panelEl ?? null)
const isClosing = computed(() => dialog.value?.isClosing ?? false)
function cancelClose() {
  dialog.value?.cancelClose()
}

// Drag dismiss delegates to Dialog's close() — one owner of exit animation (drag/ESC/overlay click).
function requestDismiss() {
  dialog.value?.close()
}

// Set right before Dialog calls beforeClose, so only a drag release reads non-zero.
const velocityAtClose = shallowRef(0)
const releaseVelocity = computed(() => velocityAtClose.value)
let dragVelocity = 0
let fromDrag = false
function dismissFromDrag(velocity: number) {
  dragVelocity = velocity
  fromDrag = true
  requestDismiss()
  dragVelocity = 0
  fromDrag = false
}

const gesture = shallowRef<LinkedGesture | null>(null)
provide(gestureKey, () => gesture.value)

const { activeSnap, isDragging, setReceded, settle } = useSheetDrag(open, {
  panelEl,
  handleEl: handle,
  contentEl: content,
  snapPoints: () => resolvedSnapPoints.value,
  initialSnap: () => props.initialSnap,
  dismissible: () => props.dismissible,
  onDismiss: dismissFromDrag,
  // `linked` elements follow the drag, then the settle or the close.
  onProgress(progress, timing) {
    gesture.value = progress === null ? { settle: timing ?? DRAWER } : { progress }
    tellParent(progress ?? 1, progress === null ? (timing ?? DRAWER) : null)
  },
  bounds: () => resolveDOMTarget(props.container ?? null),
})

// ArrowUp and ArrowDown on the handle step through the snap points; it never closes the sheet.
function onHandleKeydown(event: KeyboardEvent) {
  const step = event.key === 'ArrowUp' ? 1 : event.key === 'ArrowDown' ? -1 : 0
  if (!step) return
  event.preventDefault()
  const list = resolvedSnapPoints.value
  const index = list.findIndex((point) => point.id === activeSnap.value)
  const next = list[Math.min(list.length - 1, Math.max(0, index + step))]
  if (next) activeSnap.value = next.id
}
// Opening focuses [autofocus], else the content's first control, else the header's; never the resize grip.
function initialFocus() {
  const panel = panelEl.value
  if (!panel) return undefined
  return (
    props.initialFocus?.(panel) ??
    panel.querySelector<HTMLElement>('[autofocus]') ??
    (content.value && getFocusable(content.value)[0]) ??
    getFocusable(panel).find((el) => el !== handleButton.value)
  )
}

// The built-in look, played by the motion engine: the panel rises from below and goes back down,
// its backdrop fading on the same timing. The engine moves `translate`; the drag owns `transform`.
const DRAWER = { duration: 'var(--ui-duration-drawer)', easing: 'var(--ui-ease-drawer)' } as const
const FADE = { duration: 'var(--ui-duration-drawer)', easing: 'var(--ui-ease-out)' } as const
const DRAWER_EXIT = {
  duration: 'var(--ui-duration-drawer-exit)',
  easing: 'var(--ui-ease-drawer)',
} as const

// Nesting auto-detected: a sheet tells the one it's in how open it is, mid-drag too, and how many
// are over it, so a stack of three steps back twice.
const parentSheet = inject(nestingKey, null)
const self = Symbol()
const over = new Map<symbol, number>()
let sheetsOver = 0
function tellParent(shown: number, timing: SheetTiming | null) {
  parentSheet?.(self, shown && shown + sheetsOver, timing)
}
provide(nestingKey, (sheet, count, timing) => {
  if (count) over.set(sheet, count)
  else over.delete(sheet)
  sheetsOver = Math.max(0, ...over.values())
  setReceded(sheetsOver, timing)
  if (open.value) tellParent(1, timing)
})
if (parentSheet) {
  // Mounted open (a `v-if`), it slides in: the one behind steps back with it, as on any open.
  if (open.value) tellParent(1, DRAWER)
  watch(open, (value) => tellParent(value ? 1 : 0, value ? DRAWER : leaving.value))
  onScopeDispose(() => tellParent(0, DRAWER_EXIT))
}
// Your guard, asked with the drag's release speed. While it decides, a dragged sheet stays where
// it was let go; refused, it springs back to rest. Deciding only: the exit is the engine's.
async function beforeClose(context: CloseContext<DialogCloseReason>) {
  velocityAtClose.value = dragVelocity
  const dragged = fromDrag
  if (!props.beforeClose) return true
  const ask = closeContext<SheetCloseReason>(dragged ? 'drag' : context.reason, {
    velocity: dragVelocity * 1000,
  })
  const allowed = await askGuard(props.beforeClose, ask)
  if (!allowed && dragged) settle()
  return allowed
}

// Every close leaves on one spring over what's left of the panel's height (your `motion.spring`,
// the app's, or a fling's): a flick carries on at the finger's speed, the X or Escape start from
// rest. The backdrop rides the same spring, so the two leave together.
// What's left of the panel below the drag or snap point, measured as it starts to close: read
// later, a closed panel is detached and measures 0.
const leftAtClose = shallowRef<number | null>(null)
watch(
  open,
  (value) => {
    const panel = panelEl.value
    if (value || !panel) return
    const offset = new DOMMatrix(getComputedStyle(panel).transform).m42
    leftAtClose.value = Math.max(0, panel.offsetHeight - offset)
  },
  { flush: 'sync' },
)
const motionStyle = useMotionStyle()
const motionSettings = inject(motionSettingsKey, undefined)
// A style's `bottomSheet` key, under your own `motion`: sheets styled apart from the `dialog` key.
const ownMotion = computed(() =>
  overStyleKey<DialogMotion>(motionStyle?.value?.bottomSheet, props.motion),
)
const ownSpring = computed(() => {
  const own = typeof ownMotion.value === 'object' ? (ownMotion.value.spring as Spring) : undefined
  // As a Dialog's: yours, the style's `bottomSheet` then `dialog` key, the style's, then the app's.
  const style = motionStyle?.value
  return springOf(own ?? (style?.dialog?.spring as Spring | undefined) ?? style?.spring)
})
const leaving = computed(() => {
  const yours = ownSpring.value ?? springOf(motionSettings?.value.spring)
  const left = leftAtClose.value
  return left === null ? DRAWER_EXIT : flingTiming(left, Math.max(0, velocityAtClose.value), yours)
})
const sheetLook = computed<DialogMotion>(() => {
  const styled = ownSpring.value
  const left = leftAtClose.value
  const leave = leaving.value
  // The open rides that spring when one is set below the app; else the drawer tokens.
  const rise = styled ? { spring: styled } : DRAWER
  return {
    initial: {
      panel: { y: { value: '100%', ...rise } },
      overlay: { opacity: { value: 0, ...(styled ? rise : FADE) } },
    },
    exit: {
      panel: { y: { value: left === null ? '100%' : `${left}px`, ...leave } },
      overlay: { opacity: { value: 0, ...leave } },
    },
  }
})

// Yours over the built-in look: your parts replace its parts; the rest (`linked`, `targets`) adds.
const sheetMotion = computed<DialogMotion>(() => {
  const yours = ownMotion.value
  const look = sheetLook.value
  if (yours === false) return false
  if (typeof yours !== 'object' || typeof look !== 'object') return look
  return {
    ...look,
    ...yours,
    initial: { ...look.initial, ...yours.initial },
    exit: { ...look.exit, ...yours.exit },
  } as DialogMotion
})

const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.bottomSheet,
  () => props.ui,
)
// A closing sheet keeps the size it was open at, even when its width changes as it closes.
const shownSize = computed<{ width: BottomSheetProps['width']; fullScreen: boolean }>((previous) =>
  open.value || !previous ? { width: props.width, fullScreen: props.fullScreen } : previous,
)
// Forward to Dialog as { class, style } pair (bare string would drop style half).
const panelPart = computed(() =>
  resolveUiPart(
    cx,
    themedUi()?.panel,
    'ui-bottom-sheet-panel',
    shownSize.value.width !== 'full' && `ui-bottom-sheet-panel--${shownSize.value.width}`,
    shownSize.value.fullScreen && 'ui-bottom-sheet-panel--full-screen',
  ),
)
// Parts that follow only the theme and `ui`, resolved in one pass.
const uiParts = computed(() => {
  const ui = themedUi()
  return {
    root: resolveUiPart(cx, ui?.root, 'ui-bottom-sheet'),
    overlay: resolveUiPart(cx, ui?.overlay, 'ui-bottom-sheet-overlay'),
    handleZone: resolveUiPart(cx, ui?.handleZone, 'ui-bottom-sheet-handle-zone'),
    handle: resolveUiPart(cx, ui?.handle, 'ui-bottom-sheet-handle'),
    header: resolveUiPart(cx, ui?.header, 'ui-bottom-sheet-header'),
    title: resolveUiPart(cx, ui?.title, 'ui-bottom-sheet-title'),
    close: resolveUiPart(cx, ui?.close, 'ui-bottom-sheet-close'),
    content: resolveUiPart(cx, ui?.content, 'ui-bottom-sheet-content'),
  }
})
const dialogUi = computed(() => ({
  root: { class: uiParts.value.root.class, style: uiParts.value.root.style },
  overlay: { class: uiParts.value.overlay.class, style: uiParts.value.overlay.style },
  panel: { class: panelPart.value.class, style: panelPart.value.style },
  body: 'ui-bottom-sheet-body',
}))

defineExpose({
  /** Panel element (null while closed). */
  panelEl,
  /** Backdrop element. `null` when `modal` is `false`. */
  overlayEl: computed(() => dialog.value?.overlayEl ?? null),
  /** `id` of the snap point the sheet rests at. Set it to move the sheet there. */
  activeSnap,
  /** Whether you're dragging the sheet. */
  isDragging,
  /** Whether a close is in progress (the exit animation or `beforeClose` hasn't finished). */
  isClosing,
  /** Closes the sheet with its slide-out animation. */
  close: requestDismiss,
  /** Cancels a close pending in `beforeClose` and keeps the sheet open. */
  cancelClose,
  /**
   * Drag speed at release in px/ms, positive toward closed. Read it in `beforeClose` to carry a
   * flick on. `0` when something other than a drag closed the sheet.
   * @default 0
   */
  releaseVelocity,
})
</script>
