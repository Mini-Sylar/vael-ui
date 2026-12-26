<template>
  <Teleport v-if="panelMounted" :to="teleportTarget">
    <BaseTransition
      v-bind="
        transitionProps({ name: 'ui-dialog', appear: true }, motionHooks, {
          css: motionTransition.css !== false,
          onEnter: aimAtTrigger,
          onBeforeLeave: aimAtTrigger,
          onAfterLeave: releaseScroll,
        })
      "
    >
      <div
        v-if="forceMount || open"
        v-show="open"
        ref="root"
        :class="[
          uiParts.root.class,
          `ui-dialog--${position}`,
          { 'ui-dialog--open': open, 'ui-dialog--edge': isEdgePanel },
        ]"
        :style="[rootStyle, uiParts.root.style]"
        :data-ui-theme="themeScope"
        :data-state="isClosing ? 'closing' : 'open'"
        :data-maximized="maximized"
        :data-contained="contained || undefined"
        :data-force-mount="forceMount || undefined"
        :data-origin="fromTrigger ? 'trigger' : undefined"
        :data-ui-motion="motionTransition.css === false ? '' : undefined"
      >
        <div
          v-if="modal"
          ref="overlay"
          :class="uiParts.overlay.class"
          :style="uiParts.overlay.style"
          aria-hidden="true"
          @mousedown.prevent
          @click="onOverlayClick"
        />
        <div
          ref="panel"
          data-ui-presence
          :role="role"
          :aria-modal="modal ? 'true' : undefined"
          tabindex="-1"
          :aria-labelledby="title || $slots.title ? titleId : undefined"
          :aria-describedby="description ? descriptionId : undefined"
          :class="panelPart.class"
          :style="[panelPart.style, panelStyle]"
          v-bind="panelAttrs"
          @pointerdown.capture="raiseFloating"
          @focusin="raiseFloating"
          @transitionend="onPanelTransitionEnd"
        >
          <button
            v-if="maximizable"
            type="button"
            :class="uiParts.maximize.class"
            :style="[maximizeStyle, uiParts.maximize.style]"
            :aria-label="maximized ? messages.dialog.restore : messages.dialog.maximize"
            @click="toggleMaximize"
          >
            <svg
              v-if="!maximized"
              viewBox="0 0 16 16"
              width="14"
              height="14"
              aria-hidden="true"
              fill="none"
            >
              <path
                d="M6 3H3v3M10 3h3v3M6 13H3v-3M10 13h3v-3"
                stroke="currentColor"
                stroke-width="1.5"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
            <svg v-else viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none">
              <path
                d="M3 6h3V3M13 6h-3V3M3 10h3v3M13 10h-3v3"
                stroke="currentColor"
                stroke-width="1.5"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </button>
          <button
            v-if="showClose"
            type="button"
            :class="uiParts.close.class"
            :style="[closeStyle, uiParts.close.style]"
            :aria-label="messages.dialog.close"
            @click="requestClose('trigger', $event)"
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
          <header
            v-if="title || $slots.title || $slots.header"
            :class="uiParts.header.class"
            :style="uiParts.header.style"
          >
            <slot name="header" :close="close">
              <h2
                v-if="title || $slots.title"
                :id="titleId"
                :class="uiParts.title.class"
                :style="uiParts.title.style"
              >
                <slot name="title">{{ title }}</slot>
              </h2>
              <p
                v-if="description"
                :id="descriptionId"
                :class="uiParts.description.class"
                :style="uiParts.description.style"
              >
                {{ description }}
              </p>
            </slot>
          </header>
          <div
            :class="uiParts.body.class"
            :style="uiParts.body.style"
            data-ui-focus-first
            v-scroll-mask="scrollFade"
          >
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
              :target="target"
              :phase="phase"
            />
          </div>
          <footer
            v-if="$slots.footer"
            :class="uiParts.footer.class"
            :style="uiParts.footer.style"
            data-ui-focus-first
          >
            <slot name="footer" :close="close" />
          </footer>
        </div>
      </div>
    </BaseTransition>
  </Teleport>
</template>

<!-- Transition owns enter/exit, through v-if, or v-show with forceMount. -->
<!-- Generic over your target names, so `target('…')` autocompletes from `motion.targets`. -->
<script setup lang="ts" generic="N extends string = string">
import { useModelProp } from '../../composables/useModelProp'
import { edgePanelKey } from './dialogTypes'
import type { DialogProps } from './dialogTypes'
import type { MotionPhase } from '../../motion/types'
import { FLING_SPRING, springOf } from '../../motion/springEasing'
import { motionSettingsKey, useMotionStyle } from '../../motion/context'
import './Dialog.css'
import '../shared/tokens.css'
import '../../motion/timing.css'
import {
  BaseTransition,
  computed,
  inject,
  provide,
  ref,
  shallowRef,
  useAttrs,
  useId,
  useTemplateRef,
  watch,
} from 'vue'
import { transitionProps } from '../../motion/transitionProps'
import { useAttrListeners } from '../../composables/forwardedListeners'
import { useDialog } from '../../composables/useDialog'
import type { DialogOpenChangeDetails } from '../../composables/useDialog'
import { opener } from '../../composables/dom'
import { useMessages, dialogMessages } from '../../messages'
import { useClassMerge, resolveUiPart } from '../../classes'
import { themeScopeKey, useThemedUi } from '../../theme'
import { useOwnerScope } from '../../composables/ownerScope'
import { vScrollMask } from '../../directives/vScrollMask'
import { gestureKey, useComponentMotion } from '../../motion/useComponentMotion'
import type { MotionRef, DialogMotion, MotionValues, Spring } from '../../motion/types'

defineOptions({ inheritAttrs: false })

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
    }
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

// Full panel (for FLIP demos and beforeClose measurement, not just scrollable middle).
const panelEl = useTemplateRef<HTMLElement>('panel')
const attrs = useAttrs()
const panelAttrs = useAttrListeners(
  () => panelEl.value,
  () => attrs,
)
// Exposed so your own motion hooks can reach the backdrop.
const overlayEl = useTemplateRef<HTMLElement>('overlay')
// Outermost teleported node. `useInert` spares this rather than `panelEl` — otherwise
// the overlay is a sibling, goes inert, and stops dispatching the outside-click.
const rootEl = useTemplateRef<HTMLElement>('root')
const messages = useMessages({ dialog: dialogMessages })
const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.dialog,
  () => props.ui,
)
const themeScope = inject(themeScopeKey, undefined)
// A consumer's scoped CSS reaches the teleported panel and every part in it.
useOwnerScope(
  () => rootEl.value,
  () => overlayEl.value,
  () => panelEl.value,
  '.ui-dialog-maximize,.ui-dialog-close,.ui-dialog-header,.ui-dialog-title,.ui-dialog-description,.ui-dialog-body,.ui-dialog-footer',
)

const {
  isClosing,
  close,
  requestClose,
  cancelClose,
  container,
  contained,
  layerIndex,
  raise,
  releaseScroll,
} = useDialog(open, {
  holdScrollUntilExit: true,
  panelEl,
  wrapperEl: rootEl,
  overlayEl,
  container: () => props.container ?? null,
  scrollTarget: () => props.scrollTarget ?? null,
  closeOnEsc: () => props.closeOnEsc,
  beforeClose: () => props.beforeClose,
  initialFocus: (panel: HTMLElement) => props.initialFocus?.(panel),
  modal: () => props.modal,
  closeOnHistoryBack: () => props.closeOnHistoryBack,
  onOpenChange: (value, details) => emit('open-change', value, details),
})

// A non-modal dialog is a window: pressing or focusing it brings it in front of the others.
function raiseFloating() {
  if (!props.modal) raise()
}

// The overlay's mousedown is prevented (template) so a click on it never moves focus to <body>:
// with closeOnOverlay off, focus must stay inside the still-open modal.
function onOverlayClick(event: MouseEvent) {
  if (props.closeOnOverlay) requestClose('outside', event)
}

// teleportTo has no default of its own, so an explicit teleportTo="body" is still
// distinguishable from never setting it, and can win over container either way.
// || not ??: an empty string is never a valid Teleport target, so it should fall
// through the same as unset instead of reaching document.querySelector('').
const teleportTarget = computed<string | HTMLElement>(
  () => props.teleportTo || container.value || 'body',
)

// The panel's Teleport and Transition wait for the first open; closed, it skips them.
let everShown = false
const panelMounted = computed(() => (everShown ||= open.value || props.forceMount))

const titleId = useId()
const descriptionId = useId()

// STRUCTURAL: inlined for zero-CSS functionality; align-items/justify-content non-interpolable, padding/size animate instead.
const isSidePosition = computed(() => props.position === 'left' || props.position === 'right')
// A Drawer's top or bottom panel; dialogs opened inside it are their own.
const edgeSheet = inject(edgePanelKey, false)
provide(edgePanelKey, false)
const isEdgePanel = computed(
  () => edgeSheet && (props.position === 'top' || props.position === 'bottom'),
)
// Its stacking place, kept while it leaves: dropping it mid-exit slid a closing dialog under the one
// beneath. It also keeps the style below from changing at close, which in Vapor would hide a
// force-mount (v-show) dialog at once: Vapor marks it hidden before the leave, not after.
const stackIndex = computed<number>((previous) =>
  open.value ? Math.max(0, layerIndex()) : (previous ?? 0),
)
const rootStyle = computed<Record<string, string | number | undefined>>(() => ({
  position: contained.value ? 'absolute' : 'fixed',
  inset: 0,
  // Derives this Dialog's stacking position from useDialog's own real OPEN-order layer instead of
  // the single shared --ui-z-dialog constant every instance used before - Drawer/BottomSheet's own
  // always-mounted content (force-mount) means two instances can be simultaneously open with no
  // natural DOM-order tiebreak, and paint order then follows MOUNT order (declaration order in the
  // consuming template) rather than which one was actually opened more recently. Reads the index
  // from useDialog's own layer (via layerIndex above) rather than registering a second one here -
  // useDialog already pushes/pops it for focus-trap/Escape/scroll-lock, and a second registration
  // for the same dialog would give it two stack slots instead of one.
  zIndex: `calc(var(--ui-z-dialog, 50) + ${stackIndex.value})`,
  display: 'flex',
  alignItems: isSidePosition.value
    ? 'stretch'
    : props.position === 'top'
      ? 'flex-start'
      : props.position === 'bottom'
        ? 'flex-end'
        : 'center',
  justifyContent:
    props.position === 'left' ? 'flex-start' : props.position === 'right' ? 'flex-end' : 'center',
  padding:
    maximized.value || isSidePosition.value || isEdgePanel.value || props.flush ? '0' : '1rem',
  pointerEvents: props.modal ? undefined : 'none', // Non-modal: let clicks pass to page behind.
}))
// Pin panel to px before maximizing (CSS can't transition auto); only non-maximized height is auto.
// Applied AFTER panelPart.style in the template (see :style below) so a consumer's own custom
// width/height (typically physical properties) can never permanently defeat maximize's logical
// inlineSize/blockSize — same-axis logical vs. physical conflicts resolve by declaration order.
const naturalPanelSize = ref<{ width: number; height: number } | null>(null)
// origin="trigger": what opened it (clicked or focused), so the panel grows out of it.
const fromTrigger = computed(() => props.origin === 'trigger' && props.position === 'center')
let triggerEl: HTMLElement | null = null
watch(
  open,
  (isOpen) => {
    if (isOpen && typeof document !== 'undefined') triggerEl = opener()
  },
  { immediate: true, flush: 'sync' },
)
const triggerOrigin = shallowRef<string>()
function aimAtTrigger() {
  const panel = panelEl.value
  if (!fromTrigger.value || !panel || !triggerEl?.isConnected || triggerEl === document.body) {
    triggerOrigin.value = undefined
    return
  }
  // offset* ignores the panel's own scale, so this is its resting box.
  const parent = (panel.offsetParent ?? rootEl.value)?.getBoundingClientRect()
  const trigger = triggerEl.getBoundingClientRect()
  if (!parent) return
  const x = trigger.left + trigger.width / 2 - (parent.left + panel.offsetLeft)
  const y = trigger.top + trigger.height / 2 - (parent.top + panel.offsetTop)
  triggerOrigin.value = `${Math.round(x)}px ${Math.round(y)}px`
  // Written now as well: the style binding lands a render later, after the first frames have scaled.
  panel.style.transformOrigin = triggerOrigin.value
}

const motionStyle = useMotionStyle()
const motionSettings = inject(motionSettingsKey, undefined)
// Your `motion.spring` (a Drawer's `drawer` key under it), the style's `dialog` key, the style's.
const styleSpring = () => {
  const own = typeof props.motion === 'object' ? props.motion.spring : undefined
  const style = motionStyle?.value
  return springOf((own ?? style?.dialog?.spring ?? style?.spring) as Spring | undefined)
}
// The close: that spring, the app's (ConfigProvider `{ spring }`), else the fling.
const closeSpring = () =>
  styleSpring() ?? springOf(motionSettings?.value.spring as Spring | undefined) ?? FLING_SPRING
const DRAWER = { duration: 'var(--ui-duration-drawer)', easing: 'var(--ui-ease-drawer)' } as const
const DRAWER_FADE = { duration: 'var(--ui-duration-drawer)', easing: 'var(--ui-ease-out)' } as const
// The open: that spring, else the drawer tokens (which the app's `{ spring }` retimes).
const openTiming = (fade = false) => {
  const spring = styleSpring()
  return spring ? { spring } : fade ? DRAWER_FADE : DRAWER
}
type Look = { initial: Record<string, MotionValues>; exit: Record<string, MotionValues> }
/** Each position's built-in look: where the panel comes from, and leaves back to. */
function builtInLook(): Look {
  if (isSidePosition.value || isEdgePanel.value) {
    const axis = isSidePosition.value ? 'x' : 'y'
    const to = props.position === 'left' || props.position === 'top' ? '-100%' : '100%'
    return {
      initial: {
        panel: { [axis]: { value: to, ...openTiming() } },
        overlay: { opacity: { value: 0, ...openTiming(true) } },
      },
      exit: {
        // Off screen, the drawer curve's slow end is never seen and it flings: it leaves on a spring
        // from rest (yours or the app's, else the fling's), the backdrop with it.
        panel: { [axis]: { value: to, spring: closeSpring() } },
        overlay: { opacity: { value: 0, spring: closeSpring() } },
      },
    }
  }
  const panel: MotionValues = fromTrigger.value
    ? { opacity: 0, scale: { value: '0.5', ...openTiming() } }
    : props.position === 'top'
      ? { opacity: 0, y: -12 }
      : props.position === 'bottom'
        ? { opacity: 0, y: 12 }
        : { opacity: 0, scale: '0.96' }
  const exit: MotionValues = fromTrigger.value ? { opacity: 0, scale: '0.5' } : panel
  return {
    initial: { panel, overlay: { opacity: 0 } },
    exit: { panel: exit, overlay: { opacity: 0 } },
  }
}

// A wrapping BottomSheet's drag; overlays opened inside this one don't inherit it.
const gesture = inject(gestureKey, null)
provide(gestureKey, () => null)
const motion = useComponentMotion({
  name: 'Dialog',
  role: 'overlay',
  key: 'dialog',
  mainPart: 'panel',
  // Its inner parts too, so `initial: { title: … }` moves the title; they only move when given values.
  parts: () => {
    const panel = panelEl.value
    const inner = (name: string) => panel?.querySelector(`.ui-dialog-${name}`) ?? null
    return {
      root: rootEl.value,
      panel,
      overlay: overlayEl.value,
      header: inner('header'),
      title: inner('title'),
      description: inner('description'),
      body: inner('body'),
      footer: inner('footer'),
      maximize: inner('maximize'),
      close: inner('close'),
    }
  },
  root: () => panelEl.value,
  motion: () => props.motion,
  // The built-in look as data, played by the CSS engine: `{ spring }` alone keeps it, only the feel
  // changes. Plain values follow the shared timing (the enter tokens); the drawer slide and the
  // grow from the trigger keep the drawer curve, which ConfigProvider's spring drives, unless a
  // spring is set on it or its style.
  defaults: () => builtInLook().initial,
  exitDefaults: () => builtInLook().exit,
  // A style's `overlay` look is for a centred overlay: it would replace an edge panel's slide.
  roleApplies: () => !(isSidePosition.value || isEdgePanel.value),
  timing: () => ({ duration: 'var(--ui-duration-enter)', easing: 'var(--ui-ease-out)' }),
  // forceMount only keeps the content: it opens and closes the same.
  owns: () => true,
  // morph: 'trigger' grows from the element that opened it.
  trigger: () => (triggerEl?.isConnected && triggerEl !== document.body ? triggerEl : null),
  open: () => open.value,
  gesture: () => gesture?.() ?? null,
  resizes: true,
})
const { target, phase } = motion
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
const panelStyle = computed<Record<string, string | undefined>>(() => {
  const base: Record<string, string | undefined> = {
    position: 'relative',
    pointerEvents: props.modal ? undefined : 'auto',
    transformOrigin: triggerOrigin.value,
  }
  if (maximized.value) {
    // dvw/dvh are viewport-relative; inside a container "maximized" means filling it.
    const fill = contained.value ? '100%' : undefined
    return {
      ...base,
      inlineSize: fill ?? '100dvw',
      blockSize: fill ?? '100dvh',
      maxBlockSize: fill ?? '100dvh',
    }
  }
  if (naturalPanelSize.value) {
    return {
      ...base,
      inlineSize: `${naturalPanelSize.value.width}px`,
      blockSize: `${naturalPanelSize.value.height}px`,
      maxBlockSize: `${naturalPanelSize.value.height}px`,
    }
  }
  return base
})
const closeStyle = {
  position: 'absolute',
  insetBlockStart: '0.75rem',
  insetInlineEnd: '0.75rem',
} as const
const maximizeStyle = computed<Record<string, string>>(() => ({
  position: 'absolute',
  insetBlockStart: '0.75rem',
  insetInlineEnd: props.showClose ? '3rem' : '0.75rem',
}))

// Blur mask hides reflow during maximize/restore animation (Emil Kowalski's crossfade technique).
const resizing = ref(false)

// transitionend is primary signal; setTimeout fallback for prefers-reduced-motion; resizeToken prevents stale cleanup.
let resizeToken: symbol | null = null
let resizeFallbackTimer: ReturnType<typeof setTimeout> | undefined

function settleResize() {
  resizeToken = null
  clearTimeout(resizeFallbackTimer)
  resizing.value = false
  if (!maximized.value) naturalPanelSize.value = null // release the px lock once settled, back to responsive auto
}

function onPanelTransitionEnd(event: TransitionEvent) {
  // Chrome reports a logical property by its physical name.
  if (event.target !== panelEl.value) return
  if (event.propertyName !== 'inline-size' && event.propertyName !== 'width') return
  if (resizeToken) settleResize()
}

// Whoever flips `maximized` gets the ease: the button below, or a bound `v-model:maximized`.
function easeResize() {
  resizing.value = true
  const myToken = Symbol('dialog-resize')
  resizeToken = myToken
  clearTimeout(resizeFallbackTimer)
  resizeFallbackTimer = setTimeout(() => {
    if (resizeToken === myToken) settleResize()
  }, 200) // matches --ui-duration-enter; fallback only, transitionend above is primary
}
watch(maximized, () => {
  if (!resizeToken) easeResize()
})

async function toggleMaximize() {
  const goingToMaximize = !maximized.value
  if (goingToMaximize && panelEl.value) {
    const rect = panelEl.value.getBoundingClientRect()
    naturalPanelSize.value = { width: rect.width, height: rect.height }
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  }
  maximized.value = goingToMaximize
  easeResize()
}

// Parts that follow only the theme and `ui`, resolved in one pass.
const uiParts = computed(() => {
  const ui = themedUi()
  return {
    root: resolveUiPart(cx, ui?.root, 'ui-dialog'),
    overlay: resolveUiPart(cx, ui?.overlay, 'ui-dialog-overlay'),
    header: resolveUiPart(cx, ui?.header, 'ui-dialog-header'),
    title: resolveUiPart(cx, ui?.title, 'ui-dialog-title'),
    description: resolveUiPart(cx, ui?.description, 'ui-dialog-description'),
    body: resolveUiPart(cx, ui?.body, 'ui-dialog-body'),
    footer: resolveUiPart(cx, ui?.footer, 'ui-dialog-footer'),
    maximize: resolveUiPart(cx, ui?.maximize, 'ui-dialog-maximize'),
    close: resolveUiPart(cx, ui?.close, 'ui-dialog-close'),
  }
})
const panelPart = computed(() =>
  resolveUiPart(
    cx,
    themedUi()?.panel,
    'ui-dialog-panel',
    `ui-dialog-panel--${props.size}`,
    open.value && 'ui-dialog-panel--open',
    maximized.value && 'ui-dialog-panel--maximized',
    resizing.value && 'ui-dialog-panel--resizing',
  ),
)
defineExpose({
  /** Panel element (`null` while closed). */
  panelEl,
  /** `'entering' | 'entered' | 'leaving' | 'left'`. */
  phase,
  /**
   * Backdrop element. `null` while closed or when `modal` is `false`.
   */
  overlayEl,
  /** `true` while a `beforeClose` close is pending. */
  isClosing,
  /** Closes the dialog, running `@open-change` and `beforeClose` first. */
  close,
  /** Cancels a close pending in `beforeClose` and keeps the dialog open. */
  cancelClose,
  /** Whether the panel is maximized. */
  maximized,
})
</script>
