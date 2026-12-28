<template>
  <nav
    ref="root"
    :class="rootPart.class"
    :style="rootPart.style"
    :aria-label="messages.pagination.label"
    v-bind="attrs"
  >
    <ul ref="list" :class="uiParts.list.class" :style="uiParts.list.style">
      <!-- An <li>, since a <ul> may only hold list items; role="presentation"
           keeps it out of the list's item count. -->
      <li
        ref="hoverEl"
        class="ui-indicator ui-indicator--inline ui-pagination-hover"
        role="presentation"
        aria-hidden="true"
        :style="hoverStyle"
      />
      <li
        ref="indicatorEl"
        class="ui-pagination-indicator"
        role="presentation"
        aria-hidden="true"
        :style="indicator.style.value"
      />
      <li
        ref="labelsEl"
        class="ui-pagination-indicator-labels"
        role="presentation"
        aria-hidden="true"
        inert
      >
        <!-- A Button's markup, without a Button unless a shared button style animates it. -->
        <span
          v-for="{ key, item } in labelItems"
          :key="key"
          :class="item === null ? 'ui-pagination-labels-spacer' : undefined"
        >
          <span
            v-if="typeof item === 'string'"
            :class="uiParts.labelEllipsis.class"
            :style="uiParts.labelEllipsis.style"
            >…</span
          >
          <Button
            v-else-if="labelFace === null"
            :class="uiParts.label.class"
            :style="uiParts.label.style"
            icon
            size="sm"
            variant="ghost"
            tabindex="-1"
          >
            {{ item ?? '' }}
          </Button>
          <button
            v-else
            :class="[uiParts.label.class, labelFace.root.class]"
            :style="[uiParts.label.style, labelFace.root.style]"
            tabindex="-1"
            type="button"
            :data-motion="labelFace.motionOff ? 'off' : undefined"
          >
            <span :class="labelFace.inner.class" :style="labelFace.inner.style">
              <span
                v-if="labelFace.lean"
                :class="labelFace.label.class"
                :style="labelFace.label.style"
                >{{ item ?? '' }}</span
              >
              <template v-else>
                <span class="ui-button-loader" aria-hidden="true" data-idle="" />
                <span :class="labelFace.content.class" :style="labelFace.content.style">
                  <span :class="labelFace.label.class" :style="labelFace.label.style">{{
                    item ?? ''
                  }}</span>
                </span>
              </template>
            </span>
          </button>
        </span>
      </li>
      <li>
        <Button
          :class="[uiParts.navButton.class, isFirstPage && 'ui-button--disabled']"
          :style="uiParts.navButton.style"
          icon
          size="sm"
          variant="ghost"
          type="button"
          :aria-label="messages.pagination.first"
          :aria-disabled="isFirstPage || undefined"
          @click="goToPage(1)"
        >
          <svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true">
            <path
              d="M11 4l-4 4 4 4M6 4l-4 4 4 4"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        </Button>
      </li>
      <li>
        <Button
          :class="[uiParts.navButton.class, isFirstPage && 'ui-button--disabled']"
          :style="uiParts.navButton.style"
          icon
          size="sm"
          variant="ghost"
          type="button"
          :aria-label="messages.pagination.previous"
          :aria-disabled="isFirstPage || undefined"
          @click="goToPage(page - 1)"
        >
          <svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true">
            <path
              d="M10 4l-4 4 4 4"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        </Button>
      </li>

      <li v-for="item in pageItems" :key="item">
        <span
          v-if="typeof item !== 'number'"
          :class="uiParts.ellipsis.class"
          :style="uiParts.ellipsis.style"
          aria-hidden="true"
          >…</span
        >
        <Button
          v-else
          :class="pageButtonPart(item === page).class"
          :style="pageButtonPart(item === page).style"
          icon
          size="sm"
          variant="ghost"
          type="button"
          :aria-current="item === page ? 'page' : undefined"
          :aria-label="messages.pagination.page.replace('{page}', String(item))"
          @click="goToPage(item)"
        >
          {{ item }}
        </Button>
      </li>

      <li>
        <Button
          :class="[uiParts.navButton.class, isLastPage && 'ui-button--disabled']"
          :style="uiParts.navButton.style"
          icon
          size="sm"
          variant="ghost"
          type="button"
          :aria-label="messages.pagination.next"
          :aria-disabled="isLastPage || undefined"
          @click="goToPage(page + 1)"
        >
          <svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true">
            <path
              d="M6 4l4 4-4 4"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        </Button>
      </li>
      <li>
        <Button
          :class="[uiParts.navButton.class, isLastPage && 'ui-button--disabled']"
          :style="uiParts.navButton.style"
          icon
          size="sm"
          variant="ghost"
          type="button"
          :aria-label="messages.pagination.last"
          :aria-disabled="isLastPage || undefined"
          @click="goToPage(totalPages)"
        >
          <svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true">
            <path
              d="M5 4l4 4-4 4M10 4l4 4-4 4"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        </Button>
      </li>
    </ul>

    <Select
      v-if="pageSizeOptions && pageSizeOptions.length > 0"
      :class="uiParts.sizeSelect.class"
      :style="uiParts.sizeSelect.style"
      size="sm"
      :aria-label="messages.pagination.pageSize"
      :items="pageSizeItems"
      :model-value="pageSize"
      @update:model-value="onPageSizeChange"
    />
  </nav>
</template>

<!-- Uses MUI/PrimeVue sibling count algorithm for pagination layout. -->
<script setup lang="ts">
import type { ElementAttrs } from '../../attrs'
import { useModelProp } from '../../composables/useModelProp'
import './Pagination.css'
import { defaultsKey, withProviderDefaults } from '../../config'
import '../shared/tokens.css'
import '../../motion/timing.css'
import {
  computed,
  inject,
  onBeforeUnmount,
  onMounted,
  shallowRef,
  useAttrs,
  useTemplateRef,
  watch,
} from 'vue'
import { useMotionStyle } from '../../motion/context'
import Button from '../Button/Button.vue'
import Select from '../Select/Select.vue'
import type { SelectItemData } from '../Select/Select.vue'
import { useClassMerge, resolveUiPart } from '../../classes'
import type { UiPartValue } from '../../classes'
import { themeKey, useThemedUi } from '../../theme'
import { useStateMotion } from '../../motion/useStateMotion'
import { useIndicatorMotion } from '../../composables/useIndicatorMotion'
import type { PaginationMotion } from '../../motion/types'
import { useMessages, paginationMessages } from '../../messages'
import { useTabIndicator } from '../../composables/useTabIndicator'
import { useHoverIndicator } from '../../composables/useHoverIndicator'
import { useOwnerScope } from '../../composables/ownerScope'
import { watchResize } from '../../composables/watchResize'
import '../shared/indicator.css'

defineOptions({ inheritAttrs: false })

const rawProps = withDefaults(
  defineProps<
    {
      /** Total item count across all pages, not the current page's row count. */
      total: number
      /** Page-size `<Select>` options. Omit it to hide the dropdown. */
      pageSizeOptions?: number[]
      /** Page-number buttons to show on each side of the current page before an ellipsis; fewer while the row is too wide for its container. @default 1 */
      siblingCount?: number
      /**
       * How it moves: its appearance, button by button (`{ initial: { button: { opacity: 0, y: 4 } }, stagger: 0.03 }`),
       * over `root`, `button` and the current page's `indicator`. `spring` retimes the indicator; `move` hands its moves to your own animation. `false` skips the indicator's
       * built-in sliding; animate the exposed `indicatorEl` and `labelsEl` yourself.
       * @default true
       */
      motion?: PaginationMotion
      /** Class and style overrides for each part. */
      ui?: Partial<{
        root: UiPartValue
        list: UiPartValue
        button: UiPartValue
        ellipsis: UiPartValue
        sizeSelect: UiPartValue
      }>
    } & {
      /** Current page, 1-based. @default 1 */
      page?: number
      /** Read to tell a `v-model:page` from a starting value. */
      'onUpdate:page'?: (value: number) => void
      /** Rows per page. Picking a size from the dropdown resets `page` to 1. @default 10 */
      pageSize?: number
      /** Read to tell a `v-model:pageSize` from a starting value. */
      'onUpdate:pageSize'?: (value: number) => void
    } & /* @vue-ignore */ ElementAttrs
  >(),
  { siblingCount: 1, motion: undefined },
)
const emit = defineEmits<{
  /** Fires when `page` changes (`v-model:page`). */
  'update:page': [value: number]
  /** Fires when `pageSize` changes (`v-model:pageSize`). */
  'update:pageSize': [value: number]
}>()
const page = useModelProp<number>(
  rawProps,
  'page',
  (value) => emit('update:page', value),
  () => 1,
)
const pageSize = useModelProp<number>(
  rawProps,
  'pageSize',
  (value) => emit('update:pageSize', value),
  () => 10,
)

const attrs = useAttrs()
const messages = useMessages({ pagination: paginationMessages })

const root = useTemplateRef<HTMLElement>('root')
const listEl = useTemplateRef<HTMLElement>('list')
const indicatorEl = useTemplateRef<HTMLElement>('indicatorEl')
const labelsEl = useTemplateRef<HTMLElement>('labelsEl')
const indicatorMotion = useIndicatorMotion({
  name: 'Pagination',
  motion: () => props.motion,
  indicator: () => parts().indicator as HTMLElement | null,
  parts: () => parts(),
})
const indicator = useTabIndicator(page, {
  listEl,
  rendered: true,
  selector: '[aria-current="page"]',
  indicatorEl,
  indicator: indicatorMotion.spring,
  motion: () => (indicatorMotion.handsOff() || props.motion === false ? false : undefined),
  stretch: () => (typeof props.motion === 'object' ? props.motion.stretch : undefined),
  squash: () => (typeof props.motion === 'object' ? props.motion.squash : undefined),
  // Written on the element once placed: no re-render of every button for it.
  onPlaced: () => root.value?.setAttribute('data-indicator-placed', 'true'),
})
// The hover and keyboard highlight slides between buttons, under the current page's own.
const hoverEl = useTemplateRef<HTMLElement>('hoverEl')
const { style: hoverStyle } = useHoverIndicator(listEl, {
  itemSelector: '.ui-pagination-page-button, .ui-pagination-nav-button',
  orientation: 'horizontal',
  shapeOf: () => {
    takeCorner()
    return indicatorEl.value
  },
  motion: () => props.motion !== false,
  indicatorEl: hoverEl,
})
// A theme or `ui` rounds the buttons; what slides behind them has the same corners.
let corneredFor: number | undefined
function takeCorner() {
  const current = listEl.value?.querySelector('[aria-current="page"]')
  if (!current) return
  corneredFor = page.value
  listEl.value!.style.setProperty('--pagination-corner', getComputedStyle(current).borderRadius)
}
// The page numbers again in the contrast color, clipped to the indicator, so the
// color travels with it instead of flipping when the page changes.
function clipLabels(restyled?: unknown) {
  const labels = labelsEl.value
  if (!labels || !indicatorEl.value) return
  if (restyled === true || corneredFor !== page.value) takeCorner()
  const { insetInlineStart, inlineSize, scale, transitionDuration, transitionProperty } =
    indicatorEl.value.style
  const left = parseFloat(insetInlineStart) || 0
  const right = left + (parseFloat(inlineSize) || 0)
  // A squash scales the indicator's height from its middle.
  const squash = scale ? (1 - parseFloat(scale.split(' ')[1] ?? '1')) * 50 : 0
  const block = squash ? `${squash}%` : '0'
  labels.style.clipPath = `inset(${block} calc(100% - ${right}px) ${block} ${left}px round var(--pagination-corner, calc(var(--ui-radius) - 4px)))`
  // A spring writes every frame, so the clip follows at once; a glide transitions alongside.
  labels.style.transitionDuration =
    transitionProperty === 'opacity' || transitionDuration.startsWith('0ms') ? '0ms' : ''
}
// Its new place lands in its inline style, every frame on a spring.
let indicatorObserver: MutationObserver | undefined
onMounted(() => {
  clipLabels()
  indicatorObserver = new MutationObserver(clipLabels)
  if (indicatorEl.value)
    indicatorObserver.observe(indicatorEl.value, { attributes: true, attributeFilter: ['style'] })
})
onBeforeUnmount(() => indicatorObserver?.disconnect())

// Hands a consumer's scoped CSS on to the teleported panel inside.
useOwnerScope()

const props = withProviderDefaults(rawProps, { motion: true })

const parts = useStateMotion({
  key: 'pagination',
  mainPart: 'root',
  motion: () => props.motion,
  root: () => root.value,
  selectors: {
    root: '.ui-pagination',
    button: '.ui-pagination-nav-button, .ui-pagination-page-button',
    indicator: '.ui-pagination-indicator',
  },
  states: () => ({}),
})

const totalPages = computed(() => {
  if (pageSize.value <= 0) return 1
  return Math.max(1, Math.ceil(props.total / pageSize.value))
})
// At either end the nav buttons stay focusable (aria-disabled); goToPage ignores the press.
const isFirstPage = computed(() => page.value <= 1)
const isLastPage = computed(() => page.value >= totalPages.value)

function goToPage(target: number) {
  const clamped = Math.min(Math.max(Math.trunc(target), 1), totalPages.value)
  if (clamped !== page.value) page.value = clamped
}

// Page-size change makes old page invalid (page 8 of 20 rows/page may not exist at 50 rows/page); reset to 1.
function onPageSizeChange(value: string | number | (string | number)[] | null) {
  if (typeof value !== 'number') return
  pageSize.value = value
  page.value = 1
}

const pageSizeItems = computed<SelectItemData[]>(
  () => props.pageSizeOptions?.map((size) => ({ value: size, label: String(size) })) ?? [],
)

type PageItem = number | 'ellipsis-start' | 'ellipsis-end'

// The nav's width and one button's, measured on resize: a row that won't fit shows fewer siblings.
const room = shallowRef<{ width: number; button: number; gap: number }>()
watchResize(root, () => {
  const button = listEl.value?.querySelector<HTMLElement>('.ui-pagination-page-button')
  if (!root.value || !button) return
  const width = root.value.clientWidth
  const gap = parseFloat(getComputedStyle(listEl.value!).columnGap) || 0
  const size = button.offsetWidth
  const last = room.value
  if (!last || last.width !== width || last.button !== size || last.gap !== gap)
    room.value = { width, button: size, gap }
})
// `siblingCount` is the most: fewer while the row would overflow, down to none.
const siblingShown = computed(() => {
  let count = Math.max(props.siblingCount, 0)
  const fit = room.value
  if (!fit) return count
  // Each slot (page or ellipsis) is one button wide, plus the four arrows.
  const wide = (n: number) => {
    const slots = Math.min(totalPages.value, n * 2 + 5) + 4
    return slots * fit.button + (slots - 1) * fit.gap > fit.width
  }
  while (count > 0 && wide(count)) count--
  return count
})

const pageItems = computed<PageItem[]>(() => {
  const total = totalPages.value
  const current = Math.min(Math.max(page.value, 1), total)
  const sibling = siblingShown.value
  const totalVisibleSlots = sibling * 2 + 5 // first + last + current + 2 ellipses worth of room

  if (total <= totalVisibleSlots) {
    return Array.from({ length: total }, (_, i) => i + 1)
  }

  const leftSibling = Math.max(current - sibling, 1)
  const rightSibling = Math.min(current + sibling, total)
  const showLeftEllipsis = leftSibling > 2
  const showRightEllipsis = rightSibling < total - 1

  if (!showLeftEllipsis && showRightEllipsis) {
    const leftCount = 3 + sibling * 2
    const left = Array.from({ length: leftCount }, (_, i) => i + 1)
    return [...left, 'ellipsis-end', total]
  }
  if (showLeftEllipsis && !showRightEllipsis) {
    const rightCount = 3 + sibling * 2
    const right = Array.from({ length: rightCount }, (_, i) => total - rightCount + i + 1)
    return [1, 'ellipsis-start', ...right]
  }
  const middle = Array.from({ length: rightSibling - leftSibling + 1 }, (_, i) => leftSibling + i)
  return [1, 'ellipsis-start', ...middle, 'ellipsis-end', total]
})

const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.pagination,
  () => props.ui,
)
const rootPart = computed(() =>
  resolveUiPart(cx, themedUi()?.root, 'ui-pagination', !props.motion && 'ui-pagination--no-motion'),
)
// Parts that follow only the theme and `ui`, resolved in one pass.
const uiParts = computed(() => {
  const ui = themedUi()
  return {
    list: resolveUiPart(cx, ui?.list, 'ui-pagination-list'),
    navButton: resolveUiPart(cx, ui?.button, 'ui-pagination-nav-button'),
    label: resolveUiPart(cx, ui?.button, 'ui-pagination-label'),
    labelEllipsis: resolveUiPart(
      cx,
      ui?.ellipsis,
      'ui-pagination-label-ellipsis',
      'ui-pagination-labels-spacer',
    ),
    ellipsis: resolveUiPart(cx, ui?.ellipsis, 'ui-pagination-ellipsis'),
    sizeSelect: resolveUiPart(cx, ui?.sizeSelect, 'ui-pagination-size-select'),
  }
})
// A theme says it has changed once its CSS is in place.
const theme = inject(themeKey, undefined)
if (theme) watch(theme, () => clipLabels(true), { flush: 'post' })
function pageButtonPart(active: boolean) {
  return resolveUiPart(
    cx,
    themedUi()?.button,
    'ui-pagination-page-button',
    active && 'ui-pagination-page-button--active',
  )
}
// The labels, with a spacer for each nav button (null).
const labelItems = computed(() =>
  [null, null, ...pageItems.value, null, null].map((item, i, all) => ({
    key: item === null ? (i < 2 ? `start-${i + 1}` : `end-${i - all.length + 3}`) : `label-${item}`,
    item,
  })),
)
// What a label Button would render, as Button.vue builds it; null while a shared style animates it.
const buttonUi = useThemedUi(
  (theme) => theme.button,
  () => undefined,
)
const motionStyle = useMotionStyle()
const providerDefaults = inject(defaultsKey, undefined)
const labelFace = computed(() => {
  if (motionStyle?.value?.button || motionStyle?.value?.press) return null
  const ui = buttonUi()
  return {
    root: resolveUiPart(
      cx,
      ui?.root,
      'ui-button',
      'ui-button--ghost',
      'ui-button--sm',
      'ui-button--loader-overlay',
      'ui-button--icon',
    ),
    inner: resolveUiPart(cx, ui?.inner, 'ui-button-inner'),
    content: resolveUiPart(cx, ui?.content, 'ui-button-content'),
    label: resolveUiPart(cx, ui?.label, 'ui-button-label'),
    // As Button: a plain label has no loader or content box unless the theme styles `content`.
    lean: !ui?.content,
    motionOff: providerDefaults?.value.motion === false,
  }
})

defineExpose({
  /** Root element. */
  el: root,
  /** The page-number list. */
  listEl,
  /** The sliding highlight behind the current page. */
  indicatorEl,
  /** The hover and keyboard highlight, sliding between buttons. With `motion: false` it moves at once, for your own animation. */
  highlightEl: hoverEl,
  /** The page numbers in the contrast color, clipped to the indicator. */
  labelsEl,
  /** Its elements by part name, for your own animation; a repeated part is an array. */
  get parts() {
    return parts()
  },
})
</script>
