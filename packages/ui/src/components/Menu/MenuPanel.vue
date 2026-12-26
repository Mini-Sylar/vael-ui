<template>
  <Teleport v-if="panelMounted" :to="teleportTo">
    <BaseTransition
      v-bind="
        transitionProps({ name: 'ui-menu', appear: true }, motionHooks, {
          css: motionTransition.css !== false,
        })
      "
    >
      <div
        v-if="forceMount || open"
        v-show="open"
        ref="positioner"
        :class="uiParts.positioner.class"
        :style="[positionerStyle, { zIndex }, uiParts.positioner.style]"
        :data-ui-theme="themeScope"
        :data-state="isClosing ? 'closing' : 'open'"
        :data-side="resolvedSide"
        :data-align="resolvedAlign"
      >
        <div
          ref="panel"
          :class="uiParts.panel.class"
          :style="[
            { transformOrigin },
            panelMaxHeightStyle,
            panelWidthStyle(panelWidth),
            uiParts.panel.style,
          ]"
          :data-level="level"
          data-ui-presence
          v-bind="panelAttrs"
          @mousedown="onPanelMousedown"
        >
          <div
            v-if="$slots.header"
            :class="uiParts.header.class"
            :style="uiParts.header.style"
            @keydown="onHeaderKeydown"
          >
            <slot name="header" />
          </div>
          <div
            ref="list"
            :id="menuId"
            :role="input ? 'listbox' : 'menu'"
            :aria-label="ownLabel"
            :aria-labelledby="ownLabel ? undefined : labelledBy"
            :class="uiParts.body.class"
            v-scroll-mask="scrollFade"
            :data-virtual="virtualActive || undefined"
            :tabindex="virtualActive ? -1 : undefined"
            :style="[uiParts.body.style, virtualListStyle]"
            @keydown="onListKeydown"
            @focusin="onListFocusin"
            @pointermove="onListPointermove"
            @pointerleave="fromInput?.leave()"
          >
            <div
              ref="indicatorEl"
              class="ui-indicator ui-menu-indicator"
              :style="indicatorStyle"
              aria-hidden="true"
            />
            <!-- Custom slot ignores `items` — consumer owns the markup. -->
            <slot
              v-if="$slots.default"
              :close="close"
              :open="open"
              :isClosing="isClosing"
              :cancelClose="cancelClose"
              :panelEl="panelEl"
              :placement="placement"
              :maxHeight="maxHeight"
            />
            <template v-else>
              <div
                v-if="virtualActive"
                class="ui-menu-spacer"
                role="none"
                :style="{ blockSize: `${topSpacerHeight}px` }"
              />
              <MenuGroupBlock
                v-for="block in renderedBlocks"
                :key="block.key"
                :grouped="!!block.group"
                :label-id="`${menuId}-${block.key}`"
                :ui="themedUi()"
              >
                <template v-if="block.group" #label>
                  <slot name="group-label" :group="block.group">
                    <span v-if="block.group.icon" class="ui-menu-group-icon">
                      <component :is="block.group.icon" />
                    </span>
                    {{ block.group.label }}
                  </slot>
                </template>
                <template v-for="{ entry, i, key } in block.rows" :key="key">
                  <div
                    v-if="isSeparator(entry)"
                    :ref="virtualActive ? rowRef(i) : undefined"
                    :role="input ? 'none' : 'separator'"
                    :class="uiParts.separator.class"
                    :style="uiParts.separator.style"
                  />
                  <component
                    :is="nativeTag(tagOf(entry))"
                    v-else
                    :type="tagOf(entry) === 'button' ? 'button' : undefined"
                    :role="input ? 'option' : isCheckable(entry) ? 'menuitemcheckbox' : 'menuitem'"
                    :id="input ? optionId(i) : undefined"
                    :data-menu-item="input ? '' : undefined"
                    :aria-checked="isCheckable(entry) ? entry.checked : undefined"
                    :class="[uiParts.item.class, { 'ui-menu-item--danger': entry.danger }]"
                    :style="uiParts.item.style"
                    :disabled="tagOf(entry) === 'button' ? entry.disabled : undefined"
                    :aria-disabled="
                      tagOf(entry) !== 'button' ? entry.disabled || undefined : undefined
                    "
                    :data-menu-index="i"
                    :data-keep-open="entry.keepOpen ? '' : undefined"
                    :aria-haspopup="entry.items && !input ? 'menu' : undefined"
                    :aria-expanded="entry.items && !input ? !!submenuOpen[i] : undefined"
                    :ref="rowRef(i)"
                    @mouseenter="
                      entry.items && !input ? onRowMouseEnter(i, entry.disabled) : undefined
                    "
                    @mouseleave="entry.items && !input ? onRowMouseLeave(i, $event) : undefined"
                    v-bind="safeAttrs(entry.attrs)"
                  >
                    <slot name="item" :item="entry">
                      <span
                        v-if="entry.icon"
                        :class="uiParts.icon.class"
                        :style="uiParts.icon.style"
                      >
                        <component :is="entry.icon" />
                      </span>
                      <span :class="uiParts.itemLabel.class" :style="uiParts.itemLabel.style">
                        <slot v-if="$slots.label" name="label" :item="entry">{{
                          entry.label
                        }}</slot>
                        <template v-else>{{ entry.label }}</template>
                      </span>
                      <span
                        v-if="entry.shortcut"
                        :class="uiParts.shortcut.class"
                        :style="uiParts.shortcut.style"
                      >
                        {{ entry.shortcut }}
                      </span>
                      <span
                        v-if="entry.items"
                        :class="uiParts.chevron.class"
                        :style="uiParts.chevron.style"
                        aria-hidden="true"
                      >
                        <svg viewBox="0 0 16 16" width="14" height="14" fill="none">
                          <path
                            d="M6 4l4 4-4 4"
                            stroke="currentColor"
                            stroke-width="1.5"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                          />
                        </svg>
                      </span>
                    </slot>
                    <!-- Outside the slot: a custom row still shows its checked state. -->
                    <!-- No `appear`: only a check on a row already showing draws in (shared/tick.css). -->
                    <BaseTransition v-bind="transitionProps({ name: 'ui-tick' })">
                      <span
                        v-if="isCheckable(entry) && entry.checked"
                        :class="[uiParts.check.class, 'ui-tick']"
                        :style="uiParts.check.style"
                        aria-hidden="true"
                      >
                        <svg viewBox="0 0 16 16" width="14" height="14" fill="none">
                          <path
                            d="M3.5 8.5l3 3 6-7"
                            pathLength="1"
                            stroke="currentColor"
                            stroke-width="1.5"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                          />
                        </svg>
                      </span>
                    </BaseTransition>
                  </component>
                </template>
              </MenuGroupBlock>
              <div
                v-if="virtualActive"
                class="ui-menu-spacer"
                role="none"
                :style="{ blockSize: `${bottomSpacerHeight}px` }"
              />
              <!-- Mounted on first open only, so a long list doesn't build a closed Menu per branch row.
                   Teleported to ancestor to stay in same DOM subtree for outside-click detection.
                   #item is forwarded through `relayItemSlot` so a custom row keeps applying at
                   every nesting depth instead of reverting to the default row past level one. -->
              <template v-for="i in mountedSubmenus" :key="`submenu-${i}`">
                <MenuSelf
                  v-if="submenuItems(i) && positionerEl"
                  :ref="submenuRef(i)"
                  :items="submenuItems(i)"
                  :trigger-el="rowEls[i]"
                  v-model:open="submenuOpen[i]"
                  :open-path="revealedRow === i ? openPath?.slice(1) : undefined"
                  :side="submenuSide()"
                  align="start"
                  :teleport-to="positionerEl"
                  :ui="props.ui"
                  @select="(item) => onDescendantSelect(item, i)"
                  @collapse="() => collapseSubmenu(i)"
                  @active="(value) => onChildActive(i, value)"
                  @mouseenter="onSubmenuPanelMouseEnter(i)"
                  @mouseleave="onSubmenuPanelMouseLeave(i)"
                >
                  <template v-if="$slots.item" #item="{ item: nestedItem }">
                    <component :is="relayItemSlot" :item="nestedItem as T" />
                  </template>
                  <template v-if="$slots.label" #label="{ item: nestedItem }">
                    <component :is="relayLabelSlot" :item="nestedItem as T" />
                  </template>
                </MenuSelf>
              </template>
            </template>
            <!-- Inside the list, so it moves with the list as it eases to its new height. -->
            <div
              v-if="items && !$slots.default && !entries.length"
              aria-hidden="true"
              :class="uiParts.empty.class"
              :style="uiParts.empty.style"
            >
              <slot name="empty">{{ messages.menu.empty }}</slot>
            </div>
          </div>
          <!-- Read out while focus stays in a field; there before it fills, or it isn't announced. -->
          <span v-if="items && !$slots.default" role="status" class="ui-menu-status">
            <slot v-if="!entries.length" name="empty">{{ messages.menu.empty }}</slot>
          </span>
          <div v-if="$slots.footer" :class="uiParts.footer.class" :style="uiParts.footer.style">
            <slot name="footer" />
          </div>
        </div>
      </div>
    </BaseTransition>
  </Teleport>
</template>

<script setup lang="ts" generic="T extends MenuItemData = MenuItemData">
import { useModelProp } from '../../composables/useModelProp'
import type { Component } from 'vue'
import './Menu.css'
import '../shared/tick.css'
import '../shared/tokens.css'
import '../../motion/timing.css'
import {
  BaseTransition,
  computed,
  inject,
  getCurrentScope,
  nextTick,
  onBeforeUnmount,
  provide,
  reactive,
  shallowReactive,
  shallowRef,
  useAttrs,
  useSlots,
  useTemplateRef,
  watch,
  watchEffect,
} from 'vue'
import { transitionProps } from '../../motion/transitionProps'
import { omitAttrs, useAttrListeners } from '../../composables/forwardedListeners'
import type { VNodeChild } from 'vue'
import { createSlotRelay } from '../../composables/useSlotRelay'
// Explicit self-import for the recursive submenu (see the template). `<Menu>` by name relies on
// `resolveComponent('Menu', true)`, which returns the bare string — not the component — inside a
// Vapor render, so the submenu renders as a stray `<menu>` element with its props dropped. The
// circular import resolves fine: the default export is defined by instantiation time, long after
// this module finishes evaluating.
import MenuSelf from './Menu.vue'
import MenuGroupBlock from '../internal/MenuGroupBlock.vue'
import { elementOf, isRtl, nativeTag, useSlotPresence } from '../../composables/dom'
import { usePopover } from '../../composables/usePopover'
import type { PopoverOpenChangeDetails } from '../../composables/usePopover'
import { useMenu } from '../../composables/useMenu'
import { loadMenuInput, loadSubmenuGrace, menuInput } from '../../composables/lazyParts'
import type { SubmenuGrace } from '../../composables/submenuGrace'
import { useLazyVirtualizer } from '../../composables/lazyVirtualizer'
import { useComponentMotion } from '../../motion/useComponentMotion'
import { whenPlaced } from '../../composables/useSelectPanelMotion'
import { useHoverIndicator } from '../../composables/useHoverIndicator'
import { menuMessages, useMessages } from '../../messages'
import { useEasedHeight } from '../../composables/useEasedHeight'
import type { MenuInput } from '../../composables/menuInput'
import type { VirtualElement } from '../../composables/useFloatingPosition'
import '../shared/indicator.css'
import { useClassMerge, resolveUiPart } from '../../classes'
import { themeScopeKey, useThemedUi } from '../../theme'
import { useOwnerScope } from '../../composables/ownerScope'
import { normalizeText } from '../../composables/normalizeText'
import { panelWidthStyle } from '../../composables/panelWidth'
import { safeAttrs, safeTag } from '../../composables/safeAttrs'
import { menuHoverOpenKey, menuLevelKey, menuTriggerKey } from './menuTypes'
import type { MenuSelectDetails } from './menuTypes'
import type {
  MenuEntry,
  MenuGroup,
  MenuItemData,
  MenuProps,
  MenuRow,
  MenuSeparator,
  MenuSide,
  MenuAlign,
} from './menuTypes'
import { vScrollMask } from '../../directives/vScrollMask'

defineOptions({ inheritAttrs: false })

interface MenuPanelProps<T extends MenuItemData> extends Omit<
  MenuProps<T>,
  'trigger' | 'insertText'
> {
  /** The element the panel anchors to, resolved by Menu.vue. */
  anchor: HTMLElement | null
  /** A rect the panel opens at instead, such as the caret's. */
  reference?: VirtualElement | null
  /** The field that keeps focus and drives the rows, resolved by Menu.vue. */
  input?: HTMLElement | null
  menuId: string
  labelledBy?: string
  initialFocusEdge?: 'first' | 'last'
}

const props = withDefaults(
  defineProps<
    MenuPanelProps<T> & {
      /** Whether the menu is open. @default false */
      open?: boolean
      /** Read to tell a `v-model:open` from a starting value. */
      'onUpdate:open'?: (value: boolean) => void
    }
  >(),
  {
    open: undefined,
    // 'start', not centered—menus align to trigger edge, not centered under it.
    side: 'bottom',
    align: 'start',
    sideOffset: 8,
    alignOffset: 0,
    closeOnEsc: true,
    closeOnOutside: true,
    closeOnHistoryBack: false,
    forceMount: false,
    teleportTo: 'body',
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

const emit = defineEmits<{
  /** Fires before the menu closes, with the reason; `details.cancel()` keeps it open. */
  'open-change': [value: boolean, details: PopoverOpenChangeDetails]
  /** Fires when a data-driven row is activated, including rows in submenus. */
  select: [item: T, details: MenuSelectDetails]
  /** Fires on ArrowLeft inside the menu (ArrowRight right to left); a parent menu uses it to close this submenu. */
  collapse: []
  /** Fires when the pointer enters or leaves any submenu row or panel in this subtree; a parent menu uses it to stay open. */
  active: [value: boolean]
  /** Fires when `open` changes (`v-model:open`). */
  'update:open': [value: boolean]
}>()

defineSlots<{
  /** Trigger markup. Menu wires the click and anchors the panel to it, so render only the button. */
  trigger(props: { open: boolean }): unknown
  /** Content above the item list, outside its scroll region; it stays put while `items` scrolls. */
  header(): unknown
  /** Override one data-driven row's content while keeping its behavior. */
  item(props: { item: T }): unknown
  /** Override a row's text only; its icon, shortcut and submenu chevron stay. */
  label(props: { item: T }): unknown
  /** A group's label content, read as the group's name. `group` is the object you passed. */
  'group-label'(props: { group: MenuGroup<T> }): unknown
  /** Fully custom menu content. Render your own `role="menuitem"` markup; Menu ignores `items`. */
  default(props: {
    close: () => void
    open: boolean
    isClosing: boolean
    cancelClose: () => void
    panelEl: HTMLElement | null
    placement: string
    /** Live panel height budget in pixels, or `null` when unconstrained. Size your own scroll region
     * against it, as the built-in item list does. */
    maxHeight: number | null
  }): unknown
  /** Content below the item list, outside its scroll region; it stays put while `items` scrolls. */
  footer(): unknown
  /** Replaces the "No results" line shown when `items` is empty. */
  empty(): unknown
}>()

const slots = useSlots()
const hasSlot = useSlotPresence(slots)

// Renders the consumer's own #item slot for a nested submenu row. Captured from THIS instance
// here, so forwarding it into the child <Menu> (see the template) can't turn into a self-call —
// a bare `<slot name="item">` there re-resolves against the submenu under the Vapor compiler.
const relayItemSlot = createSlotRelay<{ item: T }>(
  (relayProps) => slots.item?.(relayProps) as VNodeChild,
  ['item'],
)
const relayLabelSlot = createSlotRelay<{ item: T }>(
  (relayProps) => slots.label?.(relayProps) as VNodeChild,
  ['item'],
)

function isSeparator(entry: MenuRow<T> | MenuRow<MenuItemData>): entry is MenuSeparator {
  return (entry as MenuSeparator).type === 'separator'
}

// Groups open up into their rows, so every index below counts rows only; `blocks` puts the labels
// back around them when drawing.
const layout = computed(() => {
  const rows: MenuRow<T>[] = []
  const blocks: { group?: MenuGroup<T>; start: number; end: number }[] = []
  let loose: (typeof blocks)[number] | undefined
  for (const entry of props.items ?? []) {
    if ((entry as MenuGroup<T>).type === 'group') {
      const group = entry as MenuGroup<T>
      // A group with no rows draws nothing, its label included.
      if (!group.items.length) continue
      loose = undefined
      blocks.push({ group, start: rows.length, end: rows.length + group.items.length })
      rows.push(...group.items)
    } else {
      if (!loose) blocks.push((loose = { start: rows.length, end: rows.length }))
      rows.push(entry as MenuRow<T>)
      loose.end = rows.length
    }
  }
  return { rows, blocks, grouped: blocks.some((block) => block.group) }
})
const entries = computed(() => layout.value.rows)

function isCheckable(entry: MenuItemData): boolean {
  return entry.checked !== undefined && !entry.items
}

// A row with nested `items` is a submenu trigger — always a button,
// regardless of `as` (expand-on-activate, not navigate-on-activate).
function tagOf(entry: MenuItemData): string | Component {
  return entry.items ? 'button' : safeTag(entry.as ?? 'button', 'button')
}

// The trigger lives in Menu.vue; the panel anchors to what it resolves.
const triggerElRef = computed(() => props.anchor)

// Which end of the list takes focus once the panel is ready (ARIA menu button: ArrowUp -> last).
let focusOnReady: 'first' | 'last' = props.initialFocusEdge ?? 'first'
function setFocusEdge(edge: 'first' | 'last') {
  focusOnReady = edge
}

const positionerEl = useTemplateRef<HTMLElement>('positioner')
const panelEl = useTemplateRef<HTMLElement>('panel')
// A submenu opens toward the end of the line: to the left, right to left.
const submenuSide = (): MenuSide => (isRtl(panelEl.value) ? 'left' : 'right')
const attrs = useAttrs()
// Your `aria-label` names the menu itself, not the panel around it.
const ownLabel = computed(() => attrs['aria-label'] as string | undefined)
const panelAttrs = useAttrListeners(
  () => panelEl.value,
  () => omitAttrs(attrs, ['aria-label']),
)
const listEl = useTemplateRef<HTMLElement>('list')
// Rows filtered while open (a field driving it, a search in the header): the rows change at once
// and the list eases to its new height with a soft moving edge, as CommandPalette's does.
useEasedHeight({
  el: () => listEl.value,
  source: entries,
  enabled: () => props.motion !== false && !virtualActive.value && maxHeight.value != null,
})
const indicatorEl = useTemplateRef<HTMLElement>('indicatorEl')
// The hover and keyboard highlight slides between rows; a submenu's rows have their own.
const rowIndicator = useHoverIndicator(listEl, {
  itemSelector: '.ui-menu-item',
  scope: '.ui-menu-body',
  scroller: true,
  keepOnDisabled: true,
  indicatorEl,
})
const indicatorStyle = rowIndicator.style
const cx = useClassMerge()
const themedUi = useThemedUi(
  (theme) => theme.menu,
  () => props.ui,
)
// Re-apply theme scope on Teleported node since it breaks CSS custom-property inheritance.
const themeScope = inject(themeScopeKey, undefined)
// A consumer's scoped CSS reaches the teleported panel.
useOwnerScope(
  () => positionerEl.value,
  () => panelEl.value,
  '.ui-menu-header,.ui-menu-body,.ui-menu-item-icon,.ui-menu-item-chevron,.ui-menu-group,.ui-menu-group-label,.ui-menu-footer',
)
// Each level's panel carries `data-level`, so CSS can style one level, like a second menu.
const level = inject(menuLevelKey, 0) + 1
const messages = useMessages({ menu: menuMessages })
provide(menuLevelKey, level)
// The top panel's trigger (or a ContextMenu's target) is every level's: a submenu's anchor is its row.
const menuTrigger =
  level === 1
    ? (inject(menuTriggerKey, undefined) ?? (() => props.anchor ?? null))
    : inject(menuTriggerKey, () => null)
if (level === 1) provide(menuTriggerKey, menuTrigger)
const selectDetails = (): MenuSelectDetails => ({ trigger: menuTrigger() })
const openedOnHover = inject(menuHoverOpenKey, undefined)
// Rows whose submenu the pointer opened; the keyboard (ArrowRight, Enter) takes a row back out.
const hoverOpened = new Set<number>()
provide(menuHoverOpenKey, (row) => [...hoverOpened].some((i) => rowEls[i] === row))

// Long data-driven lists render only the rows in view, between two spacers.
const VIRTUALIZE_THRESHOLD = 100
const ROW_ESTIMATE = 36
const virtualActive = computed(
  // Labels make rows uneven, so a grouped menu always renders whole, as a grouped Select does.
  () => !hasSlot('default') && !layout.value.grouped && entries.value.length > VIRTUALIZE_THRESHOLD,
)
const virtualizer = useLazyVirtualizer(
  {
    containerEl: listEl,
    count: () => (virtualActive.value ? entries.value.length : 0),
    dynamic: () => virtualActive.value,
    estimateSize: ROW_ESTIMATE,
    // Its rows carry no data-virtual-index, so there is no row to keep: no focus listeners.
    keepFocused: false,
  },
  () => virtualActive.value,
)
// New ref callbacks once it lands, so the rows already drawn report their height to it.
watch(virtualizer.ready, () => rowRefs.clear(), { flush: 'sync' })
// A long list's first open waits for it: the panel stays hidden and unplaced till then.
let shown = false
const placedEl = computed(() => {
  if (!open.value) shown = false
  else if (virtualizer.ready.value || !virtualActive.value) shown = true
  return shown || !open.value ? positionerEl.value : null
})

const {
  positionerStyle,
  placement,
  transformOrigin,
  maxHeight,
  isClosing,
  close,
  requestClose,
  cancelClose,
  layerIndex,
} = usePopover(open, {
  // A field driving the rows keeps focus: Tab leaves it as usual.
  tabIntoPanel: () => !props.input,
  keepOpenOnOpenerFocus: level > 1,
  triggerEl: triggerElRef,
  referenceEl: computed(() => props.reference ?? props.anchor),
  positionerEl: placedEl,
  side: () => props.side,
  align: () => props.align,
  sideOffset: () => props.sideOffset,
  alignOffset: () => props.alignOffset,
  closeOnEsc: () => props.closeOnEsc,
  closeOnOutside: () => props.closeOnOutside,
  closeOnHistoryBack: () => props.closeOnHistoryBack,
  beforeClose: () => props.beforeClose,
  maxHeightCap: () => props.maxPanelHeight,
  matchReferenceWidth: () => props.panelWidth === 'trigger',
  onOpenChange: (value, details) => emit('open-change', value, details),
})

const motion = useComponentMotion({
  name: 'Menu',
  role: 'overlay',
  key: 'menu',
  mainPart: 'panel',
  parts: () => ({ positioner: positionerEl.value, panel: panelEl.value }),
  root: () => panelEl.value,
  motion: () => props.motion,
  // The built-in look as data: it opens from a touch further than it closes to, scaling from the
  // trigger via the panel's own transform-origin, on the enter tokens. forceMount leaves it to you.
  defaults: () => ({ panel: { opacity: 0, scale: '0.97' } }),
  exitDefaults: () => ({ panel: { opacity: 0, scale: '0.99' } }),
  timing: () => ({ duration: 'var(--ui-duration-enter)', easing: 'var(--ui-ease-out)' }),
  owns: () => true,
  // A panel whose rows change while open (a filter, a second level) eases to its new size.
  resizes: true,
  trigger: () => triggerElRef.value,
  ready: () => whenPlaced(() => positionerStyle.value.visibility === 'visible'),
})
const { phase } = motion
const motionTransition = motion.transition
const motionHooks = computed(() => {
  const { css: _css, ...hooks } = motionTransition.value
  return {
    ...hooks,
    onBeforeEnter: (el: Element) => {
      hooks.onBeforeEnter?.(el)
      phase.value = 'entering'
    },
    onAfterEnter: () => (phase.value = 'entered'),
    onBeforeLeave: () => (phase.value = 'leaving'),
    onAfterLeave: () => (phase.value = 'left'),
  }
})

// The panel's Teleport and Transition wait for the first open; a closed menu skips them.
let everShown = false
const panelMounted = computed(() => (everShown ||= open.value || props.forceMount))

// Same shared-layer-stack stacking as Popover.vue/Dialog.vue - see Popover's own comment.
const zIndex = computed(() => `calc(var(--ui-z-dialog, 50) + ${Math.max(0, layerIndex())})`)

const rowEls = reactive<Record<number, HTMLElement | null>>({})
const submenuOpen = reactive<Record<number, boolean>>({})
// Rows whose submenu has opened; kept mounted after closing so the exit runs.
const mountedSubmenus = shallowReactive(new Set<number>())

function openSubmenu(i: number, hover = false) {
  // Only a closed submenu becomes hover-opened; every other open clears it.
  if (hover && !submenuOpen[i]) hoverOpened.add(i)
  else if (!hover) hoverOpened.delete(i)
  mountedSubmenus.add(i)
  submenuOpen[i] = true
}

function submenuItems(i: number): ReadonlyArray<MenuEntry<MenuItemData>> | undefined {
  const entry = entries.value[i]
  return entry && !isSeparator(entry) ? entry.items : undefined
}

// A component row (a Vapor one exposes no element) resolves through its rendered root.
function rowElOf(i: number, el: unknown): HTMLElement | null {
  if (!el) return null
  return (
    elementOf(el) ?? panelEl.value?.querySelector<HTMLElement>(`[data-menu-index="${i}"]`) ?? null
  )
}

// Stable ref callbacks: an inline arrow makes Vue call it with null, then the element, every update.
const rowRefs = new Map<number, (el: unknown) => void>()
// Rows are keyed by item, so a filter moves one into a place another leaves: that one's null can
// come after the new row's element. A place is cleared once the update is through, if still gone.
const leaving = new Set<number>()
function clearLeft() {
  for (const i of leaving) {
    if (rowEls[i]?.isConnected) continue
    rowEls[i] = null
    virtualizer.measureRow(i, null)
  }
  leaving.clear()
}
function rowRef(i: number) {
  let fn = rowRefs.get(i)
  if (!fn) {
    fn = (ref) => {
      const el = rowElOf(i, ref)
      if (!el) {
        if (!leaving.size) void nextTick(clearLeft)
        leaving.add(i)
        return
      }
      rowEls[i] = el
      virtualizer.measureRow(i, el)
    }
    rowRefs.set(i, fn)
  }
  return fn
}

const rowHovered: Record<number, boolean> = {}
const panelHovered: Record<number, boolean> = {}
// Tracks descendant hover to keep ancestors alive during pointer descent.
const childActive: Record<number, boolean> = {}
const closeTimers: Record<number, ReturnType<typeof setTimeout> | undefined> = {}
let openTimer: ReturnType<typeof setTimeout> | undefined

function closeAllSubmenusExcept(except?: number) {
  for (const key of Object.keys(submenuOpen)) {
    const index = Number(key)
    if (index === except) continue
    submenuOpen[index] = false
    rowHovered[index] = false
    panelHovered[index] = false
    childActive[index] = false
    clearTimeout(closeTimers[index])
  }
}

// Radix's: quick enough to feel direct, long enough that a sweep down the list opens nothing.
const HOVER_OPEN_DELAY = 100
const HOVER_CLOSE_DELAY = 200

// Row & panel are not siblings (teleported). Only close if neither is hovered AND no descendant is active.
function scheduleClose(i: number) {
  clearTimeout(closeTimers[i])
  closeTimers[i] = setTimeout(() => {
    if (!rowHovered[i] && !panelHovered[i] && !childActive[i]) submenuOpen[i] = false
  }, HOVER_CLOSE_DELAY)
}

// Report own subtree's hover status to parent (debounce happens in scheduleClose, not here).
let reportedActive = false
function updateActive() {
  const value =
    Object.values(rowHovered).some(Boolean) ||
    Object.values(panelHovered).some(Boolean) ||
    Object.values(childActive).some(Boolean)
  if (value === reportedActive) return
  reportedActive = value
  emit('active', value)
}

// The safe triangle: heading from a row to its open submenu across other rows, the pointer keeps it
// open while it moves inside the triangle from where it left the row to the submenu's near edge.
const submenus: Record<number, { panelEl?: HTMLElement | null } | null> = {}
const submenuRefs = new Map<number, (el: unknown) => void>()
function submenuRef(i: number) {
  let fn = submenuRefs.get(i)
  if (!fn) {
    fn = (el) => (submenus[i] = el as { panelEl?: HTMLElement | null } | null)
    submenuRefs.set(i, fn)
  }
  return fn
}
let grace: SubmenuGrace | undefined
function loadGrace() {
  if (grace || typeof window === 'undefined') return
  void loadSubmenuGrace().then(
    (kit) => (grace ??= kit.createSubmenuGrace(() => listEl.value, afterGrace)),
  )
}
// Let go by leaving the triangle or resting, the row under the pointer counts as entered now.
function afterGrace(i: number, j: number, row: HTMLElement | null | undefined) {
  const entry = entries.value[j]
  if (j !== i && entry && !isSeparator(entry) && entry.items) onRowMouseEnter(j, entry.disabled)
  else if (!panelHovered[i]) scheduleClose(i)
  if (row && j !== i) focusItem(row, { preventScroll: true })
}
onBeforeUnmount(() => grace?.end())
// Fetched once the items have a submenu, so it's ready before the pointer first leaves a row.
watchEffect(() => entries.value.some((entry) => !isSeparator(entry) && entry.items) && loadGrace())

// Debounce open to avoid flickering on pointer pass-through.
function onRowMouseEnter(i: number, disabled?: boolean) {
  if (disabled) return
  rowHovered[i] = true
  // On the way to another row's submenu: noted, acted on once the pointer leaves the triangle.
  const held = grace?.holding()
  if (held !== undefined && held !== i) return
  grace?.end()
  clearTimeout(closeTimers[i])
  clearTimeout(openTimer)
  openTimer = setTimeout(() => {
    closeAllSubmenusExcept(i)
    openSubmenu(i, true)
  }, HOVER_OPEN_DELAY)
  updateActive()
}
function onRowMouseLeave(i: number, event?: MouseEvent) {
  rowHovered[i] = false
  clearTimeout(openTimer)
  if (!(submenuOpen[i] && event && grace?.start(i, event, submenus[i]?.panelEl))) scheduleClose(i)
  updateActive()
}
// Submenu's panel receives these via fallthrough attrs (inheritAttrs:false).
function onSubmenuPanelMouseEnter(i: number) {
  grace?.end()
  panelHovered[i] = true
  clearTimeout(closeTimers[i])
  updateActive()
}
function onSubmenuPanelMouseLeave(i: number) {
  panelHovered[i] = false
  scheduleClose(i)
  updateActive()
}
// Descendant's active report keeps this level and ancestors alive.
function onChildActive(i: number, value: boolean) {
  childActive[i] = value
  if (value) clearTimeout(closeTimers[i])
  else scheduleClose(i)
  updateActive()
}

// Use focusItem not bare .focus() to keep parent's roving tabindex correct.
function collapseSubmenu(i: number) {
  submenuOpen[i] = false
  rowHovered[i] = false
  panelHovered[i] = false
  childActive[i] = false
  clearTimeout(closeTimers[i])
  focusItem(rowEls[i] ?? undefined)
}

// Select bubbles and closes whole chain unless keepOpen set (native menu behavior).
function onDescendantSelect(item: MenuItemData, i: number) {
  emit('select', item as T, selectDetails())
  if (!item.keepOpen) {
    submenuOpen[i] = false
    rowHovered[i] = false
    panelHovered[i] = false
    childActive[i] = false
    clearTimeout(closeTimers[i])
    close()
  }
}

const { onKeydown, focusFirst, focusItem } = useMenu({
  listEl,
  onSelect: (itemEl) => {
    // Data-driven rows carry index; custom-slot rows don't—but both flow here for close policy.
    const indexAttr = itemEl.dataset.menuIndex
    if (indexAttr !== undefined) {
      const entry = entries.value[Number(indexAttr)]
      if (entry && !isSeparator(entry)) {
        const details = selectDetails()
        emit('select', entry, details)
        entry.onSelect?.(details)
      }
    }
    // Space toggles a checkbox or radio row and keeps the menu open (APG); Enter closes it.
    if (itemEl.dataset.keepOpen === undefined && !spaceToggle) close()
  },
  onExpand: (itemEl) => {
    const indexAttr = itemEl.dataset.menuIndex
    if (indexAttr === undefined) return
    const i = Number(indexAttr)
    clearTimeout(openTimer)
    clearTimeout(closeTimers[i])
    closeAllSubmenusExcept(i)
    // Opened by hover already: no open to watch, so focus moves in here.
    if (hoverOpened.delete(i) && submenuOpen[i]) {
      submenus[i]?.panelEl
        ?.querySelector<HTMLElement>(
          ':is([role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"]):not(:disabled):not([aria-disabled="true"])',
        )
        ?.focus()
      return
    }
    openSubmenu(i)
    // Submenu's own focusFirst watcher handles focus (same mechanism as every Menu).
  },
  onCollapse: () => emit('collapse'),
})

// Row whose submenu `openPath` opened; only that submenu inherits the rest of the path, so a
// later hover/keyboard open of any submenu starts at its first row as usual.
const revealedRow = shallowRef<number | null>(null)
watch(
  () => revealedRow.value != null && !!submenuOpen[revealedRow.value],
  (stillOpen) => {
    if (!stillOpen) revealedRow.value = null
  },
)

function revealOpenPath(): boolean {
  const [head, ...rest] = props.openPath ?? []
  if (head === undefined || !entries.value.length) return false
  const i = entries.value.findIndex(
    (entry) => !isSeparator(entry) && !entry.disabled && (entry.value ?? entry.label) === head,
  )
  if (i < 0) return false
  const reveal = (row: HTMLElement) => {
    focusItem(row)
    if (rest.length > 0 && (entries.value[i] as MenuItemData).items) {
      closeAllSubmenusExcept(i)
      revealedRow.value = i
      openSubmenu(i)
    }
  }
  const row = rowEls[i]
  if (row) {
    reveal(row)
    return true
  }
  // A long list may not have rendered that row yet.
  if (!virtualActive.value) return false
  virtualizer.scrollToIndex(i, 'center')
  void nextTick(() => {
    const rendered = rowEls[i]
    if (rendered) reveal(rendered)
    else focusEdge()
  })
  return true
}

// Gate focus on visibility:hidden resolution (floating-ui's async computePosition).
watch(
  () => open.value && positionerStyle.value.visibility === 'visible',
  (ready) => {
    if (!ready) return
    // A field driving the rows keeps focus; the highlight shows once the panel does.
    if (props.input) return startFromInput()
    // Opened by hovering its row: focus stays on the row, as in a native menu.
    if (openedOnHover?.(triggerElRef.value)) return
    nextTick(() => focusHeaderField() || revealOpenPath() || focusEdge())
  },
)

// A header field with `autofocus` (or CascadeSelect's search box) gets focus on open instead of
// the first row, as in a Dialog.
function focusHeaderField(): boolean {
  const field = panelEl.value?.querySelector<HTMLElement>('[data-menu-autofocus], [autofocus]')
  field?.focus()
  return !!field
}

// Down from a header field moves into the rows.
function onHeaderKeydown(event: KeyboardEvent) {
  if (event.key !== 'ArrowDown' || event.defaultPrevented) return
  event.preventDefault()
  focusFirst()
}

function focusEdge() {
  const edge = focusOnReady
  focusOnReady = 'first'
  if (edge === 'first') return focusFirst()
  if (virtualActive.value) return focusIndex(stepEnabled(entries.value.length, -1))
  const rows = listEl.value?.querySelectorAll<HTMLElement>(
    ':is([role="menuitem"], [role="menuitemcheckbox"]):not(:disabled):not([aria-disabled="true"])',
  )
  focusItem(rows?.[rows.length - 1])
}

// Rows follow their item, not their place: a filter moves a row instead of rewriting another's
// avatar and text in place. No `value`, or a repeated one, falls back to the place.
function rowKeys(items: readonly MenuEntry<T>[]): (string | number)[] {
  const seen = new Set<string>()
  return items.map((entry, i) => {
    const value = (entry as MenuItemData).value
    if (typeof value !== 'string' || seen.has(value)) return i
    seen.add(value)
    return `v:${value}`
  })
}
const renderedEntries = computed(() => {
  const items = entries.value
  const keys = rowKeys(items)
  if (!virtualActive.value) return items.map((entry, i) => ({ entry, i, key: keys[i]! }))
  return virtualizer.items.value.map(({ index }) => ({
    entry: items[index]!,
    i: index,
    key: keys[index]!,
  }))
})
// One run of rows, or one per group and per run between groups.
const renderedBlocks = computed(() => {
  if (!layout.value.grouped) return [{ key: 'rows', group: undefined, rows: renderedEntries.value }]
  // A group by its label, so one dropping out of a filter doesn't hand its box to the next.
  const seen = new Map<string, number>()
  return layout.value.blocks.map((block, n) => {
    if (!block.group)
      return {
        key: `rows-${n}`,
        group: undefined,
        rows: renderedEntries.value.slice(block.start, block.end),
      }
    const count = seen.get(block.group.label) ?? 0
    seen.set(block.group.label, count + 1)
    return {
      key: `group:${block.group.label}:${count}`,
      group: block.group,
      rows: renderedEntries.value.slice(block.start, block.end),
    }
  })
})
const topSpacerHeight = computed(() => virtualizer.items.value[0]?.start ?? 0)
const bottomSpacerHeight = computed(() => {
  const rows = virtualizer.items.value
  const last = rows[rows.length - 1]
  return last ? Math.max(0, virtualizer.totalSize.value - (last.start + last.size)) : 0
})

// The panel takes the width of the widest row rendered so far, so it never narrows mid-scroll.
const lockedWidth = shallowRef(0)
watch(
  virtualizer.items,
  () => {
    const width = virtualActive.value ? (listEl.value?.offsetWidth ?? 0) : 0
    if (width > lockedWidth.value) lockedWidth.value = width
  },
  { flush: 'post' },
)
watch(open, (value) => {
  if (!value) lockedWidth.value = 0
  if (!value) fromInput?.stop()
  // Keys typed while the panel is still being placed already move the rows.
  else if (props.input) void nextTick(() => open.value && startFromInput())
})
// {} not undefined: undefined clears the whole style attribute, dropping v-scroll-mask's vars.
const virtualListStyle = computed(() =>
  virtualActive.value && lockedWidth.value
    ? { minInlineSize: `${lockedWidth.value}px`, boxSizing: 'border-box' as const }
    : {},
)

// Keyboard moves span the whole list, not only the rendered rows.
let activeIndex = -1
function onListFocusin(event: FocusEvent) {
  const index = (event.target as HTMLElement).dataset?.menuIndex
  if (index !== undefined) activeIndex = Number(index)
}
function isEnabledIndex(i: number): boolean {
  const entry = entries.value[i]
  return !!entry && !isSeparator(entry) && !entry.disabled
}
function stepEnabled(from: number, delta: 1 | -1): number | undefined {
  const count = entries.value.length
  for (let step = 1; step <= count; step++) {
    const i = (((from + delta * step) % count) + count) % count
    if (isEnabledIndex(i)) return i
  }
  return undefined
}
function focusIndex(i: number | undefined) {
  if (i === undefined) return
  activeIndex = i
  virtualizer.scrollToIndex(i)
  void nextTick(() => focusItem(rowEls[i] ?? undefined))
}

const TYPEAHEAD_RESET_MS = 500
let typeahead = ''
let typeaheadTimer: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => clearTimeout(typeaheadTimer))

function onVirtualKeydown(event: KeyboardEvent): boolean {
  const count = entries.value.length
  const focused = document.activeElement as HTMLElement | null
  const onRow = !!focused && focused !== listEl.value && !!listEl.value?.contains(focused)
  const current = onRow ? Number(focused!.dataset.menuIndex ?? activeIndex) : activeIndex
  let target: number | undefined
  switch (event.key) {
    case 'ArrowDown':
      target = stepEnabled(current, 1)
      break
    case 'ArrowUp':
      target = stepEnabled(current === -1 ? 0 : current, -1)
      break
    case 'Home':
      target = stepEnabled(-1, 1)
      break
    case 'End':
      target = stepEnabled(count, -1)
      break
    case ' ':
      return false
    default: {
      if (event.key.length !== 1 || event.ctrlKey || event.metaKey || event.altKey) return false
      // Read as Select reads letters: É is an e.
      typeahead += normalizeText(event.key)
      clearTimeout(typeaheadTimer)
      typeaheadTimer = setTimeout(() => {
        typeahead = ''
      }, TYPEAHEAD_RESET_MS)
      // A second letter refines the search, so the current row can still match.
      const start = current === -1 ? 0 : typeahead.length > 1 ? current : current + 1
      for (let step = 0; step < count && target === undefined; step++) {
        const i = (start + step) % count
        const entry = entries.value[i]!
        if (
          isEnabledIndex(i) &&
          normalizeText((entry as MenuItemData).label.trim()).startsWith(typeahead)
        )
          target = i
      }
      if (target === undefined) return true
    }
  }
  event.preventDefault()
  focusIndex(target)
  return true
}
let spaceToggle = false
function onListKeydown(event: KeyboardEvent) {
  if (virtualActive.value && onVirtualKeydown(event)) return
  const focused = document.activeElement
  spaceToggle =
    event.key === ' ' && !!focused?.matches('[role="menuitemcheckbox"], [role="menuitemradio"]')
  onKeydown(event)
  spaceToggle = false
}

// The row under the mouse takes focus, so Enter activates the highlighted row.
const EDITABLE = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])'
function onListPointermove(event: PointerEvent) {
  if (
    event.pointerType === 'touch' ||
    !(event.target instanceof Element) ||
    grace?.holding() !== undefined
  )
    return
  const row = event.target.closest<HTMLElement>(
    ':is([role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"], [role="option"])',
  )
  if (!row || row === document.activeElement || row.closest('.ui-menu-body') !== listEl.value)
    return
  if (row.matches(':disabled, [aria-disabled="true"]')) return
  // The pointer moves the active row, so Enter in the field picks what it points at.
  if (props.input) return fromInput?.point(Number(row.dataset.menuIndex))
  if (document.activeElement?.matches(EDITABLE)) return
  focusItem(row, { preventScroll: true })
}

// A field driving the rows (`input`): its code is its own chunk, which Menu starts loading at setup.
let fromInput: MenuInput | undefined
const optionId = (i: number) => `${props.menuId}-option-${i}`
const panelScope = getCurrentScope()
// A start deferred to the next tick, or to the chunk loading, can land after the panel is gone.
let gone = false
function startFromInput() {
  if (gone) return
  if (fromInput) return fromInput.ready()
  const loaded = menuInput()
  if (!loaded) return void loadMenuInput().then(() => open.value && props.input && startFromInput())
  fromInput = panelScope?.run(() =>
    loaded.createMenuInput({
      field: () => props.input,
      menuId: () => props.menuId,
      open,
      entries,
      rowEls,
      indicator: rowIndicator,
      stepEnabled,
      reveal: (i) => (virtualActive.value ? (virtualizer.scrollToIndex(i), true) : false),
    }),
  )
  fromInput?.ready()
}
onBeforeUnmount(() => {
  gone = true
  fromInput?.stop()
})
// The panel sets up on its first open, already open.
if (open.value && props.input) void nextTick(() => open.value && startFromInput())
function onPanelMousedown(event: MouseEvent) {
  // A press keeps focus in the field.
  if (fromInput?.isListening()) event.preventDefault()
}

// Before a scroll unmounts the focused row, focus moves to the list and its submenu closes.
watch(
  virtualizer.items,
  (rows) => {
    if (!virtualActive.value || rows.length === 0) return
    const first = rows[0]!.index
    const last = rows[rows.length - 1]!.index
    const inView = (i: number) => i >= first && i <= last
    const focused = document.activeElement
    if (!inView(activeIndex) && focused === rowEls[activeIndex]) {
      listEl.value?.focus({ preventScroll: true })
    }
    for (const key of Object.keys(submenuOpen)) {
      const i = Number(key)
      if (submenuOpen[i] && !inView(i)) {
        submenuOpen[i] = false
        rowHovered[i] = false
        panelHovered[i] = false
        childActive[i] = false
      }
    }
  },
  { flush: 'pre' },
)

// Until floating-ui reports a height, the viewport bounds the list so it doesn't render every row.
const panelMaxHeightStyle = computed(() => {
  if (maxHeight.value != null) return { maxHeight: `${maxHeight.value}px` }
  return virtualActive.value ? { maxHeight: '100vh' } : {}
})

// Parts that follow only the theme and `ui`, resolved in one pass.
const uiParts = computed(() => {
  const ui = themedUi()
  return {
    positioner: resolveUiPart(cx, ui?.positioner, 'ui-menu-positioner'),
    panel: resolveUiPart(cx, ui?.panel, 'ui-menu-panel'),
    header: resolveUiPart(cx, ui?.header, 'ui-menu-header'),
    footer: resolveUiPart(cx, ui?.footer, 'ui-menu-footer'),
    body: resolveUiPart(cx, ui?.body, 'ui-menu-body'),
    item: resolveUiPart(cx, ui?.item, 'ui-menu-item'),
    icon: resolveUiPart(cx, ui?.icon, 'ui-menu-item-icon'),
    chevron: resolveUiPart(cx, ui?.chevron, 'ui-menu-item-chevron'),
    itemLabel: resolveUiPart(cx, ui?.itemLabel, 'ui-menu-item-label'),
    shortcut: resolveUiPart(cx, ui?.shortcut, 'ui-menu-item-shortcut'),
    separator: resolveUiPart(cx, ui?.separator, 'ui-menu-separator'),
    check: resolveUiPart(cx, ui?.check, 'ui-menu-item-check'),
    empty: resolveUiPart(cx, ui?.empty, 'ui-menu-empty'),
  }
})

// Resolved placement after floating-ui flips (e.g., "top" becomes "bottom" if no room).
const resolvedSide = computed(() => placement.value.split('-')[0] as MenuSide)
const resolvedAlign = computed<MenuAlign>(() => {
  const align = placement.value.split('-')[1]
  return align === 'start' || align === 'end' ? align : 'center'
})

defineExpose({
  /** Panel element (null while closed). */
  panelEl,
  /** Positioning wrapper around the panel (null while closed). */
  positionerEl,
  /** Item list element (null while closed). */
  listEl,
  /** The hover and keyboard highlight, sliding between rows (null while closed). Under a ConfigProvider with `motion: false` it moves at once, for your own animation. */
  highlightEl: indicatorEl,
  /** Resolved placement after flipping, e.g. `'bottom-start'`. */
  placement,
  /** Inline positioning style applied to the positioner. */
  positionerStyle,
  /** `true` while a `beforeClose` close is pending. */
  isClosing,
  /** @internal For Menu.vue's trigger. */
  requestClose,
  /** @internal */
  setFocusEdge,
  /** @internal */
  focusEdge,
  /** Closes the menu, running `@open-change` and `beforeClose` first. */
  close,
  /** Cancels a close pending in `beforeClose` and keeps the menu open. */
  cancelClose,
})
</script>
