import { onScopeDispose, shallowRef, watch } from 'vue'
import type { Ref } from 'vue'
import { useEventListener } from '@vueuse/core'
import { useLiveCard } from '../useLiveCard'

/**
 * Drifts a scroll box down and back up while it's on screen. A pointer over it, focus inside it or
 * a scroll of the reader's own stops it; it eases into each stop and each turn.
 */
export function useAutoScroll(el: Readonly<Ref<HTMLElement | null>>, speed = 18) {
  const { active } = useLiveCard(el)
  const held = shallowRef(false)
  let frame = 0
  let last = 0
  let pos = 0
  let velocity = 0
  let direction = 1

  const step = (now: number) => {
    const box = el.value
    if (!box) return
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    const max = box.scrollHeight - box.clientHeight
    if (held.value) pos = box.scrollTop
    if (pos >= max - 1) direction = -1
    else if (pos <= 1) direction = 1
    const target = held.value ? 0 : direction * speed
    velocity += (target - velocity) * (1 - Math.exp(-dt / 0.35))
    if (!held.value) {
      pos = Math.min(max, Math.max(0, pos + velocity * dt))
      box.scrollTop = pos
    }
    frame = requestAnimationFrame(step)
  }

  const stop = () => {
    if (frame) cancelAnimationFrame(frame)
    frame = 0
  }
  watch(
    active,
    (on) => {
      stop()
      if (!on || !el.value) return
      pos = el.value.scrollTop
      last = performance.now()
      frame = requestAnimationFrame(step)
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
