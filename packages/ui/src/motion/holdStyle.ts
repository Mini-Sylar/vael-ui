// ConfigProvider's own half of styleHolder.ts.
import type { MotionStyle, Spring } from './types'

// It finds the nearest ConfigProvider through the DOM, on the element ConfigProvider marks. Kept
// on the element, not in this module, so the VDOM and Vapor builds read the same one.
export type Holder = {
  style: () => MotionStyle | undefined
  off: () => boolean
  /** The app's spring there: a provider's `{ spring }` or its style's, as numbers. */
  spring?: () => Spring | undefined
}
export type Holds = Element & { _uiMotionStyle?: Holder; _uiAround?: () => Holder | undefined }

/** @internal ConfigProvider puts its style, and whether it turned motion off, on its element. */
export function holdMotionStyle(el: Element, holder: Holder): void {
  ;(el as Holds)._uiMotionStyle = holder
}
