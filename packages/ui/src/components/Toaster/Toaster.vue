<template>
  <Teleport :to="teleportTarget">
    <!-- The named <section> is the live region, so the <ol> keeps list semantics; an error toast
         is its own assertive region, read once and first. No role="alert", which reads twice.
         Absolute keeps it out of a flex or grid parent's flow. -->
    <section
      aria-live="polite"
      :aria-label="(attrs['aria-label'] as string | undefined) ?? messages.toaster.label"
      :style="sectionStyle"
    >
      <TransitionGroup
        :ref="registerToaster"
        :data-ui-group="groupKey"
        appear
        tag="ol"
        :class="rootPart.class"
        :style="[rootStyle, rootPart.style]"
        v-bind="{ ...listAttrs, ...toastsTransition }"
        :data-expanded="expanded"
        :data-contained="contained || undefined"
        :data-y-position="yPos"
        :data-x-position="xPos"
        :data-ui-theme="themeScope"
        @pointerenter="onToasterEnter"
        @pointerleave="onToasterLeave"
        @focusin="onToasterFocusIn"
        @focusout="onToasterFocusOut"
      >
        <li
          v-for="(entry, index) in rendered"
          :key="entry.id"
          :ref="(el) => registerCard(entry.id, el as Element | null)"
          :class="toastPart(entry.variant).class"
          :style="[cardStyle(entry.id, index, entry.pinned), toastPart(entry.variant).style]"
          :data-front="entry.pinned || depthOf(entry.id) === 0"
          :data-pinned="entry.pinned"
          :data-expanded="expanded"
          :data-swiping="swipeState.get(entry.id)?.swiping ?? false"
          :data-swipe-out="swipeState.get(entry.id)?.swipeOut ?? false"
          :data-swipe-direction="swipeState.get(entry.id)?.direction ?? undefined"
          :data-y-position="yPos"
          :aria-live="entry.variant === 'error' ? 'assertive' : undefined"
          @pointerdown="onPointerDown(entry.id, $event)"
          @pointermove="onPointerMove(entry.id, $event)"
          @pointerup="onPointerUp(entry.id)"
          @pointercancel="onPointerUp(entry.id)"
          @transitionrun="onCardTransition(entry.id, $event, true)"
          @transitionend="onCardTransition(entry.id, $event, false)"
          @transitioncancel="onCardTransition(entry.id, $event, false)"
        >
          <slot
            :entry="entry"
            :dismiss="() => dismissCard(entry.id)"
            :depth="depthOf(entry.id)"
            :expanded="expanded"
          >
            <!-- A plain toast has no icon, so its text starts at the edge, as the close button ends. -->
            <span
              v-if="entry.variant === 'loading' || entry.icon || STATUS_ICONS[entry.variant]"
              :class="uiParts.icon.class"
              :style="uiParts.icon.style"
              aria-hidden="true"
            >
              <LoaderMark v-if="entry.variant === 'loading'" />
              <slot v-else name="icon" :entry="entry">
                <component :is="entry.icon" v-if="entry.icon" />
                <svg v-else viewBox="0 0 16 16" fill="none" v-html="STATUS_ICONS[entry.variant]" />
              </slot>
            </span>
            <div :class="uiParts.content.class" :style="uiParts.content.style">
              <p :class="uiParts.title.class" :style="uiParts.title.style">{{ entry.title }}</p>
              <p
                v-if="entry.description"
                :class="uiParts.description.class"
                :style="uiParts.description.style"
              >
                {{ entry.description }}
              </p>
            </div>
            <button
              v-if="entry.action"
              type="button"
              :class="uiParts.action.class"
              :style="uiParts.action.style"
              @click="onActionClick(entry)"
            >
              {{ entry.action.label }}
            </button>
            <button
              type="button"
              :class="uiParts.close.class"
              :style="uiParts.close.style"
              :aria-label="messages.toast.dismiss"
              @click="dismissCard(entry.id)"
            >
              <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none">
                <path
                  d="M3 3l10 10M13 3L3 13"
                  stroke="currentColor"
                  stroke-width="1.5"
                  stroke-linecap="round"
                />
              </svg>
            </button>
          </slot>
        </li>
      </TransitionGroup>
    </section>
  </Teleport>
</template>

<script lang="ts">
export type ToasterPosition =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right'
</script>

<script setup lang="ts">
import type { ElementAttrs } from '../../attrs'
import './Toaster.css'
import { withProviderDefaults } from '../../config'
import '../shared/tokens.css'
import '../../motion/timing.css'
import {
  computed,
  inject,
  onMounted,
  onScopeDispose,
  reactive,
  shallowRef,
  useAttrs,
  useId,
  watch,
} from 'vue'
import { useDocumentVisibility } from '@vueuse/core'
import { useToastQueue } from '../../composables/useToast'
import { omitAttrs } from '../../composables/forwardedListeners'
import type { ToastEntry, ToastId } from '../../composables/useToast'
import { useMessages, toastMessages, toasterMessages } from '../../messages'
import { themeScopeKey, useThemedUi } from '../../theme'
import { useOwnerScope } from '../../composables/ownerScope'
import { useClassMerge, resolveUiPart } from '../../classes'
import type { UiPartValue } from '../../classes'
import LoaderMark from '../internal/LoaderMark.vue'
import { STATUS_ICONS } from '../internal/statusIcons'
import { getFocusable, transitionGroupRef, useDOMTarget } from '../../composables/dom'
import type { DOMTarget } from '../../composables/dom'
import { focusIsFromKeyboard } from '../../composables/useFocusVisible'
import { useComponentList } from '../../motion/useMotion'
import { motionSettingsKey, useMotionStyle } from '../../motion/context'
import type { Spring, ToasterMotion } from '../../motion/types'
import { loadToastStates, loadToastSwipe } from '../../composables/lazyParts'
import { springOf } from '../../motion/springNames'

defineOptions({ inheritAttrs: false })

// An aria-label renames the live region landmark, so several Toasters on a page stay distinct.
const attrs = useAttrs()
const listAttrs = computed(() => omitAttrs(attrs, ['aria-label']))

const rawProps = withDefaults(
  defineProps<
    {
      /**
       * Shows only toasts sent to this name. Without one, it shows toasts that have no `toaster`.
       * @example
       * ```vue
       * <Toaster name="editor" />
       * <!-- toast('Copied', { toaster: 'editor' }) -->
       * ```
       */
      name?: string
      /** Screen corner or edge the toasts stack from. @default 'bottom-right' */
      position?: ToasterPosition
      /** Max toasts shown at once. Extra toasts wait off-screen, timers paused, until a slot opens.
       * @default 4 */
      maxVisible?: number
      /** Keeps the stack open as a list, so every toast stays readable. Timers keep running, and
       * hover or focus still pauses them. @default false */
      expand?: boolean
      /** Spacing between stacked cards, in pixels. @default 10 */
      gap?: number
      /** Teleport target: a CSS selector or element. Wins over `container` either way.
       * @default 'body' */
      teleportTo?: string | HTMLElement
      /** Scopes the stack to an element instead of the viewport: it teleports there and sits in that
       * element's corner, so give the element `position: relative`. Pair with `name` to send only
       * some toasts there. Omit it for a page-level toaster. */
      container?: DOMTarget
      /**
       * How toasts come and go. `false` shows and removes them at once. An object animates them
       * your way: values for the `toast` part, or `enter` / `leave` hooks for your own library.
       * The stack places them either way.
       * @default true
       */
      motion?: ToasterMotion
      /** Class and style overrides for each part. */
      ui?: Partial<{
        root: UiPartValue
        toast: UiPartValue
        /** The box around a toast's own `icon`, its status icon or its spinner. A plain toast has none. */
        icon: UiPartValue
        content: UiPartValue
        title: UiPartValue
        description: UiPartValue
        action: UiPartValue
        close: UiPartValue
      }>
    } & /* @vue-ignore */ ElementAttrs<'name'>
  >(),
  {
    position: 'bottom-right',
    maxVisible: 4,
    expand: false,
    gap: 10,
    motion: undefined,
  },
)
const props = withProviderDefaults(rawProps, { motion: true })

// Yours (an object, or a shared style): toasts come and go on the motion system, held where the
// stack placed them. Otherwise the built-in CSS look.
const style = useMotionStyle()
const listMotion =
  (typeof rawProps.motion === 'object' || style?.value?.toaster || style?.value?.list) &&
  props.motion !== false
    ? useComponentList(() => rawProps.motion, {
        key: 'toaster',
        part: 'toast',
        name: 'Toaster',
        look: { opacity: 0, y: 12 },
        leaving: 'hold',
        arranged: true,
      })
    : undefined
const toastsTransition = computed(() =>
  listMotion ? listMotion.transition : { name: 'ui-toast', css: !!props.motion },
)

defineSlots<{
  /** Replaces a toast's inner markup; the toaster still handles its positioning, stacking and swipe. */
  default(props: {
    entry: ToastEntry
    dismiss: () => void
    depth: number
    expanded: boolean
  }): unknown
  /** Draws the icon your way, for a set of your own: `entry.variant` and `entry.icon` say which. A
   * loading toast keeps its spinner, and a plain toast without an `icon` still has none. */
  icon(props: { entry: ToastEntry }): unknown
}>()

// This Toaster's own queue, so two Toasters never share slots or timers.
const queue = computed(() => useToastQueue(props.name))
// Empty until mounted, like the server render, so a toast shown during hydration can't make
// the browser's first render (list, heights, stack size) differ from the server's.
const mounted = shallowRef(false)
onMounted(() => (mounted.value = true))
const toasts = computed(() => (mounted.value ? queue.value.toasts : []))
const dismiss = (id: ToastId) => queue.value.dismiss(id)
const pauseAll = () => queue.value.pauseAll()
const resumeAll = () => queue.value.resumeAll()
const messages = useMessages({ toast: toastMessages, toaster: toasterMessages })

// Extracted to bypass oxfmt removing semicolon from multi-statement @click expression.
function onActionClick(entry: ToastEntry) {
  entry.action!.onClick()
  dismissCard(entry.id)
}
const themeScope = inject(themeScopeKey, undefined)
const visibility = useDocumentVisibility()
const toasterEl = shallowRef<HTMLElement | null>(null)
const groupKey = useId()
const registerToaster = transitionGroupRef(toasterEl, groupKey)
// A consumer's scoped CSS reaches the teleported list, its cards and their parts.
useOwnerScope(
  () => toasterEl.value,
  '.ui-toaster,.ui-toast,.ui-toast-icon,.ui-toast-content,.ui-toast-title,.ui-toast-description,.ui-toast-action,.ui-toast-close',
)

// Pinned toasts sit in their own section past the stack; only the stack collapses and queues.
const stack = computed(() => toasts.value.filter((t) => !t.pinned))
const pinned = computed(() => toasts.value.filter((t) => t.pinned))
const visible = computed(() => stack.value.slice(-props.maxVisible))
// Pinned cards render last so they layer above the stack while it expands into them.
const rendered = computed(() => [...visible.value, ...pinned.value])

// `states`: a toast moving into a variant (a promise toast landing on success or error) plays
// that state on its parts. The player loads only when states are set.
const motionSettings = inject(motionSettingsKey, undefined)
const ownMotion = () =>
  (typeof rawProps.motion === 'object' ? rawProps.motion : style?.value?.toaster) as
    | Exclude<ToasterMotion, boolean>
    | undefined
let toastStates: import('../../motion/toastStates').ToastStates | undefined
watch(
  () =>
    props.motion !== false && ownMotion()?.states
      ? rendered.value.map((e) => `${e.id}:${e.variant}`).join('|')
      : '',
  async (key) => {
    if (!key) return
    toastStates ??= (await loadToastStates()).createToastStates()
    // Under its own: the style's `toaster`, the style's, then the app's (ConfigProvider `{ spring }`).
    const fallback =
      (style?.value?.toaster?.spring as Spring | undefined) ??
      style?.value?.spring ??
      motionSettings?.value.spring
    toastStates.sync(
      rendered.value,
      cardEls,
      ownMotion()!,
      springOf(fallback) as Spring | undefined,
    )
  },
  { flush: 'post' },
)
onScopeDispose(() => toastStates?.dispose())

const isBottom = computed(() => props.position.startsWith('bottom'))
const yPos = computed(() => props.position.split('-')[0])
const xPos = computed(() => props.position.split('-')[1])

// Track heights with ResizeObserver to detect post-mount reflows and webfont loads.
// Maps, not objects: object keys would merge a custom id '3' with the automatic id 3.
const heights = reactive(new Map<ToastId, number>())
const resizeObservers = new Map<ToastId, ResizeObserver>()

// Collapsed back cards are forced to the front card's height (inline block-size), so only
// record natural heights while a card is unforced and not mid height-transition.
const heightTransitions = new Set<ToastId>()
const cardEls = new Map<ToastId, HTMLElement>()
function recordHeight(id: ToastId, el: HTMLElement, h = el.offsetHeight) {
  if (el.style.blockSize || heightTransitions.has(id)) return
  // Whole pixels, so a mount-time read and a ResizeObserver read of the same card agree.
  if (h > 0) heights.set(id, Math.round(h))
}

function registerCard(id: ToastId, el: Element | null) {
  if (!(el instanceof HTMLElement)) return
  cardEls.set(id, el)
  if (resizeObservers.has(id)) return
  const observer = new ResizeObserver(([entry]) => {
    recordHeight(id, el, entry.borderBoxSize?.[0]?.blockSize ?? el.offsetHeight)
  })
  observer.observe(el)
  resizeObservers.set(id, observer)
}

function onCardTransition(id: ToastId, event: TransitionEvent, running: boolean) {
  if (event.target !== event.currentTarget) return
  if (event.propertyName !== 'block-size' && event.propertyName !== 'height') return
  if (running) {
    heightTransitions.add(id)
  } else {
    heightTransitions.delete(id)
    recordHeight(id, event.currentTarget as HTMLElement)
  }
}

function depthOf(id: ToastId) {
  const i = visible.value.findIndex((t) => t.id === id)
  return i === -1 ? 0 : visible.value.length - 1 - i
}

const frontHeight = computed<number | undefined>(() => {
  const front = visible.value[visible.value.length - 1]
  return front ? heights.get(front.id) : undefined
})

const stackHeight = computed(() => {
  if (visible.value.length === 0) return 0
  if (expanded.value) {
    return visible.value.reduce((sum, t) => sum + (heights.get(t.id) ?? 56) + props.gap, -props.gap)
  }
  return frontHeight.value ?? 56
})

// Where the pinned section starts: past the stack and the back cards peeking out of it.
const pinnedStart = computed(() => {
  if (visible.value.length === 0) return 0
  const peek = expanded.value ? 0 : Math.min(visible.value.length - 1, 3) * props.gap
  return stackHeight.value + peek + props.gap
})

// Position:absolute cards collapse parent; set explicit height to catch pointerleave.
const toasterHeight = computed(() => {
  if (pinned.value.length === 0) return stackHeight.value
  return pinned.value.reduce(
    (sum, t) => sum + (heights.get(t.id) ?? 56) + props.gap,
    pinnedStart.value - props.gap,
  )
})

const { el: containerEl } = useDOMTarget(() => props.container ?? null, false, true)
const contained = computed(() => containerEl.value !== null)
// teleportTo has no default of its own, so an explicit teleportTo="body" is still
// distinguishable from never setting it, and can win over container either way.
// || not ??: an empty string is never a valid Teleport target, so it should fall
// through the same as unset instead of reaching document.querySelector('').
const teleportTarget = computed<string | HTMLElement>(
  () => props.teleportTo || containerEl.value || 'body',
)
// Inside a container the live region spans it, so the stack's inset is measured from the
// container's edges; pointer events pass through it to the content underneath.
const sectionStyle = computed(() => {
  const style: Record<string, string> = { position: 'absolute' }
  if (contained.value) Object.assign(style, { inset: '0', pointerEvents: 'none' })
  return style
})

// Inlined for structural correctness (position:fixed needs explicit inset); themeable via CSS variables.
const rootStyle = computed(() => {
  const offset = 'var(--ui-toast-offset, 1rem)'
  // On the screen, stay clear of the notch and the home indicator in an app
  // that draws under them (viewport-fit=cover); the insets are 0 otherwise.
  const edge = (side: string) =>
    contained.value ? offset : `calc(${offset} + env(safe-area-inset-${side}, 0px))`
  const style: Record<string, string> = {
    position: contained.value ? 'absolute' : 'fixed',
    zIndex: 'var(--ui-z-toast, 60)',
    blockSize: `${toasterHeight.value}px`,
    [isBottom.value ? 'insetBlockEnd' : 'insetBlockStart']: edge(isBottom.value ? 'bottom' : 'top'),
  }
  if (contained.value) style.pointerEvents = 'auto'
  if (xPos.value === 'center') {
    // `translate` has no inline axis, so the edge it works from is the physical one too.
    style.left = '50%'
    style.translate = '-50% 0'
  } else {
    style[xPos.value === 'left' ? 'insetInlineStart' : 'insetInlineEnd'] = edge(xPos.value)
  }
  return style
})

const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.toaster,
  () => props.ui,
)
const rootPart = computed(() =>
  resolveUiPart(cx, themedUi()?.root, 'ui-toaster', `ui-toaster--${props.position}`),
)
function toastPart(variant: string) {
  return resolveUiPart(cx, themedUi()?.toast, 'ui-toast', `ui-toast--${variant}`)
}
// Parts that follow only the theme and `ui`, resolved in one pass.
const uiParts = computed(() => {
  const ui = themedUi()
  return {
    icon: resolveUiPart(cx, ui?.icon, 'ui-toast-icon'),
    content: resolveUiPart(cx, ui?.content, 'ui-toast-content'),
    title: resolveUiPart(cx, ui?.title, 'ui-toast-title'),
    description: resolveUiPart(cx, ui?.description, 'ui-toast-description'),
    action: resolveUiPart(cx, ui?.action, 'ui-toast-action'),
    close: resolveUiPart(cx, ui?.close, 'ui-toast-close'),
  }
})

// Oldest pinned toast sits nearest the stack, so a new one never moves the ones already shown.
function pinnedOffsetOf(id: ToastId) {
  let offset = pinnedStart.value
  for (const t of pinned.value) {
    if (t.id === id) break
    offset += (heights.get(t.id) ?? 56) + props.gap
  }
  return offset
}

function offsetOf(id: ToastId) {
  const i = visible.value.findIndex((t) => t.id === id)
  if (i === -1) return 0
  let offset = 0
  for (let j = i + 1; j < visible.value.length; j++) {
    offset += (heights.get(visible.value[j].id) ?? 56) + props.gap
  }
  return offset
}

// Hover and focus open the stack and pause timers; `expand` only keeps it open.
const interacting = shallowRef(false)
const expanded = computed(() => props.expand || interacting.value)
const hovered = shallowRef(false)
const focusWithin = shallowRef(false)
function openStack() {
  if (interacting.value) return
  interacting.value = true
  pauseAll()
}
function closeStack() {
  if (!interacting.value || hovered.value || focusWithin.value) return
  interacting.value = false
  if (visibility.value !== 'hidden') resumeAll()
}
function onToasterEnter() {
  hovered.value = true
  openStack()
}
function onToasterLeave(event: PointerEvent) {
  if (activeSwipeId.value != null) return
  // A finger leaves as it lifts, so a tap opens the stack until the next press somewhere else.
  if (event.pointerType === 'touch' && visible.value.length > 1) return void (tapped.value = true)
  hovered.value = false
  closeStack()
}
const tapped = shallowRef(false)
// Down to one, there's no stack to hold open.
watch(
  () => tapped.value && visible.value.length > 1,
  (on, _, onCleanup) => {
    if (!on) return void (tapped.value = false)
    const elsewhere = (event: PointerEvent) => {
      if (!toasterEl.value?.contains(event.target as Node)) tapped.value = false
    }
    window.addEventListener('pointerdown', elsewhere, true)
    onCleanup(() => {
      window.removeEventListener('pointerdown', elsewhere, true)
      hovered.value = false
      closeStack()
    })
  },
)
// Where focus came from, so dismissing the last toast by keyboard can hand it back.
let returnFocusEl: HTMLElement | null = null
// Collapsed back cards hide their content, so keyboard focus expands the stack too.
function onToasterFocusIn(event: FocusEvent) {
  if (!focusWithin.value) {
    const from = event.relatedTarget
    returnFocusEl = from instanceof HTMLElement && !toasterEl.value?.contains(from) ? from : null
  }
  focusWithin.value = true
  openStack()
}
function onToasterFocusOut(event: FocusEvent) {
  const next = event.relatedTarget as Node | null
  if (next && toasterEl.value?.contains(next)) return
  focusWithin.value = false
  closeStack()
}

// A keyboard dismissal moves focus to a neighbouring toast so it doesn't drop to <body>.
function dismissCard(id: ToastId) {
  const card = cardEls.get(id)
  const index = rendered.value.findIndex((t) => t.id === id)
  if (index !== -1 && card?.contains(document.activeElement) && focusIsFromKeyboard()) {
    const neighbour = rendered.value[index + 1] ?? rendered.value[index - 1]
    const el = neighbour && cardEls.get(neighbour.id)
    const target =
      (el && (el.querySelector<HTMLElement>('.ui-toast-close') ?? getFocusable(el)[0])) ||
      (returnFocusEl?.isConnected ? returnFocusEl : undefined)
    target?.focus()
  }
  dismiss(id)
}

function cardStyle(id: ToastId, index: number, isPinned: boolean) {
  const depth = isPinned ? 0 : Math.min(depthOf(id), 3)
  const sign = isBottom.value ? -1 : 1
  // Collapsed: fixed lift per depth (peek only); expanded: cumulative height.
  const offsetPx = isPinned ? pinnedOffsetOf(id) : expanded.value ? offsetOf(id) : depth * props.gap
  const stackY = sign * offsetPx
  const swipeX = swipeState.get(id)?.x ?? 0
  const swipeY = swipeState.get(id)?.y ?? 0
  const style: Record<string, string | number> = {
    [isBottom.value ? 'insetBlockEnd' : 'insetBlockStart']: '0',
    zIndex: index,
    // Structural: use translate (independent property) to compose with CSS-driven enter/exit transform.
    position: 'absolute',
    insetInline: '0',
    touchAction: 'none',
    translate: `${swipeX}px ${stackY + swipeY}px`,
    '--toast-scale': expanded.value ? 1 : 1 - depth * 0.045,
    '--toast-opacity': expanded.value || depth === 0 ? 1 : 1 - depth * 0.3,
  }
  // Sonner's collapsed stack: back cards take the front card's height so each one peeks by
  // exactly `gap`, however tall or short its own content is.
  const frontH = frontHeight.value
  // Only once its own height is known: a toast arriving behind the front one renders at its
  // natural height first, so opening the stack uses real heights instead of a guess.
  if (!expanded.value && depth > 0 && frontH != null && heights.has(id)) {
    style.blockSize = `${frontH}px`
  }
  return style
}

interface SwipeState {
  x: number
  y: number
  swiping: boolean
  swipeOut: boolean
  direction: 'left' | 'right' | 'up' | 'down' | null
}
const swipeState = reactive(new Map<ToastId, SwipeState>())
const pointerStart = new Map<ToastId, { x: number; y: number; time: number }>()
const swipeAxis = new Map<ToastId, 'x' | 'y' | null>()
const activeSwipeId = shallowRef<ToastId | null>(null)

// The move and release maths (toastSwipe.ts) arrive as the Toaster mounts, long before a swipe.
let swipe: ReturnType<typeof import('../../composables/toastSwipe').createToastSwipe> | undefined
onMounted(
  () =>
    void loadToastSwipe().then(
      (kit) =>
        (swipe = kit.createToastSwipe({
          swipeState,
          pointerStart,
          swipeAxis,
          activeSwipeId,
          bottom: () => isBottom.value,
          dismiss: (id) => dismiss(id),
          settle: () => !interacting.value && resumeAll(),
        })),
    ),
)

function onPointerDown(id: ToastId, event: PointerEvent) {
  if (event.button === 2) return
  const target = event.target as HTMLElement
  if (target.closest('button')) return // avoid swipe from close/action button.
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  pointerStart.set(id, { x: event.clientX, y: event.clientY, time: performance.now() })
  swipeAxis.set(id, null)
  activeSwipeId.value = id
}

const onPointerMove = (id: ToastId, event: PointerEvent) => swipe?.move(id, event)
const onPointerUp = (id: ToastId) => swipe?.up(id)

watch(
  () => toasts.value.map((t) => t.id),
  (ids) => {
    const live = new Set(ids)
    for (const key of heights.keys()) {
      if (!live.has(key)) heights.delete(key)
    }
    for (const key of swipeState.keys()) {
      if (!live.has(key)) swipeState.delete(key)
    }
    for (const id of heightTransitions) {
      if (!live.has(id)) heightTransitions.delete(id)
    }
    for (const id of cardEls.keys()) {
      if (!live.has(id)) cardEls.delete(id)
    }
    for (const [id, observer] of resizeObservers) {
      if (!live.has(id)) {
        observer.disconnect()
        resizeObservers.delete(id)
      }
    }
  },
) // Clean up heights/swipe state/observers when toasts leave the queue.
onScopeDispose(() => {
  for (const observer of resizeObservers.values()) observer.disconnect()
  resizeObservers.clear()
})

// Pause timers when tab is hidden; useToastQueue tracks remaining time.
watch(visibility, (visibilityState) => {
  if (visibilityState === 'hidden') pauseAll()
  else if (!interacting.value) resumeAll()
})

// Toasts past maxVisible aren't on screen yet, so their timers wait until they are.
watch(
  () => stack.value.slice(0, Math.max(0, stack.value.length - props.maxVisible)).map((t) => t.id),
  (ids) => queue.value.setWaiting(ids, !interacting.value && visibility.value !== 'hidden'),
  { immediate: true },
)
// On a new `name`, the old queue's toasts stop waiting on this Toaster.
watch(queue, (next, prev) => {
  release(prev)
  if (interacting.value || visibility.value === 'hidden') next.pauseAll()
})
// A queue left paused would hold every later toast sent to it, even under a new Toaster.
function release(old: ReturnType<typeof useToastQueue>) {
  old.setWaiting([], false)
  old.resumeAll()
}
onScopeDispose(() => release(queue.value))

defineExpose({
  /** The toast list (`<ol>`) element, inside the live region. */
  toasterEl,
})
</script>
