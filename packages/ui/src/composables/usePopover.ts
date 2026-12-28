import { nextTick, onMounted, onScopeDispose, toValue, watch } from 'vue'
import type { MaybeRefOrGetter, Ref } from 'vue'
import type { Side } from '@floating-ui/dom'
import { inOpenerLayers, isComposing, useLayer } from './useLayerStack'
import { useFloatingPosition } from './useFloatingPosition'
import type { Align, VirtualElement } from './useFloatingPosition'
import { focusTargetIn, getFocusable, placeFocus, TAB_FOCUS } from './dom'
import type { ElRef } from './dom'
import type { Later } from '../motion/later'
import { runOrLater } from '../motion/later'
import { useCloseGuard } from './useCloseGuard'
import { useLazyHistoryEntry } from './lazyHistoryEntry'
import type { BeforeClose } from '../motion/types'

export type PopoverCloseReason =
  | 'trigger'
  | 'hover'
  | 'escape'
  | 'outside'
  | 'history'
  | 'programmatic'

export interface PopoverOpenChangeDetails {
  reason: PopoverCloseReason
  event?: Event
  cancel: () => void
}

export interface UsePopoverOptions {
  triggerEl: ElRef<HTMLElement | null>
  /** What the panel is placed against, when not the trigger: the caret's rect, for a list opened from text. */
  referenceEl?: ElRef<HTMLElement | VirtualElement | null>
  positionerEl: ElRef<HTMLElement | null>
  side?: MaybeRefOrGetter<Side>
  align?: MaybeRefOrGetter<Align>
  sideOffset?: MaybeRefOrGetter<number>
  alignOffset?: MaybeRefOrGetter<number>
  /** Forwarded to `useFloatingPosition` verbatim — see its own docs. Default false; only Select's panel passes true, Popover/Menu/Tooltip pass nothing and stay byte-for-byte unaffected. */
  matchReferenceWidth?: MaybeRefOrGetter<boolean>
  /** Forwarded to `useFloatingPosition` verbatim — caps the panel's height budget even when the viewport has more room. */
  maxHeightCap?: MaybeRefOrGetter<number | undefined>
  closeOnEsc?: MaybeRefOrGetter<boolean>
  closeOnOutside?: MaybeRefOrGetter<boolean>
  onOpenChange?: (value: boolean, details: PopoverOpenChangeDetails) => void
  /** Getter so the underlying prop stays reactive without being invoked by `toValue`. */
  beforeClose?: () => BeforeClose<PopoverCloseReason> | undefined
  /** Region this popover is scoped to, for Escape-key layer ownership. Omit for page-level. */
  scope?: ElRef<HTMLElement | null>
  /** Tab from the trigger enters the panel, and Tab past its ends closes it and continues from the trigger. For panels that take focus (Popover, Menu); leave off where focus stays on the trigger (Combobox). */
  tabIntoPanel?: MaybeRefOrGetter<boolean>
  /** Adds a history entry while open, so a back gesture closes the panel instead of leaving the page. */
  closeOnHistoryBack?: MaybeRefOrGetter<boolean | undefined>
  /** Focus moving into a panel this one was opened from keeps it open: a submenu, whose parent decides. */
  keepOpenOnOpenerFocus?: boolean
  /** @internal Holds the open watchers until `later` starts (the panel's first load). */
  later?: Later
}

export function usePopover(open: Ref<boolean>, options: UsePopoverOptions) {
  const { positionerStyle, placement, transformOrigin, maxHeight } = useFloatingPosition({
    referenceEl: options.referenceEl ?? options.triggerEl,
    floatingEl: options.positionerEl,
    active: open,
    side: options.side,
    align: options.align,
    sideOffset: options.sideOffset,
    alignOffset: options.alignOffset,
    matchReferenceWidth: options.matchReferenceWidth,
    maxHeightCap: options.maxHeightCap,
    holdFacingEdge: true,
    later: options.later,
  })

  const {
    isClosing,
    close: closeGuarded,
    cancelClose,
  } = useCloseGuard(open, () => options.beforeClose?.())

  function requestClose(reason: PopoverCloseReason, event?: Event) {
    if (!open.value) return
    if (isClosing.value) return
    let cancelled = false
    const details: PopoverOpenChangeDetails = {
      reason,
      event,
      cancel: () => {
        cancelled = true
      },
    }
    options.onOpenChange?.(false, details)
    if (cancelled) return
    // Escape, outside, the trigger: the panel closing itself, with no page change behind it.
    ownClose = reason !== 'programmatic'

    closeGuarded(reason)
  }

  let ownClose = false
  const historyEntry = useLazyHistoryEntry(options.closeOnHistoryBack, () =>
    requestClose('history'),
  )

  function close() {
    requestClose('programmatic')
  }

  if (typeof window === 'undefined') {
    return {
      positionerStyle,
      placement,
      transformOrigin,
      maxHeight,
      isClosing,
      close,
      requestClose,
      cancelClose,
      layerIndex: () => 0,
    }
  }

  const layer = useLayer({
    scope: options.scope,
    content: options.positionerEl,
    anchor: options.triggerEl,
    overlay: true,
  })
  let isOpen = false

  function onDocumentKeydown(event: KeyboardEvent) {
    // A layer above already handled this Escape and popped itself; without
    // this, the popover underneath would see itself topmost and close too.
    if (event.defaultPrevented || isComposing(event)) return
    if (!layer.isTopmost()) return
    if (event.key === 'Escape' && toValue(options.closeOnEsc ?? true)) {
      event.preventDefault()
      requestClose('escape', event)
    }
  }

  function isOutside(target: EventTarget | null): boolean {
    if (!(target instanceof Node)) return false
    // Trigger is consumer's job; don't close on trigger click.
    if (options.triggerEl.value?.contains(target)) return false
    if (options.positionerEl.value?.contains(target)) return false
    return true
  }

  // Touch and pen: a press outside may be the start of a scroll, so close on its release instead.
  let pendingTouch: number | undefined
  function onDocumentPointerdown(event: PointerEvent) {
    pendingTouch = undefined
    if (!layer.isTopmost()) return
    if (!toValue(options.closeOnOutside ?? true)) return
    if (!isOutside(event.target)) return
    if (event.pointerType && event.pointerType !== 'mouse') pendingTouch = event.pointerId
    else requestClose('outside', event)
  }
  function onDocumentPointerup(event: PointerEvent) {
    if (pendingTouch === undefined || event.pointerId !== pendingTouch) return
    pendingTouch = undefined
    if (layer.isTopmost()) requestClose('outside', event)
  }
  // The browser took the touch over for a scroll or zoom.
  function onDocumentPointercancel(event: PointerEvent) {
    if (event.pointerId === pendingTouch) pendingTouch = undefined
  }

  // Tab doesn't fire pointerdown; must close on focus-outside for keyboard.
  function onDocumentFocusin(event: FocusEvent) {
    const panel = options.positionerEl.value
    if (panel?.contains(event.target as Node | null)) {
      focusWasInside = true
      lastPanel = panel
    }
    if (!layer.isTopmost()) return
    if (!toValue(options.closeOnOutside ?? true)) return
    if (!isOutside(event.target)) return
    const target = event.target as Node
    // Safari focuses the box around a pressed trigger, not the trigger.
    if (options.triggerEl.value && target.contains(options.triggerEl.value)) return
    if (options.keepOpenOnOpenerFocus && inOpenerLayers(options.triggerEl.value, target)) return
    requestClose('outside', event)
  }

  // The panel is teleported, so it isn't next to its trigger in tab order.
  // Tab from the trigger steps into the panel; Tab past either end of the
  // panel closes it and carries on from the trigger, instead of dropping
  // focus at the end of <body>. Bubble phase, so a focus trap inside the
  // panel handles its own Tab first.
  function onDocumentTab(event: KeyboardEvent) {
    if (event.key !== 'Tab' || event.defaultPrevented) return
    // Option+Tab is how Safari reaches buttons: a Tab like any other.
    if (event.ctrlKey || event.metaKey) return
    if (!layer.isTopmost()) return
    const panel = options.positionerEl.value
    const trigger = options.triggerEl.value
    const active = document.activeElement
    if (!panel || !(trigger instanceof HTMLElement) || !(active instanceof HTMLElement)) return
    const inside = getFocusable(panel)
    if (trigger.contains(active)) {
      if (event.shiftKey || inside.length === 0) return
      event.preventDefault()
      inside[0]!.focus(TAB_FOCUS)
      return
    }
    if (!panel.contains(active)) return
    const index = inside.indexOf(active)
    if (index === -1 && !event.shiftKey && inside.length > 0) {
      event.preventDefault()
      inside[0]!.focus(TAB_FOCUS)
      return
    }
    const leaving = event.shiftKey ? index <= 0 : index === inside.length - 1
    if (!leaving) return
    event.preventDefault()
    const triggerTarget = focusTargetIn(trigger) ?? trigger
    if (event.shiftKey) triggerTarget.focus(TAB_FOCUS)
    else focusAfter(triggerTarget, panel)
    if (toValue(options.closeOnOutside ?? true)) requestClose('outside', event)
  }

  // Bound only while open, so a closed popover adds nothing to the document.
  function listen(on: boolean) {
    const method = on ? 'addEventListener' : 'removeEventListener'
    const bind = (type: string, fn: (event: never) => void, capture?: boolean) =>
      document[method](type, fn as EventListener, capture)
    bind('keydown', onDocumentKeydown, true)
    bind('pointerdown', onDocumentPointerdown, true)
    bind('pointerup', onDocumentPointerup, true)
    bind('pointercancel', onDocumentPointercancel, true)
    bind('focusin', onDocumentFocusin, true)
    if (!on || toValue(options.tabIntoPanel)) bind('keydown', onDocumentTab)
  }

  function focusAfter(el: HTMLElement, panel: HTMLElement) {
    const next = getFocusable(document.body).find(
      (candidate) =>
        !panel.contains(candidate) &&
        !el.contains(candidate) &&
        el.compareDocumentPosition(candidate) & Node.DOCUMENT_POSITION_FOLLOWING,
    )
    ;(next ?? el).focus(TAB_FOCUS)
  }

  // Focus goes back to whatever had it before opening (Dialog does the same),
  // but only if it's still inside the closing panel, or it was in the panel
  // and got lost to <body> when the content unmounted. A click or Tab that
  // already moved it somewhere real is left alone.
  let returnFocusTo: HTMLElement | null = null
  let focusWasInside = false
  // Vue clears the template ref as the panel starts leaving, while it's still
  // on screen (and may still hold focus) for its exit transition.
  let lastPanel: HTMLElement | null = null
  function rememberFocus() {
    const active = document.activeElement
    lastPanel = options.positionerEl.value
    focusWasInside = !!lastPanel?.contains(active)
    returnFocusTo =
      active instanceof HTMLElement &&
      active !== document.body &&
      !options.positionerEl.value?.contains(active)
        ? active
        : null
  }
  function restoreFocus() {
    const trigger = options.triggerEl.value
    const target =
      returnFocusTo ?? (trigger instanceof HTMLElement ? focusTargetIn(trigger) : undefined)
    returnFocusTo = null
    const active = document.activeElement
    const panel = options.positionerEl.value ?? lastPanel
    lastPanel = null
    const inPanel = !!active && !!panel?.contains(active)
    const lostFromPanel = focusWasInside && (!active || active === document.body)
    focusWasInside = false
    if ((inPanel || lostFromPanel) && target?.isConnected) placeFocus(target)
  }

  function activate() {
    layer.push()
    isOpen = true
    rememberFocus()
    historyEntry.push()
    // After this update, so a popup closing in it returns its focus first, whatever their order.
    queueMicrotask(() => {
      if (!isOpen) return
      listen(true)
      const active = document.activeElement
      if (
        active instanceof HTMLElement &&
        active !== document.body &&
        active !== returnFocusTo &&
        !options.positionerEl.value?.contains(active)
      )
        returnFocusTo = active
    })
  }

  function deactivate() {
    pendingTouch = undefined
    const wasOpen = isOpen
    layer.pop()
    isOpen = false
    listen(false)
    if (wasOpen) {
      // Closed by the app while typing goes on in the trigger (a field driving a Menu, its keyboard
      // put away): nothing is navigating, so the entry goes as if it closed itself.
      const active = document.activeElement
      const typing =
        !!active &&
        !!options.triggerEl.value?.contains(active) &&
        active.matches('input, textarea, [contenteditable]:not([contenteditable="false"])')
      historyEntry.pop(ownClose || typing)
      restoreFocus()
    }
    ownClose = false
    // Clear pending close on raw model writes mid-close.
    cancelClose()
  }

  runOrLater(options.later, () => {
    watch(open, (value) => (value ? activate() : deactivate()), { flush: 'post' })
    // Started as it opens: activated after this update, as the watcher would have.
    if (options.later && open.value) void nextTick(() => open.value && !isOpen && activate())
  })

  onMounted(() => {
    if (open.value) activate()
  })

  onScopeDispose(() => deactivate())

  return {
    positionerStyle,
    placement,
    transformOrigin,
    maxHeight,
    isClosing,
    close,
    requestClose,
    cancelClose,
    // Same shared stack useDialog.ts already uses for Dialog/Drawer/BottomSheet's own z-index.
    layerIndex: layer.index,
  }
}
