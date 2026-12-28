import { onScopeDispose } from 'vue'
import { useComponentHaptic } from './componentHaptic'
import { createClickGuard } from './dragDom'
import type { ElRef } from './dom'
import { dampen } from './gesture'
import { takePointer } from './pointerOwner'

export interface UseSegmentDragOptions {
  root: ElRef<HTMLElement | null>
  /** Selector of an option inside `root`. */
  option: string
  /** The selected option's attribute: a drag starts only on it. */
  checked: string
  /** Whether a drag may start now (single choice, not disabled). */
  enabled: () => boolean
  /** Whether the selection may land on this option. */
  canLand: (option: HTMLElement) => boolean
  /** Holds the indicator at a place in viewport px, or lets it go with `null`. */
  follow: (at: { from: number; size: number } | null) => void
  /** The drag ended on another option. */
  commit: (option: HTMLElement, index: number) => void
}

// As Switch's thumb: past 3px a press is a drag, and it tracks 1:1 from there without a skip.
const SLOP = 3

/**
 * Press the selected option and slide: its indicator follows the pointer between options, as an
 * iOS segmented control does, and the selection lands where it is let go. A click stays a click.
 * Internal: SelectButton's thumb drag, as Switch has its own.
 */
export function useSegmentDrag(options: UseSegmentDragOptions) {
  const haptic = useComponentHaptic()
  const clickGuard = createClickGuard()
  let pointer = -1
  let startX = 0
  let grab = 0
  let dragging = false
  let boxes: { el: HTMLElement; center: number; width: number; land: boolean }[] = []
  let over: HTMLElement | undefined
  let center = 0

  function onPointerdown(event: PointerEvent) {
    const root = options.root.value
    if (pointer !== -1 || !root || !event.isPrimary || event.button !== 0) return
    if (!options.enabled()) return
    const option = (event.target as Element).closest<HTMLElement>(options.option)
    if (!option || !root.contains(option) || !option.hasAttribute(options.checked)) return
    boxes = [...root.querySelectorAll<HTMLElement>(options.option)].map((el) => {
      const rect = el.getBoundingClientRect()
      return {
        el,
        center: rect.left + rect.width / 2,
        width: rect.width,
        land: options.canLand(el),
      }
    })
    // Left to right on screen, whatever the direction.
    boxes.sort((a, b) => a.center - b.center)
    const own = boxes.find((box) => box.el === option)!
    pointer = event.pointerId
    takePointer(event, root)
    startX = event.clientX
    grab = event.clientX - own.center
    center = own.center
    over = option
    // Feedback on the press, before anything moves.
    root.setAttribute('data-pressed', '')
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onCancel)
    window.addEventListener('keydown', onKeydown, true)
  }

  function onMove(event: PointerEvent) {
    if (event.pointerId !== pointer) return
    const root = options.root.value!
    if (!dragging) {
      const dx = event.clientX - startX
      if (Math.abs(dx) < SLOP) return
      // Tracks 1:1 from the threshold on, so the indicator doesn't skip it.
      grab += SLOP * Math.sign(dx)
      dragging = true
      root.setAttribute('data-dragging', '')
      over?.setAttribute('data-over', '')
      // Text under a mouse drag stays unselected.
      getSelection()?.removeAllRanges()
      try {
        root.setPointerCapture(pointer)
      } catch {
        // An untrusted event has no active pointer to capture.
      }
    }
    place(event.clientX - grab)
  }

  function place(at: number) {
    const first = boxes[0]!
    const last = boxes[boxes.length - 1]!
    // Past an end it gives, as a list's rubber band does.
    if (at < first.center) at = first.center - dampen(first.center - at, first.width / 2)
    else if (at > last.center) at = last.center + dampen(at - last.center, last.width / 2)
    center = at
    // Between two options its width blends from one to the other.
    let width = at <= first.center ? first.width : last.width
    for (let i = 0; i < boxes.length - 1; i++) {
      const a = boxes[i]!
      const b = boxes[i + 1]!
      if (at < a.center || at > b.center) continue
      width = a.width + ((b.width - a.width) * (at - a.center)) / (b.center - a.center)
      break
    }
    options.follow({ from: at - width / 2, size: width })
    const near = nearest()
    if (near !== over) {
      over?.removeAttribute('data-over')
      near?.setAttribute('data-over', '')
      over = near
      // A tick per option crossed, as Switch ticks as it flips.
      haptic.selection()
    }
  }

  function nearest() {
    let best: HTMLElement | undefined
    let distance = Infinity
    for (const box of boxes) {
      if (!box.land) continue
      const d = Math.abs(box.center - center)
      if (d < distance) {
        distance = d
        best = box.el
      }
    }
    return best
  }

  function onUp(event: PointerEvent) {
    if (event.pointerId !== pointer) return
    const root = options.root.value
    const was = dragging
    const target = was ? nearest() : undefined
    end()
    if (!was || !root) return
    // The click a release can fire is not a click on the option under it.
    clickGuard.arm()
    if (target && !target.hasAttribute(options.checked)) {
      options.commit(target, [...root.querySelectorAll(options.option)].indexOf(target))
      // Focus goes along when it was on the group, as the arrow keys move it.
      if (root.contains(document.activeElement))
        target.querySelector<HTMLElement>('input')?.focus({ preventScroll: true })
    }
    options.follow(null)
  }

  function onCancel(event: PointerEvent) {
    if (event.pointerId !== pointer) return
    cancel()
  }

  // Escape mid-drag puts it back, without closing a dialog around it, as useDrag does.
  function onKeydown(event: KeyboardEvent) {
    if (event.key !== 'Escape' || !dragging) return
    event.preventDefault()
    event.stopPropagation()
    clickGuard.arm()
    cancel()
  }

  function cancel() {
    const was = dragging
    end()
    if (was) options.follow(null)
  }

  function onClickCapture(event: MouseEvent) {
    if (!clickGuard.consume()) return
    event.preventDefault()
    event.stopPropagation()
  }

  function end() {
    const root = options.root.value
    root?.removeAttribute('data-pressed')
    root?.removeAttribute('data-dragging')
    over?.removeAttribute('data-over')
    over = undefined
    pointer = -1
    dragging = false
    boxes = []
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', onUp)
    window.removeEventListener('pointercancel', onCancel)
    window.removeEventListener('keydown', onKeydown, true)
  }

  onScopeDispose(() => {
    if (pointer !== -1) end()
    clickGuard.disarm()
  })

  return { onPointerdown, onClickCapture }
}
