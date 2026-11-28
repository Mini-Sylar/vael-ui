// Popover's openOnTriggerHover, loaded only by a Popover that has it: a hover card's timers.
import type { Ref } from 'vue'

type El = Readonly<Ref<HTMLElement | null>>

/** @internal Opens after a rest on the trigger, stays on it or the panel, closes after leaving both. */
export function createPopoverHover(
  open: Ref<boolean>,
  props: { openDelay: number; closeDelay: number },
  close: (reason: 'hover', event: Event) => void,
  wrapper: El,
  positioner: El,
) {
  let openTimer: ReturnType<typeof setTimeout> | undefined
  let closeTimer: ReturnType<typeof setTimeout> | undefined
  const stop = () => {
    clearTimeout(openTimer)
    clearTimeout(closeTimer)
  }
  const within = (node: Node | null) =>
    !!node && !!(wrapper.value?.contains(node) || positioner.value?.contains(node))
  // One handler for the trigger's and the panel's pointer and focus events.
  function on(event: Event) {
    const { type, target } = event
    // Unmounted before it loaded, or a touch, which has no hover.
    if (!(wrapper.value || positioner.value) || (event as PointerEvent).pointerType === 'touch')
      return
    if (type === 'focusin') {
      clearTimeout(closeTimer)
      if ((target as Element).matches?.(':focus-visible')) open.value = true
    } else if (type === 'focusout') {
      if (open.value && !within((event as FocusEvent).relatedTarget as Node | null))
        close('hover', event)
    } else if (type === 'pointerenter' && target === positioner.value) {
      clearTimeout(closeTimer)
    } else {
      stop()
      if (type === 'pointerenter') {
        if (!open.value) openTimer = setTimeout(() => (open.value = true), props.openDelay)
      } else if (open.value) closeTimer = setTimeout(() => close('hover', event), props.closeDelay)
    }
  }
  return { on, stop }
}

/** @internal */
export type PopoverHover = ReturnType<typeof createPopoverHover>
