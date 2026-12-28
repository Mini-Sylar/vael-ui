// Dialog's public types and keys, shared by the Dialog shell and its panel.
import type { InjectionKey } from 'vue'
import type { UiPartValue } from '../../classes'
import type { BeforeClose, DialogMotion, MotionPhase } from '../../motion/types'
import type { DOMTarget } from '../../composables/dom'
import type { DialogCloseReason } from '../../composables/useDialog'

/** @internal Set by Drawer: a `top` or `bottom` panel spans that edge and slides in from it. */
export const edgePanelKey: InjectionKey<boolean> = Symbol('vael-ui-edge-panel')

export type DialogSize = 'sm' | 'md' | 'lg'
/**
 * `left`/`right` are panels on that edge that slide in from it; `top`/`bottom` place the card near
 * that edge (a Drawer's are edge panels too).
 */
export type DialogPosition = 'center' | 'top' | 'bottom' | 'left' | 'right'

/** Exported so `useDialogService`'s `openDialog()` can forward the same options without duplicating them. */
export interface DialogProps {
  /** Renders the default header and wires `aria-labelledby` automatically. */
  title?: string
  /** Muted line under the title; wires `aria-describedby` automatically. */
  description?: string
  /** Panel width: `'sm'` is 22rem, `'md'` is 28rem, `'lg'` is 38rem. @default 'md' */
  size?: DialogSize
  /** Where the panel anchors in the viewport. @default 'center' */
  position?: DialogPosition
  /**
   * `'trigger'` zooms the panel out of the element that opened it, and back into it on close, for
   * a dialog that expands from a card or a button. Centred dialogs only. @default 'center'
   */
  origin?: 'center' | 'trigger'
  /**
   * Use `'alertdialog'` for urgent messages that need a response, such as confirmations. Screen readers announce it more assertively.
   * @default 'dialog'
   */
  role?: 'dialog' | 'alertdialog'
  /** Returns the element to focus on open; return `panel` to focus the panel itself. Return `null` or `undefined` to focus an `[autofocus]` element, else the first control in the body or footer. */
  initialFocus?: (panel: HTMLElement) => HTMLElement | null | undefined
  /** Shows the built-in close button (×). Hide it when the footer carries the only sensible actions. @default true */
  showClose?: boolean
  /**
   * `false` turns off the overlay, scroll lock, focus trap and the inert page behind it, and a dialog you press or focus comes to the front of the other open ones. Escape-close, layer stacking, focus on open and focus return still apply.
   * @default true
   */
  modal?: boolean
  /**
   * `true` removes edge padding: a `top`/`bottom` Dialog sits flush to the viewport edge instead of
   * floating (a Drawer's always does).
   * @default false
   */
  flush?: boolean
  /** Escape key closes the panel. @default true */
  closeOnEsc?: boolean
  /**
   * Clicking the overlay closes the panel. Has no effect when `modal` is `false` (no overlay to click).
   * @default true
   */
  closeOnOverlay?: boolean
  /**
   * The browser or mobile back action closes the panel instead of leaving the page.
   * Opening pushes a history entry, and any other close removes it.
   * @default false
   */
  closeOnHistoryBack?: boolean
  /** Runs before the dialog closes. Return `true` to close it, `false` to keep it open, or a promise of either, like `() => confirmAction(…).result`. The dialog stays open while the promise is pending. */
  beforeClose?: BeforeClose<DialogCloseReason>
  /** Keeps it mounted while closed, toggled with `v-show`, so its content keeps its state. It opens and closes with its own motion, as without it. @default false */
  forceMount?: boolean
  /**
   * How it moves: `false` for instantly, `{ spring }` to retime the built-in motion, states by part
   * (`initial: { panel: { … } }`), your `targets`, or `enter`/`leave` hooks for a library.
   * Unset, it follows the nearest ConfigProvider's style.
   */
  motion?: DialogMotion
  /** Teleport target: a CSS selector. Wins over `container` either way. */
  teleportTo?: string
  /** Scopes the panel to an element instead of the viewport. The overlay, scroll lock and modality
   * apply only inside it. It's also the teleport target unless you set `teleportTo`. */
  container?: DOMTarget
  /** Element to scroll-lock while open. Defaults to `container`; pass the inner scroller
   * when the container itself doesn't scroll. */
  scrollTarget?: DOMTarget
  /**
   * Masks the panel's top/bottom edge as its content scrolls under it, signaling there's more.
   * @default true
   */
  scrollFade?: boolean
  /** Adds a maximize/restore toggle to the header, filling the viewport when active. @default false */
  maximizable?: boolean
  /** Class and style overrides for each part. */
  ui?: Partial<{
    /** The box around the backdrop and panel: its `padding` is the room kept around the panel. */
    root: UiPartValue
    /** The backdrop. Its colour is `--ui-overlay`; a `background` here replaces it. */
    overlay: UiPartValue
    panel: UiPartValue
    header: UiPartValue
    title: UiPartValue
    description: UiPartValue
    body: UiPartValue
    footer: UiPartValue
    maximize: UiPartValue
    close: UiPartValue
  }>
}

/** What a template ref to Dialog gives you; Dialog is generic, so `InstanceType<typeof Dialog>` can't. */
export interface DialogExposed {
  panelEl: HTMLElement | null
  phase: MotionPhase
  overlayEl: HTMLElement | null
  isClosing: boolean
  close: () => void
  cancelClose: () => void
  maximized: boolean
}
