// ConfigProvider's style and its `motion: false`, for a directive outside any component (which
// can't inject).
import type { MotionStyle, Spring } from './types'
import { prefersReducedMotion as prefersReducedMotionQuery } from '../composables/dom'

// It finds the nearest ConfigProvider through the DOM, on the element ConfigProvider marks. Kept
// on the element, not in this module, so the VDOM and Vapor builds read the same one.
type Holder = {
  style: () => MotionStyle | undefined
  off: () => boolean
  /** The app's spring there: a provider's `{ spring }` or its style's, as numbers. */
  spring?: () => Spring | undefined
}
type Holds = Element & { _uiMotionStyle?: Holder; _uiAround?: () => Holder | undefined }

/** @internal ConfigProvider puts its style, and whether it turned motion off, on its element. */
export function holdMotionStyle(el: Element, holder: Holder): void {
  ;(el as Holds)._uiMotionStyle = holder
}

/** @internal A v-animate element's provider through the component tree, for when it's teleported. */
export function holdAround(el: Element, around: () => Holder | undefined): void {
  ;(el as Holds)._uiAround = around
}

// The nearest provider around it in the page, else (teleported out of it) through its components,
// else through the scope an overlay carries out with it.
function holderOf(el: Element): Holder | undefined {
  const around = el.parentElement?.closest('[data-ui-motion-style]') as Holds | null
  return around?._uiMotionStyle ?? (el as Holds)._uiAround?.() ?? scopedHolder(el)
}

// A teleported overlay's root lists its providers' scopes, outermost first (`data-ui-theme`).
function scopedHolder(el: Element): Holder | undefined {
  const scopes = el.closest('[data-ui-theme]')?.getAttribute('data-ui-theme')?.split(' ') ?? []
  for (const scope of scopes.reverse()) {
    const provider = document.querySelector(
      `[data-ui-motion-style][data-ui-theme='${CSS.escape(scope)}']`,
    ) as Holds | null
    if (provider?._uiMotionStyle) return provider._uiMotionStyle
  }
  return undefined
}

/** @internal The style of the nearest ConfigProvider around `el`, if any. */
export function motionStyleAt(el: Element): MotionStyle | undefined {
  return holderOf(el)?.style()
}

/** @internal The spring of the nearest ConfigProvider around `el`, for a v-animate with none of its own. */
export function motionSpringAt(el: Element): Spring | undefined {
  return holderOf(el)?.spring?.()
}

/** @internal The provider around `el` turned motion off (`motion: false`): everything is instant. */
export function motionOffAt(el: Element): boolean {
  return !!holderOf(el)?.off()
}

/** @internal The spring of the page's outermost ConfigProvider, for motion outside any component. */
export function motionSpringOfPage(): Spring | undefined {
  if (typeof document === 'undefined') return undefined
  const first = document.querySelector('[data-ui-motion-style]') as Holds | null
  return first?._uiMotionStyle?.spring?.()
}

/**
 * Should motion you run yourself (a canvas, `el.animate`, a library) stay still? `true` when the
 * user prefers reduced motion, or the ConfigProvider around `el` has `motion: false`. Without
 * `el`, or for an element outside any provider (one on `document.body`), the page's outermost
 * provider decides.
 */
export function prefersReducedMotion(el?: Element | null): boolean {
  if (prefersReducedMotionQuery()) return true
  if (typeof document === 'undefined') return false
  const holder =
    (el && holderOf(el)) ||
    (document.querySelector('[data-ui-motion-style]') as Holds | null)?._uiMotionStyle
  return !!holder?.off()
}
