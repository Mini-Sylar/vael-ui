import type { PartHook } from 'vael-ui'

// Material's ink: a circle spreads from where you pressed and fades. None under reduced motion.
export function ripple(): PartHook {
  return (el) => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const press = (event: PointerEvent) => {
      const box = el.getBoundingClientRect()
      const size = Math.hypot(box.width, box.height) * 2
      const ink = document.createElement('span')
      ink.setAttribute('aria-hidden', 'true')
      ink.style.cssText = `position:absolute;left:${event.clientX - box.left - size / 2}px;top:${event.clientY - box.top - size / 2}px;inline-size:${size}px;block-size:${size}px;border-radius:50%;background:currentColor;pointer-events:none;opacity:0`
      el.append(ink)
      const ease = 'cubic-bezier(0.2, 0, 0, 1)'
      ink
        .animate(
          [
            { scale: 0, opacity: 0.18 },
            { scale: 1, opacity: 0 },
          ],
          { duration: 600, easing: ease },
        )
        .finished.finally(() => ink.remove())
    }
    el.addEventListener('pointerdown', press)
    return () => el.removeEventListener('pointerdown', press)
  }
}
