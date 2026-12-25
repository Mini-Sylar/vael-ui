// Popover's openOnTriggerHover, loaded only by a Popover that has it: a hover card's timers.
import { nextTick } from 'vue'
import type { Ref } from 'vue'
import { focusPlaced } from './dom'

type El = Readonly<Ref<HTMLElement | null>>

// Hover cards are one group, as tooltips are: while one shows, or just after one closed, the next
// opens without the wait and the one showing closes.
const WARM_MS = 300
interface Peer {
  open: () => boolean
  holds: (node: Node | null) => boolean
  close: (event: Event) => void
}
const shown = new Set<Peer>()
let closedAt = Number.NEGATIVE_INFINITY
function warm() {
  // One closed some other way (Escape, a click outside) just leaves the group.
  for (const peer of shown) if (!peer.open()) shown.delete(peer)
  return shown.size > 0 || performance.now() - closedAt < WARM_MS
}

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
  const hovered = () => [wrapper, positioner].some((el) => el.value?.matches(':hover'))
  const self: Peer = {
    open: () => open.value,
    holds: within,
    close: (event) => {
      shown.delete(self)
      closedAt = performance.now()
      close('hover', event)
    },
  }
  function show(event: Event) {
    const others = [...shown].filter((peer) => peer !== self)
    shown.add(self)
    open.value = true
    // Once this open's own watchers have run: a hand-off of your own (a glide) closes the last card
    // first. Not one this card sits inside: a card opened from another's panel keeps it open.
    void nextTick(() => {
      for (const peer of others) if (peer.open() && !peer.holds(wrapper.value)) peer.close(event)
    })
  }
  // One handler for the trigger's and the panel's pointer and focus events.
  function on(event: Event) {
    const { type, target } = event
    // Unmounted before it loaded, or a touch, which has no hover.
    if (!(wrapper.value || positioner.value) || (event as PointerEvent).pointerType === 'touch')
      return
    if (type === 'focusin') {
      clearTimeout(closeTimer)
      if (!focusPlaced() && (target as Element).matches?.(':focus-visible')) show(event)
    } else if (type === 'focusout') {
      const to = (event as FocusEvent).relatedTarget as Node | null
      // A press on plain text inside leaves the focus nowhere: the pointer is still here, so it stays.
      if (open.value && !within(to) && (to || !hovered())) self.close(event)
    } else if (type === 'pointerenter' && target && target === positioner.value) {
      clearTimeout(closeTimer)
    } else {
      stop()
      if (type === 'pointerenter') {
        if (open.value) return
        if (warm()) show(event)
        else openTimer = setTimeout(() => show(event), props.openDelay)
      } else if (open.value) closeTimer = setTimeout(() => self.close(event), props.closeDelay)
    }
  }
  return {
    on,
    stop: () => {
      stop()
      shown.delete(self)
    },
  }
}

/** @internal */
export type PopoverHover = ReturnType<typeof createPopoverHover>
