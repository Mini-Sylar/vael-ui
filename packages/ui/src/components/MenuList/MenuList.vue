<template>
  <component
    :is="nativeTag(props.as)"
    ref="list"
    :class="uiParts.root.class"
    :style="uiParts.root.style"
    :data-indicator-placed="indicatorPlaced || undefined"
    @keydown="onKeydown"
    v-bind="attrs"
  >
    <div
      v-if="hasActiveMatch"
      ref="pageIndicatorEl"
      :class="uiParts.indicator.class"
      :style="[uiParts.indicator.style, indicatorStyle]"
      aria-hidden="true"
    />
    <div
      ref="hoverEl"
      class="ui-indicator ui-menu-list-hover"
      :style="hoverStyle"
      aria-hidden="true"
    />
    <template v-for="(row, i) in flatRows" :key="row.key">
      <div
        v-if="row.kind === 'separator'"
        role="separator"
        :class="uiParts.separator.class"
        :style="uiParts.separator.style"
      />
      <!-- Group labels lack data-menu-item, so useMenu skips them automatically. -->
      <div
        v-else-if="row.kind === 'group'"
        :class="rowClass(row, 'group')"
        :style="[indentStyle(row.depth), itemPart.style]"
      >
        <slot name="item" :item="row.entry as T" :is-group="true">
          <span v-if="row.entry.icon" :class="uiParts.icon.class" :style="uiParts.icon.style">
            <component :is="row.entry.icon" />
          </span>
          <span :class="uiParts.itemLabel.class" :style="uiParts.itemLabel.style">
            <slot v-if="$slots.label" name="label" :item="row.entry as T" :is-group="true">{{
              row.entry.label
            }}</slot>
            <template v-else>{{ row.entry.label }}</template>
          </span>
        </slot>
      </div>
      <component
        :is="nativeTag(tagOf(row.entry))"
        v-else
        :type="tagOf(row.entry) === 'button' ? 'button' : undefined"
        data-menu-item
        :class="rowClass(row, 'item')"
        :disabled="tagOf(row.entry) === 'button' ? row.entry.disabled : undefined"
        :aria-disabled="tagOf(row.entry) !== 'button' ? row.entry.disabled || undefined : undefined"
        :data-menu-index="i"
        :aria-current="isActive(row.entry) ? 'page' : undefined"
        :style="[indentStyle(row.depth), itemPart.style]"
        v-bind="safeAttrs(row.entry.attrs)"
      >
        <slot name="item" :item="row.entry as T" :is-group="false">
          <span v-if="row.entry.icon" :class="uiParts.icon.class" :style="uiParts.icon.style">
            <component :is="row.entry.icon" />
          </span>
          <span :class="uiParts.itemLabel.class" :style="uiParts.itemLabel.style">
            <slot v-if="$slots.label" name="label" :item="row.entry as T" :is-group="false">{{
              row.entry.label
            }}</slot>
            <template v-else>{{ row.entry.label }}</template>
          </span>
          <span
            v-if="row.entry.shortcut"
            :class="uiParts.shortcut.class"
            :style="uiParts.shortcut.style"
          >
            {{ row.entry.shortcut }}
          </span>
        </slot>
      </component>
    </template>
  </component>
</template>

<script lang="ts">
import type { MenuEntry, MenuItemData, MenuSelectDetails, MenuSeparator } from '../Menu/Menu.vue'
import type { UiPartValue } from '../../classes'
import type { MenuListMotion } from '../../motion/types'

export type { MenuEntry, MenuItemData, MenuSeparator }

// MenuItemData's own `as`/`attrs` (see Menu.vue) already cover link rows —
// this alias just keeps the more specific import name available.
export type MenuListItemData = MenuItemData

export interface MenuListProps<T extends MenuItemData = MenuItemData> {
  /** Data-driven rows, in the same shape as Menu's `items`, so a MenuList and a Menu can share one array. */
  items?: ReadonlyArray<MenuEntry<T>>
  /** `value` of the current page; the matching row gets `aria-current="page"`. */
  active?: string | number | null
  /**
   * Root tag. A `<nav>` landmark by default: give it an `aria-label` when the page has more than one,
   * and set `'div'` when the list already sits inside your own `<nav>`.
   * @default 'nav'
   */
  as?: string
  /** Class and style overrides for each part. */
  ui?: Partial<{
    root: UiPartValue
    item: UiPartValue
    separator: UiPartValue
    /** The icon at the start of an item or group label. */
    icon: UiPartValue
    /** The current page's fill, sliding between rows. Set `--ui-menu-list-current-bg` and `--ui-menu-list-current-color` on `root` to recolour it and the current row's text. */
    indicator: UiPartValue
    /** The text of an item or group label. */
    itemLabel: UiPartValue
    /** An item's `shortcut` text. */
    shortcut: UiPartValue
  }>
  /** How it moves: its appearance, row by row (`{ initial: { item: { opacity: 0, x: -4 } }, stagger: 0.03 }`), over `root`, `item` and the current page's `indicator`. `spring` retimes the indicator; `move` hands its moves to your own animation. `false` turns its own animation off. */
  motion?: MenuListMotion
  /** Lists with the same name share one highlight: hover and the current page glide from one list into the next. By default MenuLists share one with each other; give Trees the same name to join a sidebar's lists, or `false` to keep the highlight in this list.
   * @default 'menu-list'
   */
  indicatorGroup?: string | false
}
</script>

<!--
  Reuses useMenu for arrow keys, without roving tabindex. Rows stay native buttons and links (a nav is not a
  menu), marked with data-menu-item for useMenu's selector.
  Nested items are inert group labels (pair with Collapsible for collapsible groups).
-->
<script setup lang="ts" generic="T extends MenuItemData = MenuItemData">
import type { ElementAttrs } from '../../attrs'
import './MenuList.css'
import '../shared/tokens.css'
import '../../motion/timing.css'
import { nativeTag } from '../../composables/dom'
import { revealRow } from '../../composables/listScroll'
import { computed, onMounted, useAttrs, useTemplateRef, watch } from 'vue'
import { indicatorGlide } from '../../composables/lazyParts'
import type { Component } from 'vue'
import { useMenu } from '../../composables/useMenu'
import { useTabIndicator } from '../../composables/useTabIndicator'
import { useHoverIndicator, usePageHandoff } from '../../composables/useHoverIndicator'
import '../shared/indicator.css'
import { useClassMerge, resolveUiPart, splitUiPart } from '../../classes'
import { useThemedUi } from '../../theme'
import { useStateMotion } from '../../motion/useStateMotion'
import { useIndicatorMotion } from '../../composables/useIndicatorMotion'
import { safeAttrs, safeTag } from '../../composables/safeAttrs'

defineOptions({ inheritAttrs: false })

const attrs = useAttrs()
const props = withDefaults(
  defineProps<MenuListProps<T> & /* @vue-ignore */ ElementAttrs<'onSelect'>>(),
  {
    as: 'nav',
    // Absent must read as unset, not `false` (Vue's boolean casting would turn motion off).
    motion: undefined,
    indicatorGroup: 'menu-list',
  },
)

const emit = defineEmits<{
  /** Fires on click, or Enter/Space on a focused row. */
  select: [item: T, details: MenuSelectDetails]
}>()

defineSlots<{
  /**
   * Override one row's content while keeping its behavior. `isGroup` marks an inert group label
   * (an entry with `items`, whose children render beneath it).
   */
  item(props: { item: T; isGroup: boolean }): unknown
  /** Override a row's text only; its icon and shortcut stay. */
  label(props: { item: T; isGroup: boolean }): unknown
}>()

function isSeparator(entry: MenuEntry<MenuItemData>): entry is MenuSeparator {
  return (entry as MenuSeparator).type === 'separator'
}

interface FlatRow {
  key: string
  depth: number
  kind: 'item' | 'group'
  entry: MenuItemData
}
interface FlatSeparator {
  key: string
  kind: 'separator'
}

// Row tag: 'button' by default (existing behavior, unaffected), or the
// consumer's own `as` for a real link — see MenuItemData.
function tagOf(entry: MenuItemData): string | Component {
  return safeTag(entry.as ?? 'button', 'button')
}

// Depth-first flatten: group entries become rows followed by children at depth+1 (always expanded).
// Nested entries are MenuItemData, not T — same as Menu's recursive limitation.
function flatten(
  entries: ReadonlyArray<MenuEntry<MenuItemData>>,
  depth: number,
  out: Array<FlatRow | FlatSeparator>,
) {
  for (const entry of entries) {
    if (isSeparator(entry)) {
      out.push({ key: `s${out.length}`, kind: 'separator' })
      continue
    }
    // A Menu group (`type: 'group'`) is a label here too, so one array serves both.
    const row = entry as MenuItemData
    if (row.items && row.items.length > 0) {
      out.push({ key: `g${out.length}`, depth, kind: 'group', entry: row })
      flatten(row.items, depth + 1, out)
    } else {
      out.push({ key: `i${out.length}`, depth, kind: 'item', entry: row })
    }
  }
}

const flatRows = computed<Array<FlatRow | FlatSeparator>>(() => {
  const out: Array<FlatRow | FlatSeparator> = []
  flatten(props.items ?? [], 0, out)
  return out
})

function isActive(entry: MenuItemData): boolean {
  return props.active != null && entry.value != null && entry.value === props.active
}

// CSS custom property (not inline padding) keeps indent size easy to override.
function indentStyle(depth: number) {
  return depth > 0 ? { '--ui-menu-list-depth': depth } : undefined
}

const list = useTemplateRef<HTMLElement>('list')

const parts = useStateMotion({
  key: 'menuList',
  mainPart: 'root',
  motion: () => props.motion,
  root: () => list.value,
  selectors: {
    root: '.ui-menu-list',
    item: '.ui-menu-list-item',
    indicator: '.ui-menu-list-indicator',
  },
  states: () => ({}),
})

// Sliding indicator (Tabs pattern) for nav-item transitions; guards against non-matching active (page outside this list).
const activeRow = computed(() =>
  flatRows.value.findIndex((row) => row.kind === 'item' && isActive(row.entry)),
)
const hasActiveMatch = computed(() => activeRow.value >= 0)
const pageIndicatorEl = useTemplateRef<HTMLElement>('pageIndicatorEl')
const indicatorMotion = useIndicatorMotion({
  name: 'MenuList',
  motion: () => props.motion,
  indicator: () => pageIndicatorEl.value,
  parts: () => parts(),
})
const { style: indicatorStyle, placed: indicatorPlaced } = useTabIndicator(
  // Its place too: rows changing order resize nothing.
  () => `${activeRow.value}|${props.active}`,
  {
    listEl: list,
    orientation: 'vertical',
    // Both axes: a row laid out across (a phone nav) gets its own place and width.
    matchCross: true,
    selector: '[aria-current="page"]',
    indicatorEl: pageIndicatorEl,
    position: 'translate',
    glide: indicatorGlide,
    indicator: indicatorMotion.spring,
    // The current page can sit outside this list for a while (a project, say): coming back, the highlight lands on its row instead of sliding in from where it last stood.
    maxGlide: Number.POSITIVE_INFINITY,
    motion: () => (indicatorMotion.handsOff() || props.motion === false ? false : undefined),
  },
)

// The current page moving to a neighbouring list in its group: the highlight glides across.
// Not while your own animation moves the indicator (`motion.move`).
const pageHandoff = usePageHandoff(
  () => props.indicatorGroup,
  () => (indicatorMotion.handsOff() ? false : props.motion),
  list,
  () => (hasActiveMatch.value ? pageIndicatorEl.value : null),
)
watch(
  hasActiveMatch,
  (now, was) => {
    const el = pageIndicatorEl.value
    if (was && !now && el) pageHandoff.leave(el.getBoundingClientRect())
  },
  { flush: 'pre' },
)
watch(hasActiveMatch, (now, was) => now && !was && pageHandoff.arrive(), { flush: 'post' })
// A page opened from elsewhere: its row comes into view as the highlight glides there.
const currentRow = () => list.value?.querySelector<HTMLElement>('[aria-current="page"]')
let indicatorFrom: DOMRect | undefined
watch(
  () => props.active,
  () => (indicatorFrom = currentRow() ? pageIndicatorEl.value?.getBoundingClientRect() : undefined),
  { flush: 'pre' },
)
watch(
  () => props.active,
  () =>
    revealRow(
      currentRow(),
      props.motion === false || indicatorMotion.handsOff() ? 'jump' : 'glide',
      { el: pageIndicatorEl.value, from: indicatorFrom },
    ),
  { flush: 'post' },
)
// Opened on a page deep in the list: its row is already in view. After the other mount work,
// which can lay the list out before it holds its scroll.
onMounted(() => queueMicrotask(() => revealRow(currentRow(), 'mount')))

// The hover and keyboard highlight slides between rows, under the current page's own indicator.
const hoverEl = useTemplateRef<HTMLElement>('hoverEl')
const { style: hoverStyle } = useHoverIndicator(list, {
  itemSelector: '.ui-menu-list-item:not(.ui-menu-list-item--group)',
  indicatorEl: hoverEl,
  group: () => props.indicatorGroup,
  keepOnDisabled: true,
  rendered: true,
})

const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.menuList,
  () => props.ui,
)

// Parts that follow only the theme and `ui`, resolved in one pass.
const uiParts = computed(() => {
  const ui = themedUi()
  return {
    root: resolveUiPart(cx, ui?.root, 'ui-menu-list'),
    icon: resolveUiPart(cx, ui?.icon, 'ui-menu-list-item-icon'),
    indicator: resolveUiPart(cx, ui?.indicator, 'ui-menu-list-indicator'),
    separator: resolveUiPart(cx, ui?.separator, 'ui-menu-list-separator'),
    itemLabel: resolveUiPart(cx, ui?.itemLabel, 'ui-menu-list-item-label'),
    shortcut: resolveUiPart(cx, ui?.shortcut, 'ui-menu-list-item-shortcut'),
  }
})
const itemPart = computed(() => splitUiPart(themedUi()?.item))
function rowClass(row: FlatRow, kind: 'item' | 'group'): string {
  return cx(
    'ui-menu-list-item',
    kind === 'group' && 'ui-menu-list-item--group',
    row.entry.danger && 'ui-menu-list-item--danger',
    itemPart.value.class,
  )
}

const { onKeydown } = useMenu({
  listEl: list,
  // A nav of links, not a menu widget: every row stays a Tab stop; arrow keys are an extra.
  roving: false,
  onSelect: (itemEl) => {
    const indexAttr = itemEl.dataset.menuIndex
    if (indexAttr === undefined) return
    const row = flatRows.value[Number(indexAttr)]
    if (!row || row.kind !== 'item') return
    // A list on the page opened from nothing: the row is what a confirm sits beside.
    const details = { trigger: itemEl }
    emit('select', row.entry as T, details)
    row.entry.onSelect?.(details)
  },
  // No onExpand/onCollapse: MenuList never renders an `aria-haspopup="menu"`
  // row (nested `.items` entries become inert group labels, not submenu
  // triggers), so ArrowRight/ArrowLeft are no-ops here, same as a bare
  // top-level useMenu with neither wired.
})

defineExpose({
  /** Root element. */
  el: list,
  /** The current page's indicator, sliding between rows (null when no row is the current page). */
  indicatorEl: pageIndicatorEl,
  /** The hover and keyboard highlight, sliding between rows. Under a ConfigProvider with `motion: false` it moves at once, for your own animation. */
  highlightEl: hoverEl,
  /** Its elements by part name, for your own animation; a repeated part is an array. */
  get parts() {
    return parts()
  },
})
</script>
