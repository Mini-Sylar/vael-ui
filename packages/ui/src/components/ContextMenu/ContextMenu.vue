<template>
  <span
    ref="wrapper"
    class="ui-context-menu-trigger"
    @contextmenu="onContextMenu"
    @keydown="onKeydown"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="clearPress"
    @pointercancel="clearPress"
  >
    <slot :open="open" />
  </span>
  <span ref="anchor" class="ui-context-menu-anchor" aria-hidden="true" />
  <Menu
    ref="menuInstance"
    v-model:open="open"
    :items="items"
    :trigger-el="anchorRef"
    :side="side"
    :align="align"
    :side-offset="sideOffset"
    :align-offset="alignOffset"
    :close-on-esc="closeOnEsc"
    :close-on-outside="closeOnOutside"
    :before-close="beforeClose"
    :force-mount="forceMount"
    :motion="menuMotion"
    :teleport-to="teleportTo"
    :scroll-fade="scrollFade"
    :ui="menuUi"
    v-bind="$attrs"
    @select="(item, details) => emit('select', item, details)"
    @open-change="(value, details) => emit('open-change', value, details)"
  >
    <template v-if="$slots.header" #header>
      <slot name="header" />
    </template>
    <template v-if="$slots.item" #item="{ item }">
      <slot name="item" :item="item" />
    </template>
    <template v-if="$slots.label" #label="{ item }">
      <slot name="label" :item="item" />
    </template>
    <template v-if="$slots['group-label']" #group-label="{ group }">
      <slot name="group-label" :group="group" />
    </template>
    <template v-if="$slots.footer" #footer>
      <slot name="footer" />
    </template>
  </Menu>
</template>

<script lang="ts">
import type {
  MenuAlign,
  MenuEntry,
  MenuGroup,
  MenuItemData,
  MenuSelectDetails,
  MenuSide,
} from '../Menu/Menu.vue'
import { menuTriggerKey } from '../Menu/menuTypes'
import { resolveUiPart, useClassMerge } from '../../classes'
import type { UiPartValue } from '../../classes'

export type ContextMenuSide = MenuSide
export type ContextMenuAlign = MenuAlign

export interface ContextMenuProps<T extends MenuItemData = MenuItemData> {
  /** Data-driven rows, in the same shape as Menu's `items`. */
  items?: ReadonlyArray<MenuEntry<T>>
  /** Disables both the right-click and long-press triggers. @default false */
  disabled?: boolean
  /** Adds a touch long-press trigger alongside the native `contextmenu` event. @default true */
  longPress?: boolean
  /** How long you hold a touch press, in ms, before the menu opens. @default 500 */
  longPressDelay?: number
  /** Which side of the cursor point the panel opens on. @default 'bottom' */
  side?: ContextMenuSide
  /** How the panel aligns against the cursor point along that side. @default 'start' */
  align?: ContextMenuAlign
  /** Gap between the cursor point and the panel, in pixels. @default 2 */
  sideOffset?: number
  /** Shifts the panel along the alignment axis, in pixels. @default 0 */
  alignOffset?: number
  /** Escape key closes the panel. @default true */
  closeOnEsc?: boolean
  /** Clicking outside the panel closes it. @default true */
  closeOnOutside?: boolean
  /** Runs before the menu closes. Return `true` to close it, `false` to keep it open, or a promise of either, like `() => confirmAction(…).result`. The menu stays open while the promise is pending. */
  beforeClose?: BeforeClose<PopoverCloseReason>
  /** Keeps it mounted while closed, toggled with `v-show`, so its content keeps its state. It opens and closes with its own motion, as without it. @default false */
  forceMount?: boolean
  /**
   * How the menu moves, like Menu's. `false` opens and closes it at once. An object moves it your
   * way: values for the `panel` part, `{ spring }`, or `enter` / `leave` hooks. Unset, it follows
   * the nearest ConfigProvider's style.
   */
  motion?: MenuMotion
  /** Teleport target: a CSS selector or element. @default 'body' */
  teleportTo?: string | HTMLElement
  /**
   * Masks the panel's top/bottom edge as its content scrolls under it, signaling there's more.
   * @default true
   */
  scrollFade?: boolean
  /** Class and style overrides for each part. */
  ui?: Partial<{
    positioner: UiPartValue
    panel: UiPartValue
    header: UiPartValue
    footer: UiPartValue
    /** The scrolling box around the rows. */
    body: UiPartValue
    /** Each row. */
    item: UiPartValue
    /** The icon at the start of an item. */
    icon: UiPartValue
    /** An item's text. */
    itemLabel: UiPartValue
    /** An item's `shortcut` text. */
    shortcut: UiPartValue
    /** The chevron on an item that opens a submenu. */
    chevron: UiPartValue
    /** A group's box, around its label and rows. */
    group: UiPartValue
    /** A group's label. */
    groupLabel: UiPartValue
    /** The line between items. */
    separator: UiPartValue
    /** The check on a checked item. */
    check: UiPartValue
    /** The line shown when `items` is empty. */
    empty: UiPartValue
  }>
}
</script>

<!--
  Wraps Menu (no custom popover/keyboard logic). Point-anchor solved with real
  zero-size DOM node instead of virtual element (Menu.vue not modified).
  Reopening moves anchor, then closes/reopens to recompute position.
-->
<script setup lang="ts" generic="T extends MenuItemData = MenuItemData">
import type { ElementAttrs } from '../../attrs'
import { useModelProp } from '../../composables/useModelProp'
import type { PopoverCloseReason } from '../../composables/usePopover'
import type { BeforeClose, MenuMotion } from '../../motion/types'
import { overStyleKey, useMotionStyle } from '../../motion/context'
import './ContextMenu.css'
import '../shared/tokens.css'
import '../../motion/timing.css'
import { computed, nextTick, onScopeDispose, provide, useTemplateRef, watch } from 'vue'
import type { ComponentExposed } from 'vue-component-type-helpers'
import Menu from '../Menu/Menu.vue'
import { focusTargetIn } from '../../composables/dom'
import { PRESS_FOCUS } from '../../composables/dragDom'
import { focusIsFromKeyboard } from '../../composables/useFocusVisible'
import { contextTarget, setContextTarget } from '../../composables/contextTarget'
import type { PopoverOpenChangeDetails } from '../../composables/usePopover'
import { useThemedUi } from '../../theme'
import { useOwnerScope, useRootScope } from '../../composables/ownerScope'

defineOptions({ inheritAttrs: false })

// Hands a consumer's scoped CSS on to the teleported panel inside.
useOwnerScope()

const props = withDefaults(
  defineProps<
    ContextMenuProps<T> & {
      /** Whether the menu is open. @default false */
      open?: boolean
      /** Read to tell a `v-model:open` from a starting value. */
      'onUpdate:open'?: (value: boolean) => void
    } & /* @vue-ignore */ ElementAttrs<'disabled' | 'onSelect'>
  >(),
  {
    open: undefined,
    disabled: false,
    longPress: true,
    longPressDelay: 500,
    // Same defaults as Menu's own bottom/start — but here that reads as "the
    // panel's top-left corner is pinned to the cursor, expanding down-right,"
    // the universal native context-menu layout. sideOffset is much smaller
    // than Menu's own 8px default: the anchor IS the cursor, not a button with
    // its own footprint to clear.
    side: 'bottom',
    align: 'start',
    sideOffset: 2,
    alignOffset: 0,
    closeOnEsc: true,
    closeOnOutside: true,
    forceMount: false,
    motion: undefined,
    teleportTo: 'body',
    scrollFade: true,
  },
)
const open = useModelProp<boolean>(
  props,
  'open',
  (value) => emit('update:open', value),
  () => false,
)
// A style's `contextMenu` key, under your own `motion`: context menus styled apart from the `menu` key.
const motionStyle = useMotionStyle()
const menuMotion = computed(() =>
  overStyleKey<MenuMotion>(motionStyle?.value?.contextMenu, props.motion),
)

const emit = defineEmits<{
  /** Fires before the menu closes, with the reason; `details.cancel()` keeps it open. */
  'open-change': [value: boolean, details: PopoverOpenChangeDetails]
  /** Fires when a data-driven row is activated, including rows in submenus; `details.trigger` is the element it opened for. */
  select: [item: T, details: MenuSelectDetails]
  /** Fires when `open` changes (`v-model:open`). */
  'update:open': [value: boolean]
}>()

defineSlots<{
  /** Wrapped content, such as a card, row or image. Right-clicking it, or long-pressing it on touch, opens the menu. What you clicked carries `data-context-open` while the menu is open, to style its row with `:has([data-context-open])`. */
  default(props: { open: boolean }): unknown
  /** Forwarded to Menu's own `#header`. */
  header(): unknown
  /** Override one data-driven row's content while keeping its behavior. */
  item(props: { item: T }): unknown
  /** Override a row's text only; its icon and shortcut stay. Forwarded to Menu's own `#label`. */
  label(props: { item: T }): unknown
  /** A group's label content. Forwarded to Menu's own `#group-label`. */
  'group-label'(props: { group: MenuGroup<T> }): unknown
  /** Forwarded to Menu's own `#footer`. */
  footer(): unknown
}>()

const wrapperEl = useTemplateRef<HTMLElement>('wrapper')
useRootScope(() => wrapperEl.value)
const anchorEl = useTemplateRef<HTMLElement>('anchor')
// One object for the menu to read the anchor through: the anchor landing re-renders neither.
// On a server there's no anchor, as before (and no HTMLElement to check it against).
const anchorRef =
  typeof window === 'undefined'
    ? null
    : {
        get el() {
          return anchorEl.value
        },
      }
const menuRef = useTemplateRef<ComponentExposed<typeof Menu>>('menuInstance')

function setAnchorPosition(x: number, y: number) {
  const el = anchorEl.value
  if (!el) return
  el.style.left = `${x}px`
  el.style.top = `${y}px`
  // A transformed or filtered ancestor turns `fixed` into
  // "relative to that ancestor", so correct by wherever the anchor really landed.
  const rect = el.getBoundingClientRect()
  if (rect.left !== x) el.style.left = `${2 * x - rect.left}px`
  if (rect.top !== y) el.style.top = `${2 * y - rect.top}px`
}

// Closing returns focus to what had it, else to what was right-clicked, never to the page.
let returnTo: HTMLElement | null = null
let openPanel: HTMLElement | null = null
// What it opened for (the row right-clicked, or openAt's target): `select` details' trigger.
let openedFor: HTMLElement | null = null
provide(menuTriggerKey, () => openedFor)
// The element right-clicked, marked while the menu is open.
let marked: Element | null = null
function rememberFocus(on: EventTarget | null) {
  const active = document.activeElement
  const before = openedFor
  marked = on instanceof Element ? on : null
  openedFor = marked && focusableFrom(marked)
  if (openPanel?.contains(active)) {
    // Reopened on another row: focus that was going back to the last one goes to this one.
    if (returnTo === before) returnTo = openedFor
    return
  }
  if (active instanceof HTMLElement && active !== document.body) returnTo = active
  else returnTo = openedFor
}
// The nearest focusable ancestor, else the nearest element with a box (focused with tabindex -1).
function focusableFrom(target: Element): HTMLElement | null {
  let boxed: HTMLElement | null = null
  for (let el: Element | null = target; el; el = el.parentElement) {
    if (!(el instanceof HTMLElement) || el === document.body) continue
    if (focusTargetIn(el) === el) return el
    if (!boxed && el.getClientRects().length > 0) boxed = el
  }
  return boxed
}
function restoreFocus() {
  // Reopened at a new point: keep the target for the real close.
  if (open.value) return
  const back = returnTo
  const panel = openPanel
  returnTo = openPanel = null
  const active = document.activeElement
  if (!back?.isConnected || (active && active !== document.body && !panel?.contains(active))) return
  if (back.tabIndex < 0 && !back.hasAttribute('tabindex')) {
    back.setAttribute('tabindex', '-1')
    back.addEventListener('blur', () => back.removeAttribute('tabindex'), { once: true })
  }
  // Closed with the mouse, the row takes no focus ring.
  back.focus(focusIsFromKeyboard() ? { preventScroll: true } : PRESS_FOCUS)
}
watch(
  open,
  (value) => {
    if (value) {
      openPanel = menuRef.value?.positionerEl ?? null
      // Here, not where it's asked to open: a parent's `v-model:open` answers later, or refuses.
      setContextTarget(marked)
    }
    // After Menu's own restore, which can't reach the zero-size anchor it opened from.
    else
      nextTick(() => {
        restoreFocus()
        // Focus is back first, so a list can give the highlight to the row that has it.
        if (!open.value) unmark()
      })
  },
  { flush: 'post' },
)
// Another context menu may be open by now, for an element of its own.
function unmark() {
  if (marked && contextTarget() === marked) setContextTarget(null)
}
onScopeDispose(unmark)

function openAt(x: number, y: number, target: Element | null = null) {
  rememberFocus(target)
  return show(x, y)
}

let shownAt: { x: number; y: number } | null = null
async function show(x: number, y: number) {
  // Already open at this point (Android fires contextmenu on a long press too): keep it.
  if (
    open.value &&
    shownAt &&
    Math.hypot(x - shownAt.x, y - shownAt.y) <= LONG_PRESS_MOVE_TOLERANCE
  )
    return
  shownAt = { x, y }
  setAnchorPosition(x, y)
  if (open.value) {
    open.value = false
    await nextTick()
  }
  open.value = true
}

function onContextMenu(event: MouseEvent) {
  // The long press that fired this contextmenu must not open the menu a second time.
  clearPress()
  if (props.disabled) return
  event.preventDefault()
  rememberFocus(event.target)
  show(event.clientX, event.clientY)
}

// Shift+F10 or the ContextMenu key, which macOS never turns into a contextmenu event: opens below
// the focused element. Handled here on every OS, so the native event never fires.
function onKeydown(event: KeyboardEvent) {
  if (event.key !== 'ContextMenu' && !(event.key === 'F10' && event.shiftKey)) return
  if (props.disabled) return
  event.preventDefault()
  const target = event.target as Element
  const rect = target.getBoundingClientRect()
  const rtl = getComputedStyle(target).direction === 'rtl'
  rememberFocus(target)
  show(rtl ? rect.right : rect.left, rect.bottom)
}

// Long-press (touch only): pointerdown + timer, cancelled by movement (scroll/drag detection).
const LONG_PRESS_MOVE_TOLERANCE = 10
let pressTimer: ReturnType<typeof setTimeout> | undefined
let pressStart: { x: number; y: number } | null = null

function clearPress() {
  clearTimeout(pressTimer)
  pressTimer = undefined
  pressStart = null
}

function onPointerDown(event: PointerEvent) {
  if (props.disabled || !props.longPress || event.pointerType !== 'touch') return
  clearPress()
  pressStart = { x: event.clientX, y: event.clientY }
  const { clientX, clientY, target } = event
  pressTimer = setTimeout(() => {
    pressStart = null
    rememberFocus(target)
    show(clientX, clientY)
  }, props.longPressDelay)
}

function onPointerMove(event: PointerEvent) {
  if (!pressStart) return
  const dx = event.clientX - pressStart.x
  const dy = event.clientY - pressStart.y
  if (Math.hypot(dx, dy) > LONG_PRESS_MOVE_TOLERANCE) clearPress()
}

onScopeDispose(() => clearTimeout(pressTimer))

const themedUi = useThemedUi(
  (theme) => theme.contextMenu,
  () => props.ui,
)
const cx = useClassMerge()
// Its own classes on Menu's parts, so a theme's `contextMenu` reaches them and `menu` doesn't.
const menuUi = computed(() => {
  const ui = themedUi()
  return {
    positioner: resolveUiPart(cx, ui?.positioner, 'ui-context-menu-positioner'),
    panel: resolveUiPart(cx, ui?.panel, 'ui-context-menu-panel'),
    header: resolveUiPart(cx, ui?.header, 'ui-context-menu-header'),
    footer: resolveUiPart(cx, ui?.footer, 'ui-context-menu-footer'),
    body: resolveUiPart(cx, ui?.body, 'ui-context-menu-body'),
    item: resolveUiPart(cx, ui?.item, 'ui-context-menu-item'),
    icon: resolveUiPart(cx, ui?.icon, 'ui-context-menu-icon'),
    itemLabel: resolveUiPart(cx, ui?.itemLabel, 'ui-context-menu-item-label'),
    shortcut: resolveUiPart(cx, ui?.shortcut, 'ui-context-menu-shortcut'),
    chevron: resolveUiPart(cx, ui?.chevron, 'ui-context-menu-chevron'),
    group: resolveUiPart(cx, ui?.group, 'ui-context-menu-group'),
    groupLabel: resolveUiPart(cx, ui?.groupLabel, 'ui-context-menu-group-label'),
    separator: resolveUiPart(cx, ui?.separator, 'ui-context-menu-separator'),
    check: resolveUiPart(cx, ui?.check, 'ui-context-menu-check'),
    empty: resolveUiPart(cx, ui?.empty, 'ui-context-menu-empty'),
  }
})

defineExpose({
  /** Element wrapping the default slot; listens for right-click and long-press. */
  wrapperEl,
  /** Zero-size element placed at the open point; the panel anchors to it. */
  anchorEl,
  /** Panel element (null while closed). */
  panelEl: computed(() => menuRef.value?.panelEl ?? null),
  /** Positioning wrapper around the panel (null while closed). */
  positionerEl: computed(() => menuRef.value?.positionerEl ?? null),
  /** Item list element (null while closed). */
  listEl: computed(() => menuRef.value?.listEl ?? null),
  /** `true` while a `beforeClose` close is pending. */
  isClosing: computed(() => menuRef.value?.isClosing ?? false),
  /** Opens the menu at a viewport point, for example from a custom "⋮" button. Pass the element it's for (an event's `target`) so focus goes back to it on close. It carries `data-context-open` meanwhile, and a hover highlight stays on its row. */
  openAt,
  /** Closes the menu, running `@open-change` and `beforeClose` first. */
  close: () => menuRef.value?.close(),
  /** Cancels a close pending in `beforeClose` and keeps the menu open. */
  cancelClose: () => menuRef.value?.cancelClose(),
})
</script>
