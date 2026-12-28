import type { Side } from '@floating-ui/dom'
import type { Align, VirtualElement } from '../../composables/useFloatingPosition'
import type { UiPartValue } from '../../classes'
import type { BeforeClose, TooltipMotion } from '../../motion/types'
import type { TooltipCloseReason } from '../../composables/useTooltip'

export type TooltipSide = Side
export type TooltipAlign = Align

/** Anything a template ref can resolve to — a plain element, or a component exposing `.el` (Button's convention). */
export type TriggerRef = HTMLElement | { el: HTMLElement | null } | null | undefined

export interface TooltipProps {
  /**
   * External trigger ref: a raw element or a component that exposes `el`. Or a rect to open at,
   * such as a word's or a chart point's: anything with `getBoundingClientRect()`, like a `Range`.
   * A rect has nothing to hover, so you set `open`.
   */
  triggerEl?: TriggerRef | VirtualElement
  /** Which side of the trigger the tooltip opens on. @default 'top' */
  side?: TooltipSide
  /** How the tooltip aligns against the trigger along that side. @default 'center' */
  align?: TooltipAlign
  /** Gap between the trigger and the tooltip, in pixels. @default 8 */
  sideOffset?: number
  /** Shifts the tooltip along the alignment axis, in pixels. @default 0 */
  alignOffset?: number
  /** While open, the tooltip tracks a mouse or pen along the trigger's edge, clamped to it, in
   * place of `align` and `alignOffset`: for a wide trigger, such as a timeline bar. @default false */
  follow?: boolean
  /**
   * Delay before a cold open, in milliseconds. Warm-group opens (another tooltip visible or recently hidden) are instant.
   * @default 400
   */
  openDelay?: number
  /** Grace period after the pointer leaves, in milliseconds, so it can move onto the tooltip. @default 100 */
  closeDelay?: number
  /** Hovering the tooltip itself keeps it open, so its text can be selected. Keyboard users can't reach it, so put links and buttons in a Popover. @default true */
  interactive?: boolean
  /** Escape key closes the tooltip. @default true */
  closeOnEsc?: boolean
  /** Runs before the tooltip closes. Return `true` to close it, `false` to keep it open, or a promise of either, like `() => confirmAction(…).result`. The tooltip stays open while the promise is pending. */
  beforeClose?: BeforeClose<TooltipCloseReason>
  /** Keeps it mounted while closed, toggled with `v-show`, so its content keeps its state. It opens and closes with its own motion, as without it. @default false */
  forceMount?: boolean
  /**
   * How it moves. `false` shows and hides it at once. An object moves it your way, like Popover's:
   * values for the `panel` part, `{ spring }`, or `enter` / `leave` hooks. A warm open, right after
   * another tooltip, stays instant either way.
   */
  motion?: TooltipMotion
  /** Teleport target: a CSS selector or element. @default 'body' */
  teleportTo?: string | HTMLElement
  /** Class and style overrides for each part. Set `--ui-tooltip-bg` and `--ui-tooltip-color` on `panel` to recolour it. */
  ui?: Partial<{ positioner: UiPartValue; panel: UiPartValue }>
}
