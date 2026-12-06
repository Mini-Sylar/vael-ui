<template>
  <component
    :is="nativeTag(props.as)"
    ref="list"
    :class="rootPart.class"
    :style="rootPart.style"
    :data-indicator-placed="indicatorPlaced || undefined"
    @keydown="onKeydown"
    v-bind="attrs"
  >
    <div
      v-if="hasActiveMatch"
      ref="pageIndicatorEl"
      :class="indicatorPart.class"
      :style="[indicatorPart.style, indicatorStyle]"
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
        :class="separatorPart.class"
        :style="separatorPart.style"
      />
      <!-- Group labels lack data-menu-item, so useMenu skips them automatically. -->
      <div
        v-else-if="row.kind === 'group'"
        :class="rowClass(row, 'group')"
        :style="[indentStyle(row.depth), itemPart.style]"
      >
        <slot name="item" :item="row.entry as T" :is-group="true">
          <span v-if="row.entry.icon" :class="iconPart.class" :style="iconPart.style">
            <component :is="row.entry.icon" />
          </span>
          <span class="ui-menu-list-item-label">
            <slot name="label" :item="row.entry as T" :is-group="true">{{ row.entry.label }}</slot>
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
        v-bind="row.entry.attrs"
      >
        <slot name="item" :item="row.entry as T" :is-group="false">
          <span v-if="row.entry.icon" :class="iconPart.class" :style="iconPart.style">
            <component :is="row.entry.icon" />
          </span>
          <span class="ui-menu-list-item-label">
            <slot name="label" :item="row.entry as T" :is-group="false">{{ row.entry.label }}</slot>
          </span>
          <span v-if="row.entry.shortcut" class="ui-menu-list-item-shortcut">
            {{ row.entry.shortcut }}
          </span>
        </slot>
      </component>
    </template>
  </component>
</template>

<script lang="ts">
import type { MenuEntry, MenuItemData, MenuSeparator } from '../Menu/Menu.vue'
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
import './MenuList.css'
import '../shared/tokens.css'
import '../../motion/timing.css'
import { nativeTag } from '../../composables/dom'
import { computed, useAttrs, useTemplateRef, watch } from 'vue'
import type { Component } from 'vue'
import { useMenu } from '../../composables/useMenu'
import { useTabIndicator } from '../../composables/useTabIndicator'
import { useHoverIndicator, usePageHandoff } from '../../composables/useHoverIndicator'
import '../shared/indicator.css'
import { useClassMerge, resolveUiPart, splitUiPart } from '../../classes'
import { useThemedUi } from '../../theme'
import { useStateMotion } from '../../motion/useStateMotion'
import { useIndicatorMotion } from '../../composables/useIndicatorMotion'

defineOptions({ inheritAttrs: false })

const attrs = useAttrs()
const props = withDefaults(defineProps<MenuListProps<T>>(), {
  as: 'nav',
  // Absent must read as unset, not `false` (Vue's boolean casting would turn motion off).
  motion: undefined,
  indicatorGroup: 'menu-list',
})

const emit = defineEmits<{
  /** Fires on click, or Enter/Space on a focused row. */
  select: [item: T]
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
  return entry.as ?? 'button'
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
    if (entry.items && entry.items.length > 0) {
      out.push({ key: `g${out.length}`, depth, kind: 'group', entry })
      flatten(entry.items, depth + 1, out)
    } else {
      out.push({ key: `i${out.length}`, depth, kind: 'item', entry })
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
const hasActiveMatch = computed(() =>
  flatRows.value.some((row) => row.kind === 'item' && isActive(row.entry)),
)
const pageIndicatorEl = useTemplateRef<HTMLElement>('pageIndicatorEl')
const indicatorMotion = useIndicatorMotion({
  name: 'MenuList',
  motion: () => props.motion,
  indicator: () => pageIndicatorEl.value,
  parts: () => parts(),
})
const { style: indicatorStyle, placed: indicatorPlaced } = useTabIndicator(
  computed(() => props.active),
  {
    listEl: list,
    orientation: 'vertical',
    selector: '[aria-current="page"]',
    indicatorEl: pageIndicatorEl,
    position: 'translate',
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

// The hover and keyboard highlight slides between rows, under the current page's own indicator.
const hoverEl = useTemplateRef<HTMLElement>('hoverEl')
const { style: hoverStyle } = useHoverIndicator(list, {
  itemSelector: '.ui-menu-list-item:not(.ui-menu-list-item--group)',
  indicatorEl: hoverEl,
  group: () => props.indicatorGroup,
})

const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.menuList,
  () => props.ui,
)

const rootPart = computed(() => resolveUiPart(cx, themedUi()?.root, 'ui-menu-list'))
const iconPart = computed(() => resolveUiPart(cx, themedUi()?.icon, 'ui-menu-list-item-icon'))
const indicatorPart = computed(() =>
  resolveUiPart(cx, themedUi()?.indicator, 'ui-menu-list-indicator'),
)
const separatorPart = computed(() =>
  resolveUiPart(cx, themedUi()?.separator, 'ui-menu-list-separator'),
)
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
    emit('select', row.entry as T)
    row.entry.onSelect?.()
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
