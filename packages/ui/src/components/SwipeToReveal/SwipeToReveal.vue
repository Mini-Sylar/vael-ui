<template>
  <div
    ref="root"
    :class="rootPart.class"
    :style="[rootStyle, rootPart.style]"
    :data-open-side="openSide || undefined"
    :data-dragging="isDragging || undefined"
    :data-revealed="shown !== 0 || undefined"
    :data-motion="props.motion ? undefined : 'off'"
    :data-reveal-scale="revealScaleOn || undefined"
    :aria-disabled="disabled || undefined"
    v-bind="attrs"
    @focusout="onFocusout"
  >
    <div
      v-if="hasLeading"
      ref="leadingActionsEl"
      :class="uiParts.actions.class"
      :style="[{ '--ui-swipe-reveal-progress': leadingProgress }, uiParts.actions.style]"
      data-side="leading"
      :data-shut="leadingProgress === 0 || undefined"
      @focusin="onActionsFocus($event, 'leading')"
    >
      <slot
        name="leading-actions"
        :open="openSide === 'leading'"
        :close="close"
        :progress="leadingProgress"
      />
    </div>
    <div
      ref="contentEl"
      :class="uiParts.content.class"
      :style="[{ transform: `translateX(${rtl ? -shown : shown}px)` }, uiParts.content.style]"
      @pointerdown="onPointerdown"
      @click.capture="onContentClick"
    >
      <slot :open="open" :open-side="openSide" :reveal="reveal" :close="close" />
    </div>
    <div
      v-if="hasTrailing"
      ref="trailingActionsEl"
      :class="uiParts.actions.class"
      :style="[{ '--ui-swipe-reveal-progress': trailingProgress }, uiParts.actions.style]"
      data-side="trailing"
      :data-shut="trailingProgress === 0 || undefined"
      @focusin="onActionsFocus($event, 'trailing')"
    >
      <slot
        name="trailing-actions"
        :open="openSide === 'trailing'"
        :close="close"
        :progress="trailingProgress"
      />
    </div>
  </div>
</template>

<!-- Swipe-to-reveal primitive. Either or both edges (#leading-actions / #trailing-actions, drag
     direction picks); actions stay in the DOM for a11y, in screen order; tap-to-close is capture-phase. -->
<script setup lang="ts">
import type { ElementAttrs } from '../../attrs'
import { useModelProp } from '../../composables/useModelProp'
import './SwipeToReveal.css'
import { withProviderDefaults } from '../../config'
import '../shared/tokens.css'
import '../../motion/timing.css'
import {
  computed,
  inject,
  onMounted,
  shallowRef,
  useAttrs,
  useSlots,
  useTemplateRef,
  watch,
} from 'vue'
import { watchResize } from '../../composables/watchResize'
import { useComponentHaptic } from '../../composables/componentHaptic'
import { useSwipeReveal } from '../../composables/useSwipeReveal'
import type { SwipeRevealSide } from '../../composables/useSwipeReveal'
import { useClassMerge, resolveUiPart } from '../../classes'
import type { UiPartValue } from '../../classes'
import { useThemedUi } from '../../theme'
import { useStateMotion } from '../../motion/useStateMotion'
import { motionSettingsKey, useMotionStyle } from '../../motion/context'
import { useSpringValue } from '../../motion/useSpringValue'
import { getFocusable, isRtl } from '../../composables/dom'
import type { Spring, SwipeToRevealMotion } from '../../motion/types'
import { DEFAULT_SPRING, springOf } from '../../motion/springNames'

defineOptions({ inheritAttrs: false })

const attrs = useAttrs()
const slots = useSlots()

const rawProps = withDefaults(
  defineProps<
    {
      /** Blocks swiping. `reveal()`, `close()` and `v-model:open` still work. @default false */
      disabled?: boolean
      /**
       * How it moves: its appearance (`{ initial: { root: { opacity: 0, y: 4 } } }`) and its states
       * (`{ states: { open: { actions: { opacity: 1 } } } }`). The built-in release and settle
       * transition plays unless it's `false`, so you can drive the settle yourself.
       * @default true
       */
      motion?: SwipeToRevealMotion
      /** Grows the actions panel in from its edge as it opens. A number from 0 to 1 sets the starting scale.
       * `false` turns it off.
       * @default true
       */
      revealScale?: boolean | number
      /** Class and style overrides for each part. */
      ui?: Partial<{ root: UiPartValue; content: UiPartValue; actions: UiPartValue }>
    } & {
      /**
       * Whether an action panel is open. Setting it `true` opens the trailing edge, or the leading one if it's the only edge.
       * @default false
       */
      open?: boolean
      /** Read to tell a `v-model:open` from a starting value. */
      'onUpdate:open'?: (value: boolean) => void
    } & /* @vue-ignore */ ElementAttrs<'disabled' | 'onChange'>
  >(),
  { open: undefined, disabled: false, motion: undefined, revealScale: true, ui: undefined },
)
const open = useModelProp<boolean>(
  rawProps,
  'open',
  (value) => emit('update:open', value),
  () => false,
)
const props = withProviderDefaults(rawProps, { motion: true })

const emit = defineEmits<{
  /** Fires once per settled interaction, with `open` and the open edge (or `null`). */
  change: [open: boolean, side: SwipeRevealSide | null]
  /** Fires when `open` changes (`v-model:open`). */
  'update:open': [value: boolean]
}>()

// Every actions slot stays mounted (visually clipped) so its buttons are always keyboard-reachable.
defineSlots<{
  /** Row content that slides to reveal the actions. */
  default(props: {
    open: boolean
    openSide: SwipeRevealSide | null
    reveal: (side?: SwipeRevealSide) => void
    close: () => void
  }): unknown
  /** Leading-edge actions (left in LTR). `progress` goes from 0 to 1 as this edge opens. */
  'leading-actions'(props: { open: boolean; close: () => void; progress: number }): unknown
  /** Trailing-edge actions (right in LTR). `progress` goes from 0 to 1 as this edge opens. */
  'trailing-actions'(props: { open: boolean; close: () => void; progress: number }): unknown
}>()

const hasLeading = computed(() => !!slots['leading-actions'])
const hasTrailing = computed(() => !!slots['trailing-actions'])

const root = useTemplateRef<HTMLElement>('root')
const contentEl = useTemplateRef<HTMLElement>('contentEl')
const leadingActionsEl = useTemplateRef<HTMLElement>('leadingActionsEl')
const trailingActionsEl = useTemplateRef<HTMLElement>('trailingActionsEl')

// The actions' widths, kept by an observer so an open row follows a panel that resizes.
const leadingWidth = shallowRef<number>()
const trailingWidth = shallowRef<number>()
watchResize(leadingActionsEl, ([entry]) => (leadingWidth.value = widthOf(entry!)))
watchResize(trailingActionsEl, ([entry]) => (trailingWidth.value = widthOf(entry!)))
const widthOf = (entry: ResizeObserverEntry) =>
  entry.borderBoxSize?.[0]?.inlineSize ?? (entry.target as HTMLElement).offsetWidth
const haptic = useComponentHaptic()
const tick = () => haptic.impact('light')
const { isDragging, offset, openSide, onContentPointerdown, onContentClick, reveal, close } =
  useSwipeReveal(open, {
    leading: () => hasLeading.value,
    trailing: () => hasTrailing.value,
    // Measured directly until the observer's first (async) report.
    leadingWidth: () => leadingWidth.value ?? leadingActionsEl.value?.offsetWidth ?? 0,
    trailingWidth: () => trailingWidth.value ?? trailingActionsEl.value?.offsetWidth ?? 0,
    disabled: () => props.disabled,
    onCommit: (side) => {
      tick()
      emit('change', side !== null, side)
    },
  })

const parts = useStateMotion({
  key: 'swipeToReveal',
  mainPart: 'root',
  motion: () => props.motion,
  root: () => root.value,
  selectors: {
    root: '.ui-swipe-reveal',
    content: '.ui-swipe-reveal-content',
    actions: '.ui-swipe-reveal-actions',
  },
  states: () => ({ open: openSide.value !== null, dragging: isDragging.value }),
})

// Tabbing into a closed row's actions reveals them, so the focused button is
// visible; tabbing out of the row closes what focus opened.
let openedByFocus = false
let focusedBefore: HTMLElement | null = null
function onActionsFocus(event: FocusEvent, side: SwipeRevealSide) {
  const from = event.relatedTarget as HTMLElement | null
  if (contentEl.value?.contains(from)) focusedBefore = from
  if (openSide.value === side) return
  openedByFocus = true
  reveal(side)
}
function onFocusout(event: FocusEvent) {
  if (!openedByFocus) return
  if (root.value?.contains(event.relatedTarget as Node | null)) return
  openedByFocus = false
  close()
}
// Escape in an open row closes only the row: on the window, before a Dialog's layer stack sees it.
function onKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return
  if (!root.value?.contains(event.target as Node | null)) return
  event.preventDefault()
  event.stopPropagation()
  openedByFocus = false
  // Focus on an action would be left on something you can't see.
  if (!contentEl.value?.contains(event.target as Node)) {
    ;(focusedBefore ?? getFocusable(contentEl.value!)[0])?.focus()
  }
  close()
}
// Like a native list row, a press anywhere else, another row included, closes an open row.
function onOutsidePointerdown(event: PointerEvent) {
  if (root.value?.contains(event.target as Node | null)) return
  openedByFocus = false
  close()
}
watch(
  openSide,
  (side, _, onCleanup) => {
    if (side === null || typeof window === 'undefined') return
    window.addEventListener('keydown', onKeydown, true)
    window.addEventListener('pointerdown', onOutsidePointerdown, true)
    onCleanup(() => {
      window.removeEventListener('keydown', onKeydown, true)
      window.removeEventListener('pointerdown', onOutsidePointerdown, true)
    })
  },
  { immediate: true },
)

// Right to left, the logical offset runs the other way on screen.
const rtl = shallowRef(false)
onMounted(() => (rtl.value = isRtl(root.value)))
function onPointerdown(event: PointerEvent) {
  rtl.value = isRtl(root.value)
  onContentPointerdown(event)
}

// Where the row is on screen: with the finger while dragging, then on a spring to where it
// settles, so the progress below is what you see, not where it's going.
// Yours, the style's `swipeToReveal`, the style's, then the app's (ConfigProvider `{ spring }`).
const style = useMotionStyle()
const settings = inject(motionSettingsKey, undefined)
const own = typeof rawProps.motion === 'object' ? (rawProps.motion.spring as Spring) : undefined
const {
  value: shown,
  set: glide,
  jump,
} = useSpringValue(offset.value, {
  ...springOf(
    own ??
      (style?.value?.swipeToReveal?.spring as Spring | undefined) ??
      style?.value?.spring ??
      settings?.value.spring ??
      DEFAULT_SPRING,
  ),
  epsilon: 0.1,
})
watch(offset, (next) => (isDragging.value || !props.motion ? jump(next) : glide(next)), {
  flush: 'sync',
})

// 0 → 1: how far each edge is revealed on screen. Exposed for consumer-driven effects; also
// drives the opt-in `revealScale` grow-in.
const clamp01 = (n: number) => Math.min(1, Math.max(0, n))
const leadingProgress = computed(() =>
  leadingWidth.value ? clamp01(shown.value / leadingWidth.value) : 0,
)
const trailingProgress = computed(() =>
  trailingWidth.value ? clamp01(-shown.value / trailingWidth.value) : 0,
)

const revealScaleOn = computed(() => props.revealScale !== false)
const rootStyle = computed(() =>
  typeof props.revealScale === 'number'
    ? { '--ui-swipe-reveal-scale-from': String(props.revealScale) }
    : undefined,
)

const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.swipeToReveal,
  () => props.ui,
)
const rootPart = computed(() =>
  resolveUiPart(
    cx,
    themedUi()?.root,
    'ui-swipe-reveal',
    props.disabled && 'ui-swipe-reveal--disabled',
  ),
)
// Parts that follow only the theme and `ui`, resolved in one pass.
const uiParts = computed(() => {
  const ui = themedUi()
  return {
    content: resolveUiPart(cx, ui?.content, 'ui-swipe-reveal-content'),
    actions: resolveUiPart(cx, ui?.actions, 'ui-swipe-reveal-actions'),
  }
})

defineExpose({
  /** Root element. */
  el: root,
  /** Sliding content element. */
  contentEl,
  /** Leading actions panel (null without `#leading-actions`). */
  leadingActionsEl,
  /** Trailing actions panel (null without `#trailing-actions`). */
  trailingActionsEl,
  /** Whether you're swiping. Taps don't count. */
  isDragging,
  /** Which edge is open, or `null` when closed. */
  openSide,
  /** Reveal progress of the leading edge, from 0 to 1, as it is on screen. */
  leadingProgress,
  /** Reveal progress of the trailing edge, from 0 to 1, as it is on screen. */
  trailingProgress,
  /** Opens an edge. Without `side`, it opens the trailing edge, or the leading one if it's the only edge. */
  reveal,
  /** Closes the open edge. */
  close,
  /** Its elements by part name, for your own animation; a repeated part is an array. */
  get parts() {
    return parts()
  },
})
</script>
