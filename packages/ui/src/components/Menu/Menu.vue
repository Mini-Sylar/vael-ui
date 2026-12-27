<template>
  <span
    v-if="$slots.trigger"
    ref="triggerWrapper"
    class="ui-menu-trigger"
    @click="toggle"
    @keydown="onTriggerKeydown"
    @pointerenter="warm"
    @pointerdown="warm"
    @focusin="warm"
  >
    <slot name="trigger" :open="open" />
  </span>
  <!-- The panel sets up on the first open: closed, a Menu costs its trigger, not a menu. -->
  <MenuPanel
    v-if="mounted"
    ref="panel"
    v-bind="{ ...$attrs, ...panelProps() }"
    v-model:open="open"
    :items="items"
    :anchor="triggerElRef ?? fieldEl"
    :reference="caretRef"
    :input="fieldEl"
    :menu-id="menuId"
    :labelled-by="labelledBy"
    :initial-focus-edge="pendingEdge"
    @open-change="onOpenChange"
    @select="onSelect"
    @collapse="emit('collapse')"
    @active="(value: boolean) => emit('active', value)"
  >
    <template v-if="$slots.header" #header><slot name="header" /></template>
    <template v-if="$slots.default" #default="slotProps"><slot v-bind="slotProps" /></template>
    <template v-if="$slots['group-label']" #group-label="slotProps"
      ><slot name="group-label" v-bind="slotProps"
    /></template>
    <template v-if="$slots.item" #item="slotProps"
      ><slot name="item" v-bind="slotProps"
    /></template>
    <template v-if="$slots.label" #label="slotProps"
      ><slot name="label" v-bind="slotProps"
    /></template>
    <template v-if="$slots.footer" #footer><slot name="footer" /></template>
    <template v-if="$slots.empty" #empty><slot name="empty" /></template>
  </MenuPanel>
</template>

<script lang="ts">
// Import then export: the Vapor generator rewrites import paths, not export-from ones.
import type {
  MenuAlign,
  MenuEntry,
  MenuGroup,
  MenuItemData,
  MenuProps,
  MenuSelectDetails,
  MenuSeparator,
  MenuSide,
  TriggerRef,
} from './menuTypes'
export type {
  MenuAlign,
  MenuEntry,
  MenuGroup,
  MenuItemData,
  MenuProps,
  MenuSelectDetails,
  MenuSeparator,
  MenuSide,
}
</script>

<script setup lang="ts" generic="T extends MenuItemData = MenuItemData">
import type { ElementAttrs } from '../../attrs'
import { forwardedProps, useModelProp } from '../../composables/useModelProp'
import {
  computed,
  getCurrentInstance,
  getCurrentScope,
  onBeforeUpdate,
  onMounted,
  onScopeDispose,
  onUpdated,
  shallowRef,
  useId,
  useTemplateRef,
  watch,
  watchEffect,
} from 'vue'
import { preloadMotion } from '../../motion/useComponentMotion'
import MenuPanel from './MenuPanel.vue'
import { elementOf, resolvePastDisplayContents } from '../../composables/dom'
import { useOwnerScope, useRootScope } from '../../composables/ownerScope'
import {
  HIDDEN_STYLE,
  isVirtualElement,
  loadFloatingUi,
} from '../../composables/useFloatingPosition'
import {
  loadMenuInput,
  loadSubmenuGrace,
  loadTabIndicator,
  menuInput,
} from '../../composables/lazyParts'
import { watchRendered } from '../../composables/watchRendered'
import type { PopoverCloseReason, PopoverOpenChangeDetails } from '../../composables/usePopover'
import type { FieldWord } from '../../composables/menuInput'
import type { MenuGroup as Group } from './menuTypes'

defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<
    MenuProps<T> & {
      /** Whether the menu is open. @default false */
      open?: boolean
      /** Read to tell a `v-model:open` from a starting value. */
      'onUpdate:open'?: (value: boolean) => void
    } & /* @vue-ignore */ ElementAttrs<'onSelect'>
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
  /** Fires when a data-driven row is activated, including rows in submenus; `details.trigger` is the element the menu opened from. */
  select: [item: T, details: MenuSelectDetails]
  /** Fires on ArrowLeft inside the menu (ArrowRight right to left); a parent menu uses it to close this submenu. */
  collapse: []
  /** Fires when the pointer enters or leaves any submenu row or panel in this subtree; a parent menu uses it to stay open. */
  active: [value: boolean]
  /** Fires when `open` changes (`v-model:open`). */
  'update:open': [value: boolean]
  /**
   * With a text field as `triggerEl` and a `trigger`: what's typed after the trigger, each time it
   * changes, so you pass the `items` that match. `''` as it opens on a bare `@`: show them all.
   * Nothing else emits it.
   */
  'update:query': [value: string]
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

// Vapor's v-if fragment hides the panel from this component: hand the owner's scoped-CSS ids down.
useOwnerScope()

// What the panel needs fetched before its first open, as when it set up at mount.
if (typeof window !== 'undefined') {
  void loadFloatingUi()
  // The row highlight's code, so the first highlight shows with the panel instead of fading in.
  void loadTabIndicator()
  // Only a prefetch: a submenu loads it itself when it opens.
  watchRendered(
    () => props.items,
    (items) => {
      const hasSubmenu = (entry: unknown) => !!(entry as MenuItemData).items
      const nested = ((items ?? []) as unknown[]).some((entry) =>
        (entry as Group<T>).type === 'group'
          ? (entry as Group<T>).items.some(hasSubmenu)
          : hasSubmenu(entry),
      )
      if (nested) void loadSubmenuGrace()
    },
    { immediate: true },
  )
}

interface MenuPanelExposed {
  panelEl: HTMLElement | null
  positionerEl: HTMLElement | null
  listEl: HTMLElement | null
  highlightEl: HTMLElement | null
  placement: string
  positionerStyle: Record<string, string>
  isClosing: boolean
  close: () => void
  cancelClose: () => void
  requestClose: (reason: PopoverCloseReason, event?: Event) => void
  setFocusEdge: (edge: 'first' | 'last') => void
  focusEdge: () => void
}
const panel = useTemplateRef<MenuPanelExposed>('panel')
let everOpened = false
// Set up, still closed, once the pointer or focus reaches the trigger: the click then opens at once.
const warmed = shallowRef(false)
const warm = () => (warmed.value = true)
preloadMotion('menu', () => props.motion)
const mounted = computed(() => (everOpened ||= open.value || props.forceMount || warmed.value))

const triggerWrapper = useTemplateRef<HTMLElement>('triggerWrapper')
// External triggerEl prop overrides slot-based trigger. `.ui-menu-trigger` is `display: contents` (see Menu.css), so it has a zero rect — resolve past it to the real trigger element, or floating-ui anchors the panel at (0,0).
// That resolution reads layout, so it waits for the first open; a MutationObserver finds the box again when the wrapper's content changes.
// Watched by the effect that names the menu below, which follows the wrapper already.
const triggerVersion = shallowRef(0)
let observed: HTMLElement | null = null
let observer: MutationObserver | undefined
onScopeDispose(() => observer?.disconnect())
let triggerWanted = false
const resolvedTriggerEl = computed<HTMLElement | null>(() => {
  void triggerVersion.value
  const el = triggerWrapper.value
  if (!el || !(triggerWanted ||= open.value)) return null
  return resolvePastDisplayContents(el)
})

// A text field as `triggerEl`: it opens at the caret, measured once as it opens.
const caretRef = computed(() => {
  if (isVirtualElement(props.triggerEl)) return props.triggerEl
  const field = open.value ? fieldEl.value : null
  return field ? (menuInput()?.caretAnchor(field) ?? null) : null
})
const triggerElRef = computed<HTMLElement | null>(() =>
  props.triggerEl !== undefined
    ? isVirtualElement(props.triggerEl) || fieldEl.value
      ? null
      : elementOf(props.triggerEl, 'Menu triggerEl')
    : resolvedTriggerEl.value,
)
// A text field as `triggerEl` keeps focus and drives the menu: an Input's or Textarea's own
// field, or an input, a textarea or an editable element you pass.
const EDITABLE = 'input, textarea, [contenteditable]:not([contenteditable="false"])'
// `trigger` alone counts: the field's ref may still be undefined on the first render.
const drivesByField =
  !!props.trigger || (props.triggerEl !== undefined && !isVirtualElement(props.triggerEl))
const fieldEl = computed<HTMLElement | null>(() => {
  const ref = props.triggerEl as { inputEl?: unknown; textareaEl?: unknown } | null | undefined
  if (!ref || isVirtualElement(ref)) return null
  const own = ref.textareaEl ?? ref.inputEl
  const el = own instanceof HTMLElement ? own : elementOf(ref as TriggerRef)
  return el?.matches(EDITABLE) ? el : null
})

useRootScope(() => triggerWrapper.value)

// The panel takes everything but what the field's word needs, which stays here.
function panelProps() {
  const { trigger: _trigger, insertText: _insertText, ...rest } = forwardedProps(props)
  return rest
}

// The word a field's `trigger` starts opens the menu, reports its query and gets the pick. Its code
// loads with the field: a button's menu sets up nothing for this.
let fieldWord: FieldWord<T> | undefined
if (drivesByField) {
  const scope = getCurrentScope()!
  watch(
    fieldEl,
    (field) => {
      if (!field || fieldWord) return
      const start = ({ createFieldWord }: typeof import('../../composables/menuInput')) => {
        if (!scope.active) return
        fieldWord ??= scope.run(() =>
          createFieldWord<T>({
            field: fieldEl,
            open,
            trigger: () => props.trigger,
            insertText: (item) => props.insertText?.(item),
            onQuery: (query) => emit('update:query', query),
          }),
        )
      }
      // Loaded already, it listens at once: a key typed meanwhile would go unread.
      const loaded = menuInput()
      if (loaded) start(loaded)
      else void loadMenuInput().then(start)
    },
    { immediate: true },
  )
}
function onOpenChange(value: boolean, details: PopoverOpenChangeDetails) {
  if (!value) fieldWord?.dismiss()
  emit('open-change', value, details)
}
function onSelect(item: T, details: MenuSelectDetails) {
  fieldWord?.pick(item)
  emit('select', item, details)
}

function openMenu() {
  open.value = true
}
// Closing from the trigger runs @open-change and beforeClose like any other close.
function toggle(event: MouseEvent) {
  if (open.value && panel.value) panel.value.requestClose('trigger', event)
  else open.value = !open.value
}

// Which end of the list takes focus on a keyboard open; read by the panel when it first sets up.
let pendingEdge: 'first' | 'last' = 'first'
function onTriggerKeydown(event: KeyboardEvent) {
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
  // A consumer trigger (e.g. CascadeSelect) may handle it, and a vertical composite (toolbar)
  // uses Up/Down to move between its own items.
  if (event.defaultPrevented) return
  if ((event.currentTarget as HTMLElement).closest('[aria-orientation="vertical"]')) return
  event.preventDefault()
  pendingEdge = event.key === 'ArrowUp' ? 'last' : 'first'
  panel.value?.setFocusEdge(pendingEdge)
  if (open.value) panel.value?.focusEdge()
  else open.value = true
}

// Set the popup state on the slot's trigger, preferring a root that is itself the control.
const TRIGGER_SELECTOR = 'button, [role="button"], [role="combobox"], a[href]'
const menuId = useId()
const triggerId = useId()
const labelledBy = shallowRef<string>()
let named: Element | null | undefined
// A change inside the wrapper finds the box again and re-names the menu.
const vdom = !!getCurrentInstance()
function onTriggerMutation() {
  triggerVersion.value++
  if (vdom) syncTrigger()
}
function syncTrigger() {
  void triggerVersion.value
  const wrapper = triggerWrapper.value
  if (wrapper !== observed && typeof MutationObserver !== 'undefined') {
    observer?.disconnect()
    observed = wrapper
    if (wrapper)
      (observer ??= new MutationObserver(onTriggerMutation)).observe(wrapper, {
        childList: true,
        subtree: true,
      })
  }
  // A marked control wins over buttons placed before it, like CascadeSelect's `#start`.
  // Searched without layout, so a closed menu reads none; the box is the fallback once open.
  const trigger =
    wrapper?.querySelector<HTMLElement>('[data-menu-trigger]') ??
    wrapper?.querySelector<HTMLElement>(TRIGGER_SELECTOR) ??
    resolvedTriggerEl.value
  // The menu is named by what opens it: the trigger, a `triggerEl`, or a submenu's row.
  // One hidden from screen readers (ContextMenu's anchor) can't name it.
  const shown = props.triggerEl !== undefined ? triggerElRef.value : trigger
  const label = shown?.getAttribute('aria-hidden') === 'true' ? undefined : shown
  // Moved to another trigger: two elements can't share the id.
  if (named !== label && named?.id === triggerId) named.removeAttribute('id')
  named = label
  if (label && !label.id) label.id = triggerId
  labelledBy.value = label?.id || undefined
  if (!trigger) return
  trigger.setAttribute('aria-haspopup', 'menu')
  trigger.setAttribute('aria-expanded', String(open.value))
  if (open.value) trigger.setAttribute('aria-controls', menuId)
  else trigger.removeAttribute('aria-controls')
}
// The regular build syncs before each update, as the effect did (it renders `open`), and after one
// that replaced the wrapper; Vapor watches.
if (vdom) {
  onMounted(syncTrigger)
  onBeforeUpdate(syncTrigger)
  onUpdated(() => triggerWrapper.value !== observed && syncTrigger())
} else watchEffect(syncTrigger)

defineExpose({
  /** Panel element (null while closed). */
  get panelEl(): HTMLElement | null {
    return panel.value?.panelEl ?? null
  },
  /** Positioning wrapper around the panel (null while closed). */
  get positionerEl(): HTMLElement | null {
    return panel.value?.positionerEl ?? null
  },
  /** Item list element (null while closed). */
  get listEl(): HTMLElement | null {
    return panel.value?.listEl ?? null
  },
  /** The hover and keyboard highlight, sliding between rows (null while closed). Under a ConfigProvider with `motion: false` it moves at once, for your own animation. */
  get highlightEl(): HTMLElement | null {
    return panel.value?.highlightEl ?? null
  },
  /** Resolved placement after flipping, e.g. `'bottom-start'`. */
  get placement(): string {
    return panel.value?.placement ?? 'bottom'
  },
  /** Inline positioning style applied to the positioner. */
  get positionerStyle(): Record<string, string> {
    return panel.value?.positionerStyle ?? HIDDEN_STYLE
  },
  /** `true` while a `beforeClose` close is pending. */
  get isClosing(): boolean {
    return panel.value?.isClosing ?? false
  },
  /** Opens the menu. */
  open: openMenu,
  /** Opens or closes the menu. */
  toggle,
  /** Closes the menu, running `@open-change` and `beforeClose` first. */
  close: (): void => panel.value?.close(),
  /** Cancels a close pending in `beforeClose` and keeps the menu open. */
  cancelClose: (): void => panel.value?.cancelClose(),
})
</script>
