<template>
  <div
    ref="root"
    :class="uiParts.root.class"
    :style="uiParts.root.style"
    :data-state="state"
    :data-self-scroll="ownsScroll ? '' : undefined"
    v-bind="attrs"
  >
    <div
      ref="zoneEl"
      :class="uiParts.zone.class"
      :style="[zoneStyle, uiParts.zone.style]"
      :data-state="shown"
      aria-hidden="true"
    >
      <div class="ui-pull-to-refresh-center" :style="centerStyle">
        <div :class="uiParts.indicator.class" :style="uiParts.indicator.style">
          <slot name="indicator" :state="shown" :progress="progress" :pull-distance="pullDistance">
            <div :class="uiParts.bubble.class" :style="[bubbleStyle, uiParts.bubble.style]">
              <svg
                v-if="shown === 'idle' || shown === 'pulling' || shown === 'ready'"
                :class="uiParts.arrow.class"
                :style="[arrowStyle, uiParts.arrow.style]"
                viewBox="0 0 16 16"
                width="16"
                height="16"
                aria-hidden="true"
                fill="none"
              >
                <path
                  d="M8 2v10M3.5 8L8 12.5L12.5 8"
                  stroke="currentColor"
                  stroke-width="1.5"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
              <LoaderMark v-else-if="shown === 'loading'" />
              <svg v-else viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none">
                <path
                  d="M3 8.5l3.5 3.5L13 5"
                  stroke="currentColor"
                  stroke-width="1.5"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
            </div>
            <span :class="uiParts.label.class" :style="uiParts.label.style">{{ labelText }}</span>
          </slot>
        </div>
      </div>
    </div>
    <div :class="uiParts.track.class" :style="[uiParts.track.style, trackStyle]"><slot /></div>
    <!-- Always mounted: a live region created on demand isn't reliably read out. -->
    <span class="ui-pull-to-refresh-status" role="status" aria-live="polite">{{ statusText }}</span>
  </div>
</template>

<script lang="ts">
import type { UiPartValue } from '../../classes'
import type { PullToRefreshMotion } from '../../motion/types'

export interface PullToRefreshProps {
  /**
   * Runs when you release a pull past `threshold`. The spinner shows until its promise settles.
   * Return `false`, or a promise of it, to close without saying "Updated"; a rejection does too.
   */
  onRefresh: () => boolean | void | Promise<boolean | void>
  /** How far you pull, in pixels, before the refresh triggers. */
  threshold?: number
  /** Maximum pull distance in pixels; the pull stops growing past it. */
  maxPull?: number
  /**
   * Existing scroll container to detect pulls on. Unset, the root itself scrolls. Boxes inside that
   * scroll on their own need nothing: a pull starts only when every box under the finger is at its top.
   */
  scrollEl?: HTMLElement | { el: HTMLElement | null } | null
  /**
   * How it moves: its appearance (`{ initial: { indicator: { opacity: 0 } } }`) and its states
   * (`{ states: { refreshing: { indicator: { scale: '1.1' } } } }`). `false` skips the settle and
   * indicator transitions; animate the `#indicator` slot or exposed `zoneEl` yourself. The live
   * pull still tracks your finger. @default true
   */
  motion?: PullToRefreshMotion
  /** Class and style overrides for each part. */
  ui?: Partial<{
    root: UiPartValue
    zone: UiPartValue
    indicator: UiPartValue
    bubble: UiPartValue
    label: UiPartValue
    /** The arrow in the bubble, turning as you pull. */
    arrow: UiPartValue
    /** The box around your content, which slides down as you pull. */
    track: UiPartValue
  }>
}
</script>

<!-- Custom #indicator animations go inside slot content, not zone (which owns its transform) -->
<script setup lang="ts">
import type { ElementAttrs } from '../../attrs'
import { elementOf, prefersReducedMotion } from '../../composables/dom'
import { withProviderDefaults } from '../../config'
import './PullToRefresh.css'
import '../shared/tokens.css'
import '../../motion/timing.css'
import '../shared/loader-spinner.css'
import LoaderMark from '../internal/LoaderMark.vue'
import { computed, nextTick, shallowRef, useAttrs, useTemplateRef, watch } from 'vue'
import { useComponentHaptic } from '../../composables/componentHaptic'
import { usePullToRefresh } from '../../composables/usePullToRefresh'
import { useFocusableScroller } from '../../composables/useFocusableScroller'
import type { PullToRefreshState } from '../../composables/usePullToRefresh'
import { useMessages, pullToRefreshMessages } from '../../messages'
import { useClassMerge, resolveUiPart } from '../../classes'
import { useThemedUi } from '../../theme'
import { useStateMotion } from '../../motion/useStateMotion'

defineOptions({ inheritAttrs: false })

const attrs = useAttrs()

const rawProps = withDefaults(defineProps<PullToRefreshProps & /* @vue-ignore */ ElementAttrs>(), {
  motion: undefined,
})
const props = withProviderDefaults(rawProps, { motion: true })

defineSlots<{
  /** Scrollable content. */
  default(): unknown
  /** Replaces the default arrow, spinner and label shown in the pull zone. */
  indicator(props: { state: PullToRefreshState; progress: number; pullDistance: number }): unknown
}>()

const unwrapEl = elementOf

// No CSS transitions when turned off, or when the user prefers reduced motion.
function noMotion(): boolean {
  return props.motion === false || prefersReducedMotion()
}

const root = useTemplateRef<HTMLElement>('root')
const zoneEl = useTemplateRef<HTMLElement>('zoneEl')
// Own scrolling only when the consumer hasn't handed us an existing scroll box — dropping this
// into an already-scrollable layout shouldn't force that layout to restructure around our root.
const ownsScroll = computed(() => props.scrollEl === undefined)
useFocusableScroller(root, ownsScroll)
const scrollEl = computed(() =>
  ownsScroll.value ? root.value : unwrapEl(props.scrollEl, 'PullToRefresh scrollEl'),
)

const messages = useMessages({ pullToRefresh: pullToRefreshMessages })

const { state, pullDistance, progress, refresh } = usePullToRefresh({
  scrollEl,
  onRefresh: () => props.onRefresh(),
  maxPull: () => props.maxPull,
  threshold: () => props.threshold,
})

// What the indicator shows: after a refresh it keeps its tick (or spinner) until the zone has slid
// shut, not back to the arrow in plain sight.
const shown = shallowRef(state.value)
watch(state, async (now, was) => {
  if (now !== 'idle' || was === 'pulling') return void (shown.value = now)
  await nextTick()
  await Promise.allSettled(zoneEl.value?.getAnimations().map((run) => run.finished) ?? [])
  if (state.value === 'idle') shown.value = 'idle'
})

const live = computed(() => state.value === 'pulling' || state.value === 'ready')

const parts = useStateMotion({
  key: 'pullToRefresh',
  mainPart: 'root',
  motion: () => props.motion,
  root: () => root.value,
  selectors: { root: '.ui-pull-to-refresh-root', indicator: '.ui-pull-to-refresh-indicator' },
  states: () => ({ pulling: live.value, refreshing: state.value === 'loading' }),
})
// A tick as the pull passes the point where letting go refreshes.
const haptic = useComponentHaptic()
const tick = () => haptic.impact('light')
watch(state, (next) => next === 'ready' && tick())

const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.pullToRefresh,
  () => props.ui,
)

// Parts that follow only the theme and `ui`, resolved in one pass.
const uiParts = computed(() => {
  const ui = themedUi()
  return {
    root: resolveUiPart(cx, ui?.root, 'ui-pull-to-refresh-root'),
    zone: resolveUiPart(cx, ui?.zone, 'ui-pull-to-refresh-zone'),
    indicator: resolveUiPart(cx, ui?.indicator, 'ui-pull-to-refresh-indicator'),
    bubble: resolveUiPart(cx, ui?.bubble, 'ui-pull-to-refresh-bubble'),
    label: resolveUiPart(cx, ui?.label, 'ui-pull-to-refresh-label'),
    arrow: resolveUiPart(cx, ui?.arrow, 'ui-pull-to-refresh-arrow'),
    track: resolveUiPart(cx, ui?.track, 'ui-pull-to-refresh-track'),
  }
})

// The pull moves by transform alone: the content slides down, the zone (a fixed height, clipped
// at the content's edge) slides with it, and the indicator stays centred in the gap.
const zoneSize = computed(() => (props.maxPull ?? 80) + 200)
const still = computed(() => (live.value || noMotion() ? 'none' : undefined))
const zoneStyle = computed(() => ({
  blockSize: `${zoneSize.value}px`,
  transform: `translateY(${pullDistance.value - zoneSize.value}px)`,
  visibility: pullDistance.value ? undefined : ('hidden' as const),
  transition: still.value,
}))
const centerStyle = computed(() => ({
  transform: `translateY(${(zoneSize.value - pullDistance.value) / 2}px)`,
  transition: still.value,
}))
const trackStyle = computed(() => ({
  transform: pullDistance.value ? `translateY(${pullDistance.value}px)` : undefined,
  transition: still.value,
}))

const bubbleStyle = computed(() => {
  if (shown.value === 'loading' || shown.value === 'done') {
    return { transform: 'scale(1)', opacity: 1, transition: noMotion() ? 'none' : undefined }
  }
  const p = progress.value
  return {
    transform: `scale(${0.65 + 0.35 * p})`,
    opacity: 0.3 + 0.7 * p,
    transition: live.value || noMotion() ? 'none' : undefined,
  }
})

const arrowStyle = computed(() => ({
  transform: shown.value === 'ready' ? 'rotate(180deg)' : 'rotate(0deg)',
  transition: noMotion() ? 'none' : undefined,
}))

const labelText = computed(() => {
  switch (shown.value) {
    case 'ready':
      return messages.value.pullToRefresh.release
    case 'loading':
      return messages.value.pullToRefresh.refreshing
    case 'done':
      return messages.value.pullToRefresh.updated
    default:
      return messages.value.pullToRefresh.pull
  }
})

// The zone is aria-hidden, so the refresh is read from here instead.
const statusText = computed(() =>
  state.value === 'loading'
    ? messages.value.pullToRefresh.refreshing
    : state.value === 'done'
      ? messages.value.pullToRefresh.updated
      : '',
)

defineExpose({
  /** Root element. */
  el: root,
  /** The pull zone above the content; it slides down with the pull. */
  zoneEl,
  /** Current phase: `'idle'`, `'pulling'`, `'ready'`, `'loading'` or `'done'`. */
  state,
  /** Pull distance as a fraction of `threshold`, from 0 to 1. */
  progress,
  /** Starts a refresh without a pull. No-op while one is already running. */
  refresh,
  /** Its elements by part name, for your own animation; a repeated part is an array. */
  get parts() {
    return parts()
  },
})
</script>
