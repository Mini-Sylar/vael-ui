import { onScopeDispose, shallowRef, watch } from 'vue'
import type { Ref } from 'vue'
import { useEventListener } from '@vueuse/core'
import { useLiveCard } from '../useLiveCard'

const DRIFT = 20_000

/**
 * Drifts a scroll box down and back up for a while each time it comes on screen or is let go, then
 * rests. A pointer over it, focus inside it or a scroll of the reader's own stops it; it eases into
 * each stop and each turn.
 */
export function useAutoScroll(el: Readonly<Ref<HTMLElement | null>>, speed = 18) {
  const { active } = useLiveCard(el)
  const held = shallowRef(false)
  let frame = 0
  let last = 0
  let pos = 0
  let velocity = 0
  let direction = 1
  let until = 0

  const step = (now: number) => {
    const box = el.value
    if (!box) return
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    const max = box.scrollHeight - box.clientHeight
    if (held.value) pos = box.scrollTop
    if (pos >= max - 1) direction = -1
    else if (pos <= 1) direction = 1
    const resting = held.value || now > until
    const target = resting ? 0 : direction * speed
    velocity += (target - velocity) * (1 - Math.exp(-dt / 0.35))
    if (!held.value) {
      pos = Math.min(max, Math.max(0, pos + velocity * dt))
      box.scrollTop = pos
    }
    frame = resting && Math.abs(velocity) < 0.5 ? 0 : requestAnimationFrame(step)
  }

  const stop = () => {
    if (frame) cancelAnimationFrame(frame)
    frame = 0
  }
  watch(
    () => active.value && !held.value,
    (on) => {
      // Held: it glides to its stop by itself.
      if (!active.value) stop()
      if (!on || !el.value) return
      pos = el.value.scrollTop
      last = performance.now()
      until = last + DRIFT
      if (!frame) frame = requestAnimationFrame(step)
    },
    { immediate: true },
  )
  onScopeDispose(stop)

  useEventListener(el, 'pointerenter', () => (held.value = true))
  useEventListener(
    el,
    'pointerleave',
    () => (held.value = el.value?.matches(':focus-within') ?? false),
  )
  useEventListener(el, 'focusin', () => (held.value = true))
  useEventListener(el, 'focusout', () => (held.value = el.value?.matches(':hover') ?? false))
  // A touch scroll has no hover: hold until the finger lifts and a moment passes.
  let release: ReturnType<typeof setTimeout> | undefined
  useEventListener(
    el,
    'touchstart',
    () => {
      clearTimeout(release)
      held.value = true
    },
    { passive: true },
  )
  useEventListener(
    el,
    'touchend',
    () => {
      release = setTimeout(() => (held.value = false), 2500)
    },
    { passive: true },
  )
  onScopeDispose(() => clearTimeout(release))
}
