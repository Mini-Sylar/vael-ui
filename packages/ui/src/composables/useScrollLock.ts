import type { MaybeRefOrGetter, WritableComputedRef } from 'vue'
import { computed, shallowRef, toValue, watch } from 'vue'
import { isClient, isIOS, tryOnScopeDispose, useEventListener } from '@vueuse/core'

export const ScrollbarWidthVariable = '--ui-scrollbar-width'

/** Overwritten inline style. */
interface StylePatch {
  el: HTMLElement
  prop: string
  /** Inline value before patch - `''` when there was none. */
  value: string
  priority: string
  /** Inline value after patch. Used to detect external modifications. */
  applied: string
}

interface LockState {
  holders: Set<symbol>
  patches: StylePatch[]
  /** Element carrying `--ui-scrollbar-width`, or null if never set. */
  varHolder: HTMLElement | null
  stopTouchMove?: () => void
}

const locks = new WeakMap<HTMLElement, LockState>()

export interface UseScrollLockOptions {
  /**
   * Element to lock. Defaults to `document.body`.
   */
  target?: MaybeRefOrGetter<HTMLElement | null>
  initial?: boolean
}

export type UseScrollLockReturn = WritableComputedRef<boolean>

export function useScrollLock(options: UseScrollLockOptions = {}): UseScrollLockReturn {
  const { target, initial = false } = options

  // Lazy so `document` is never touched during SSR.
  const resolveTarget = (): HTMLElement | null => {
    if (target === undefined) return isClient ? document.body : null
    return toValue(target) ?? null
  }

  const desired = shallowRef(initial)
  let held: HTMLElement | null = null
  let release: (() => void) | null = null

  const syncLock = () => {
    const next = desired.value ? resolveTarget() : null
    if (next === held) return

    // before locking the new element, release the previous one:
    release?.()
    held = next
    release = next ? acquireLock(next) : null
  }

  watch(resolveTarget, syncLock, { flush: 'sync' })
  tryOnScopeDispose(() => {
    desired.value = false
    syncLock()
  })

  if (initial) syncLock()

  return computed<boolean>({
    get: () => desired.value,
    set(v) {
      if (v === desired.value) return
      desired.value = v
      syncLock()
    },
  })
}

function patchStyle(state: LockState, el: HTMLElement, prop: string, applied: string) {
  state.patches.push({
    el,
    prop,
    value: el.style.getPropertyValue(prop),
    priority: el.style.getPropertyPriority(prop),
    applied,
  })
  el.style.setProperty(prop, applied)
}

function acquireLock(element: HTMLElement): () => void {
  const holder = Symbol('holder')

  const existing = locks.get(element)
  if (existing) {
    existing.holders.add(holder)
    return () => releaseLock(element, holder)
  }

  const isBody = element === document.body
  const computedStyles = getComputedStyle(element)

  const scrollbarWidth = isBody
    ? window.innerWidth - document.documentElement.clientWidth
    : element.offsetWidth -
      element.clientWidth -
      (Number.parseFloat(computedStyles.borderInlineStartWidth) || 0) -
      (Number.parseFloat(computedStyles.borderInlineEndWidth) || 0)

  const state: LockState = {
    holders: new Set([holder]),
    patches: [],
    varHolder: null,
  }
  locks.set(element, state)

  patchStyle(state, element, 'overflow', 'hidden')
  patchStyle(state, element, 'overscroll-behavior', 'contain')

  if (scrollbarWidth > 0) {
    const existing = Number.parseFloat(computedStyles.paddingInlineEnd) || 0
    patchStyle(state, element, 'padding-inline-end', `${existing + scrollbarWidth}px`)

    state.varHolder = isBody ? document.documentElement : element
    state.varHolder.style.setProperty(ScrollbarWidthVariable, `${scrollbarWidth}px`)
  }

  if (isBody && isIOS) {
    // iOS hands a scroll past a region's end to the page under the lock, so a move passes only
    // when something under the finger can still scroll that way.
    let startX = 0
    let startY = 0
    const stopStart = useEventListener(
      document,
      'touchstart',
      (e: TouchEvent) => {
        const touch = e.touches[0]
        if (!touch) return
        startX = touch.clientX
        startY = touch.clientY
      },
      { passive: true },
    )
    const stopMove = useEventListener(
      document,
      'touchmove',
      (e: TouchEvent) => {
        const touch = e.touches[0]
        if (!touch || e.touches.length > 1) return
        const dx = startX - touch.clientX
        const dy = startY - touch.clientY
        if (e.target instanceof Element && canScrollToward(e.target, element, dx, dy)) return
        if (e.cancelable) e.preventDefault()
      },
      { passive: false },
    )
    state.stopTouchMove = () => {
      stopStart()
      stopMove()
    }
  }

  return () => releaseLock(element, holder)
}

function releaseLock(element: HTMLElement, holder: symbol) {
  const state = locks.get(element)
  // if already released or never held -> no-op
  if (!state || !state.holders.delete(holder)) return
  // if something still holds the lock -> no-op
  if (state.holders.size > 0) return

  locks.delete(element)
  state.stopTouchMove?.()

  state.varHolder?.style.removeProperty(ScrollbarWidthVariable)

  for (const p of state.patches) {
    // if something modified us while locked, give it a priority
    if (p.el.style.getPropertyValue(p.prop) !== p.applied) continue
    if (p.value) p.el.style.setProperty(p.prop, p.value, p.priority)
    else p.el.style.removeProperty(p.prop)
  }
}

// Whether a scroller between `ele` and the locked element can move the way the finger goes
// (`dy` > 0: toward the end). Vertically one at its end would chain to the page.
function canScrollToward(ele: Element, terminator: HTMLElement, dx: number, dy: number): boolean {
  const vertical = Math.abs(dy) >= Math.abs(dx)
  for (let el: Element | null = ele; el && el !== terminator; el = el.parentElement) {
    const style = getComputedStyle(el)
    const overflow = vertical ? style.overflowY : style.overflowX
    if (overflow !== 'scroll' && overflow !== 'auto') continue
    if (!vertical) {
      if (el.clientWidth < el.scrollWidth) return true
      continue
    }
    const room = el.scrollHeight - el.clientHeight
    if (dy < 0 ? el.scrollTop > 0 : el.scrollTop < room - 1) return true
  }
  return false
}
