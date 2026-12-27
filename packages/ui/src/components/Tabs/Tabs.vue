<template>
  <div
    ref="list"
    role="tablist"
    :aria-orientation="props.orientation === 'vertical' ? 'vertical' : undefined"
    :class="listPart.class"
    :style="listPart.style"
    v-scroll-mask="props.orientation === 'vertical' ? false : 'x'"
    data-scroll-fit
    @keydown="onKeydown"
    @wheel="onWheel"
    v-bind="attrs"
  >
    <div
      ref="hoverEl"
      class="ui-indicator ui-tabs-hover"
      :class="props.orientation !== 'vertical' && 'ui-indicator--inline'"
      :style="hoverStyle"
      aria-hidden="true"
    />
    <slot
      v-if="$slots.default"
      :active="active"
      :focused="focused"
      :select="select"
      :items="props.items"
      :item-props="itemProps"
      :indicator-props="indicatorProps"
      :tab-id="tabId"
      :panel-id="panelId"
    />
    <template v-else>
      <div v-bind="indicatorProps(props.indicator)" />
      <button
        v-for="item in props.items"
        :key="item"
        type="button"
        role="tab"
        :id="tabId(item)"
        :aria-controls="props.idBase ? panelId(item) : undefined"
        :class="uiParts.item.class"
        :style="uiParts.item.style"
        :data-tab-value="item"
        :aria-selected="active === item"
        :tabindex="tabStop(item)"
        @click="select(item)"
      >
        <slot v-if="$slots.tab" name="tab" :item="item" :active="active === item">{{ item }}</slot>
        <template v-else>{{ item }}</template>
      </button>
    </template>
  </div>
</template>

<script setup lang="ts" generic="T extends string">
import type { ElementAttrs } from '../../attrs'
import { useModelProp } from '../../composables/useModelProp'
import './Tabs.css'
import '../shared/tokens.css'
import '../../motion/timing.css'
import { computed, normalizeStyle, useAttrs, useId, useTemplateRef } from 'vue'
import type { ShallowRef } from 'vue'
import { useTabs } from '../../composables/useTabs'
import { useTabIndicator } from '../../composables/useTabIndicator'
import { createSidewaysWheel } from '../../composables/sidewaysWheel'
import { motionOffAt } from '../../motion/styleHolder'
import { vScrollMask } from '../../directives/vScrollMask'
import { useHoverIndicator } from '../../composables/useHoverIndicator'
import '../shared/indicator.css'
import { useClassMerge, resolveUiPart } from '../../classes'
import type { UiPartValue, UiPartStyle } from '../../classes'
import { useThemedUi } from '../../theme'
import { useStateMotion } from '../../motion/useStateMotion'
import { useIndicatorMotion } from '../../composables/useIndicatorMotion'
import type { TabsMotion } from '../../motion/types'

defineOptions({ inheritAttrs: false })

const attrs = useAttrs()

const props = withDefaults(
  defineProps<
    {
      /** Tab values, in order: a tab for each, unless the default slot renders your own. Drives keyboard navigation. */
      items: T[]
      /** Lays the tabs out in a row or a column; arrow keys follow the axis. @default 'horizontal' */
      orientation?: 'horizontal' | 'vertical'
      /**
       * `'automatic'`: arrow keys select. `'manual'`: arrow keys move focus only, and `Enter` or `Space` selects.
       * @default 'automatic'
       */
      activation?: 'automatic' | 'manual'
      /**
       * Prefix for the tab and panel ids. Set it when you render tab panels: each tab then gets
       * `aria-controls="{idBase}-panel-{value}"`, so give each panel that id (or spread the exposed
       * `panelProps(value)`). Values should be id-safe (no spaces).
       */
      idBase?: string
      /** The built-in tabs' selected look: a filled `'background'` or an `'underline'`. Your own tabs pick theirs with `indicatorProps()`. @default 'background' */
      indicator?: 'background' | 'underline'
      /** Class and style overrides for each part. */
      ui?: Partial<{ list: UiPartValue; item: UiPartValue; indicator: UiPartValue }>
      /** How it moves: its appearance, tab by tab (`{ initial: { item: { opacity: 0, y: 4 } } }`), over `list`, `item` and your `indicator`. `spring` retimes the indicator; `move` hands its moves to your own animation. `false` turns its own animation off. */
      motion?: TabsMotion
    } & {
      /** Active tab value. */
      active: T
      /** Read to tell a `v-model:active` from a starting value. */
      'onUpdate:active'?: (value: T) => void
    } & /* @vue-ignore */ ElementAttrs<'onChange'>
  >(),
  // `motion`: absent must read as unset, not `false` (Vue's boolean casting would turn it off).
  { orientation: 'horizontal', activation: 'automatic', motion: undefined },
)
const active = useModelProp<T>(props, 'active', (value) => emit('update:active', value))

const emit = defineEmits<{
  /** Fires when you select a different tab. */
  change: [item: T]
  /** Fires when `active` changes (`v-model:active`). */
  'update:active': [value: T]
}>()

defineSlots<{
  /** Your own tabs, in place of the built-in ones: bind `itemProps(item)` on each, and
   * `indicatorProps()` on an optional sibling for the sliding highlight. */
  default?(props: {
    active: T
    focused: T
    select: (item: T) => void
    items: T[]
    itemProps: (item: T) => {
      role: 'tab'
      id: string
      'aria-controls': string | undefined
      class: string
      style: UiPartStyle | undefined
      'data-tab-value': string
      'aria-selected': boolean
      tabindex: 0 | -1
      onClick: () => void
    }
    indicatorProps: (variant?: 'background' | 'underline') => {
      class: string
      style: Record<string, string | undefined>
    }
    /** The id `itemProps` gives a tab. */
    tabId: (item: T) => string
    /** The id a tab's panel should carry for `aria-controls` to find it. */
    panelId: (item: T) => string
  }): unknown
  /** The label of a built-in tab, in place of its value: a count, an icon. */
  tab?(props: { item: T; active: boolean }): unknown
}>()

const listEl = useTemplateRef<HTMLElement>('list')
// The hover and keyboard highlight slides between tabs, under the selected tab's indicator.
const hoverEl = useTemplateRef<HTMLElement>('hoverEl')
const { style: hoverStyle } = useHoverIndicator(listEl, {
  itemSelector: '[role="tab"]',
  scope: '[role="tablist"]',
  orientation: () => props.orientation ?? 'horizontal',
  indicatorEl: hoverEl,
  // An underline has no box to copy: the tab's own.
  shapeOf: (item) => listEl.value?.querySelector(':scope > .ui-tabs-indicator--background') ?? item,
  // A long row scrolls: both highlights follow it.
  scroller: true,
})
const parts = useStateMotion({
  key: 'tabs',
  mainPart: 'list',
  motion: () => props.motion,
  root: () => listEl.value,
  selectors: { list: '.ui-tabs', item: '.ui-tabs-item', indicator: '.ui-tabs-indicator' },
  states: () => ({}),
})
const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.tabs,
  () => props.ui,
)

const { select, onKeydown, focused } = useTabs<T>(active, {
  items: () => props.items,
  listEl,
  orientation: () => props.orientation,
  activation: () => props.activation,
  onChange: (item) => emit('change', item),
})

const sideways = createSidewaysWheel(() => props.motion === false || motionOffAt(listEl.value!))
const onWheel = (event: WheelEvent) => props.orientation !== 'vertical' && sideways(event)

const listPart = computed(() =>
  resolveUiPart(
    cx,
    themedUi()?.list,
    'ui-tabs',
    props.orientation === 'vertical' && 'ui-tabs--vertical',
  ),
)
// Parts that follow only the theme and `ui`, resolved in one pass.
const uiParts = computed(() => {
  const ui = themedUi()
  return {
    item: resolveUiPart(cx, ui?.item, 'ui-tabs-item'),
    indicator: resolveUiPart(cx, ui?.indicator, 'ui-tabs-indicator'),
  }
})

// Always instantiated — cheap when unused (one ResizeObserver + a watcher),
// and the alternative is calling a composable conditionally from inside a
// function returned to the template, which breaks Vue's setup-time rules.
// A consumer building a fully custom indicator (e.g. motion-v) just never
// calls `indicatorProps`; `listEl` stays exposed for that escape hatch.
// The selected indicator is your own element, bound with indicatorProps(); a spring finds it here.
const selectedIndicatorEl = {
  get value() {
    return listEl.value?.querySelector<HTMLElement>(':scope > .ui-tabs-indicator') ?? null
  },
} as Readonly<ShallowRef<HTMLElement | null>>
const indicatorMotion = useIndicatorMotion({
  name: 'Tabs',
  motion: () => props.motion,
  indicator: () => selectedIndicatorEl.value,
  parts: () => parts(),
})
// The order too: tabs of one width changing places resize nothing.
const indicator = useTabIndicator(() => `${active.value}|${props.items}`, {
  listEl,
  rendered: true,
  orientation: () => props.orientation,
  indicatorEl: selectedIndicatorEl,
  crossInset: '--ui-tabs-inset',
  scroller: true,
  indicator: indicatorMotion.spring,
  motion: () => (indicatorMotion.handsOff() || props.motion === false ? false : undefined),
  stretch: () => (typeof props.motion === 'object' ? props.motion.stretch : undefined),
  squash: () => (typeof props.motion === 'object' ? props.motion.squash : undefined),
  // Written on the element once placed: no re-render of the tabs for it.
  onPlaced: () => listEl.value?.setAttribute('data-indicator-placed', 'true'),
})

const generatedId = useId()
const idBase = computed(() => props.idBase ?? generatedId)
function tabId(item: T): string {
  return `${idBase.value}-tab-${item}`
}
function panelId(item: T): string {
  return `${idBase.value}-panel-${item}`
}
/** Attributes for the panel of `item`, rendered outside Tabs. */
function panelProps(item: T) {
  return {
    id: panelId(item),
    role: 'tabpanel' as const,
    'aria-labelledby': tabId(item),
    // Only the shown panel is a tab stop; a hidden one would add a stray stop if left visible.
    tabindex: active.value === item ? (0 as const) : undefined,
  }
}

// Roving tabindex: the selected tab, or the focused one under manual activation.
function tabStop(item: T): 0 | -1 {
  return (props.activation === 'manual' ? focused.value : active.value) === item ? 0 : -1
}

function itemProps(item: T) {
  return {
    role: 'tab' as const,
    id: tabId(item),
    // Only when panels are wired up, so a panel-less tab list has no dangling reference.
    'aria-controls': props.idBase ? panelId(item) : undefined,
    class: uiParts.value.item.class,
    style: uiParts.value.item.style,
    'data-tab-value': String(item),
    'aria-selected': active.value === item,
    tabindex: tabStop(item),
    onClick: () => select(item),
  }
}

function indicatorProps(variant: 'background' | 'underline' = 'background') {
  return {
    class: cx(uiParts.value.indicator.class, `ui-tabs-indicator--${variant}`),
    // Your `ui.indicator` style, then its placement on top.
    style: normalizeStyle([uiParts.value.indicator.style, indicator.style.value]) as Record<
      string,
      string | undefined
    >,
    // Decoration: nothing for a screen reader, and not content a scrolling row scrolls to.
    'aria-hidden': 'true' as const,
  }
}

defineExpose({
  /** Root element: the tab list. */
  el: listEl,
  /** Tab list (root) element. */
  listEl,
  /** The hover and keyboard highlight, sliding between tabs. Under a ConfigProvider with `motion: false` it moves at once, for your own animation. */
  highlightEl: hoverEl,
  /** The id a tab carries. */
  tabId,
  /** The id a tab's panel should carry. */
  panelId,
  /** `id`, `role="tabpanel"`, `aria-labelledby` and `tabindex` for a panel you render. */
  panelProps,
  /** Its elements by part name, for your own animation; a repeated part is an array. */
  get parts() {
    return parts()
  },
})
</script>
