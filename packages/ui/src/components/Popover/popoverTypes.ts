import type { PanelWidth } from '../../composables/panelWidth'
import type { Placement, Side } from '@floating-ui/dom'
import type { MotionPhase } from '../../motion/types'
import type { Align, VirtualElement } from '../../composables/useFloatingPosition'
import type { UiPartValue } from '../../classes'
import type { BeforeClose, PopoverMotion } from '../../motion/types'
import type { PopoverCloseReason } from '../../composables/usePopover'
import type { DOMTarget } from '../../composables/dom'

export type PopoverSide = Side
export type PopoverAlign = Align

/** Anything a template ref can resolve to — a plain element, or a component exposing `.el` (Button's convention). */
export type TriggerRef = HTMLElement | { el: HTMLElement | null } | null | undefined

export interface PopoverProps {
  /**
   * External trigger ref: a raw element or a component that exposes `el`. Use `#trigger` if the
   * trigger can live here. Or a rect to open at, such as the caret's or a word's: anything with
   * `getBoundingClientRect()`, like a `Range`. Focus stays where it is. A new element while it's
   * open: the panel glides there, on `motion`'s timing (`false` jumps). A new rect jumps, so it
   * keeps up with a caret.
   */
  triggerEl?: TriggerRef | VirtualElement
  /** Which side of the trigger the panel opens on. @default 'bottom' */
  side?: PopoverSide
  /** How the panel aligns against the trigger along that side. @default 'center' */
  align?: PopoverAlign
  /** Gap between the trigger and the panel, in pixels. @default 8 */
  sideOffset?: number
  /** Shifts the panel along the alignment axis, in pixels. @default 0 */
  alignOffset?: number
  /**
   * The panel's width: `'trigger'` for at least its trigger's width, or a width in px or any CSS
   * length (`'20rem'`). Unset, it fits its content.
   */
  panelWidth?: PanelWidth
  /** Escape key closes the panel. @default true */
  closeOnEsc?: boolean
  /** Clicking outside the panel closes it. @default true */
  closeOnOutside?: boolean
  /** A back gesture closes the panel instead of leaving the page. Opening adds a history entry, and any other close removes it. @default false */
  closeOnHistoryBack?: boolean
  /** Runs before the panel closes. Return `true` to close it, `false` to keep it open, or a promise of either, like `() => confirmAction(…).result`. The panel stays open while the promise is pending. */
  beforeClose?: BeforeClose<PopoverCloseReason>
  /** Keeps it mounted while closed, toggled with `v-show`, so its content keeps its state. It opens and closes with its own motion, as without it. @default false */
  forceMount?: boolean
  /**
   * How it moves: `false` for instantly, `{ spring }` to retime the built-in motion, states by part
   * (`initial: { panel: { … } }`), your `targets`, or `enter`/`leave` hooks for a library.
   * Unset, it follows the nearest ConfigProvider's style.
   */
  motion?: PopoverMotion
  /** Teleport target: a CSS selector or element. Wins over `container` either way. */
  teleportTo?: string | HTMLElement
  /** Scopes the popover to an element. It teleports there instead of `body`, and its Escape handling
   * stays within it. Omit it for a page-level popover. */
  container?: DOMTarget
  /**
   * Masks the panel's top/bottom edge as its content scrolls under it, signaling there's more.
   * @default true
   */
  scrollFade?: boolean
  /** Clicking the `#trigger` slot toggles `open`, and the popover finds the trigger element itself
   * (no `setTriggerEl` needed). Otherwise you drive `open` yourself.
   * @default false
   */
  openOnTriggerClick?: boolean
  /** Pointing at the `#trigger` slot opens it after `openDelay`, and keyboard focus on it opens
   * it at once: a hover card. It stays while the pointer is on the trigger or the panel, and
   * closes `closeDelay` after it leaves both. Hover cards act as one group, as tooltips do: while
   * one shows, or just after one closed, the next opens at once and the one showing closes.
   * Touch doesn't hover: pair it with your own tap.
   *
   * With an element `triggerEl` it hovers that element instead. One card for many targets:
   * point `triggerEl` at the one under the pointer (`@pointerover` on their parent) and the open
   * card glides to it.
   * @default false
   */
  openOnTriggerHover?: boolean
  /** With `openOnTriggerHover`: ms the pointer rests on the trigger before it opens. @default 500 */
  openDelay?: number
  /** With `openOnTriggerHover`: ms after the pointer leaves the trigger and panel before it
   * closes, so it can cross the gap between them. @default 300 */
  closeDelay?: number
  /** Class and style overrides for each part. */
  ui?: Partial<{
    positioner: UiPartValue
    /** The panel: a non-modal `role="dialog"` named by the `#trigger`, with `data-state="open"` or
     * `"closed"`. Attributes you set on Popover land here and win, `role` and `aria-label` too. */
    panel: UiPartValue
    /** Holds your content inside the panel and carries its `1rem` padding. */
    body: UiPartValue
  }>
}

/** What a template ref to Popover gives you; Popover is generic, so `InstanceType<typeof Popover>` can't. */
export interface PopoverExposed {
  panelEl: HTMLElement | null
  phase: MotionPhase
  positionerEl: HTMLElement | null
  placement: Placement
  positionerStyle: Record<string, string>
  isClosing: boolean
  close: () => void
  cancelClose: () => void
}
