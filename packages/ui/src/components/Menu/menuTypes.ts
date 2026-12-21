import type { Component, InjectionKey } from 'vue'
import type { PanelWidth } from '../../composables/panelWidth'
import type { Side } from '@floating-ui/dom'
import type { Align, VirtualElement } from '../../composables/useFloatingPosition'
import type { UiPartValue } from '../../classes'
import type { BeforeClose, MenuMotion } from '../../motion/types'
import type { PopoverCloseReason } from '../../composables/usePopover'

/** @internal How deep a Menu sits: 1 for the top level, 2 for its submenus, and so on. */
export const menuLevelKey: InjectionKey<number> = Symbol('ui-menu-level')
/** @internal The element a whole menu opened from, for every level's `select` details. */
export const menuTriggerKey: InjectionKey<() => HTMLElement | null> = Symbol('ui-menu-trigger')
/** What `@select` and an item's `onSelect` get beside the item. */
export interface MenuSelectDetails {
  /** The element the menu opened from: its trigger, the element a ContextMenu opened for, or a MenuList's row. Anchor a confirm beside it. */
  trigger: HTMLElement | null
}
/** @internal Whether the submenu on this row opened on hover: it leaves focus on the row. */
export const menuHoverOpenKey: InjectionKey<(row: Element | null | undefined) => boolean> =
  Symbol('ui-menu-hover-open')

export type MenuSide = Side
export type MenuAlign = Align

/** A non-interactive divider row in `items`. */
export interface MenuSeparator {
  type: 'separator'
}

/**
 * A titled section of rows in `items`: its label heads them, arrow keys skip it, and screen readers
 * read it as the rows' group name. A plain `{ label, items }` row is a submenu instead.
 */
export interface MenuGroup<T extends MenuItemData = MenuItemData> {
  type: 'group'
  label: string
  /** Icon before the label: any component, sized to a 1em box. */
  icon?: Component
  items: ReadonlyArray<T | MenuSeparator>
}

/**
 * One action row in a data-driven `items` array. You can extend it with your own fields: Menu is
 * generic over the item type, so `@select` returns the whole object with those fields intact.
 */
export interface MenuItemData {
  type?: 'item'
  label: string
  /** Row identity for `@select`; falls back to `label` when omitted. */
  value?: string
  /** Leading icon: any component, sized to a 1em box. For richer content, use the `#item` slot. */
  icon?: Component
  /** Trailing hint, e.g. a keyboard shortcut. */
  shortcut?: string
  disabled?: boolean
  /** Renders the row in the danger color, for destructive actions such as Delete or Remove. */
  danger?: boolean
  /** Runs the handlers but leaves the menu open, for toggles and multi-select. */
  keepOpen?: boolean
  /** Makes the row a checkbox toggle, checked when `true`; Menu doesn't flip it, so update it in `@select`. */
  checked?: boolean
  /** Per-item handler, with the element the menu opened from; the `@select` event fires alongside it. */
  onSelect?: (details: MenuSelectDetails) => void
  /**
   * Nested rows; the row becomes a submenu trigger that opens on hover intent, click, Enter/Space or
   * ArrowRight (ArrowLeft right to left, where the submenu opens to the left). Nested levels don't support custom item types. In MenuList, the row becomes an inert
   * group label with its `items` rendered beneath it (see the `isGroup` prop of the `#item` slot).
   */
  items?: ReadonlyArray<MenuEntry<MenuItemData>>
  /** Row tag or component: `'button'`, or `'a'` or your router's link component for a real link (same `as`/`attrs` convention as BreadcrumbItem). Ignored when `items` is set. */
  as?: string | Component
  /** Forwarded onto the rendered element, e.g. `{ href }` or `{ to }`. */
  attrs?: Record<string, unknown>
}

export type MenuEntry<T extends MenuItemData = MenuItemData> = T | MenuSeparator | MenuGroup
/** @internal A row as Menu lays it out: its groups opened up into their rows. */
export type MenuRow<T extends MenuItemData = MenuItemData> = T | MenuSeparator

/** Anything a template ref can resolve to: a plain element, or a component exposing `.el` (Button's convention). */
export type TriggerRef = HTMLElement | { el: HTMLElement | null } | null | undefined

export interface MenuProps<T extends MenuItemData = MenuItemData> {
  /** Data-driven rows. Ignored when the default slot renders custom markup instead. */
  items?: ReadonlyArray<MenuEntry<T>>
  /** External ref for a trigger that can't live in the `#trigger` slot, or a rect to open at, such as the caret's: anything with `getBoundingClientRect()`, like a `Range`. */
  triggerEl?: TriggerRef | VirtualElement
  /**
   * A text field or editor that drives the menu while keeping focus, for an `@`-mention or `/`
   * command list. Its ArrowUp, ArrowDown, Enter and Tab move through and pick the rows; letters
   * and the other keys stay with the field. The menu reads as a list of options for it, so give the menu an
   * `aria-label`. With `trigger`, Menu opens, filters and inserts for you; without it, you set
   * `open` and `items`. It opens at the start of the word the caret is in, unless `triggerEl` says
   * where. A field, an editor's element or a component ref such as a Textarea's.
   */
  inputEl?: TriggerRef | { $el?: unknown }
  /**
   * With `inputEl` on a textarea or input, the text that starts a word, such as `'@'` or `'/'`. Menu
   * then opens on that word, filters `items` by it, and puts the pick in its place the way typing
   * would, so Cmd+Z takes it back. Escape keeps it closed until the next word.
   *
   * A RegExp, for other rules, is tested against the caret's line up to the caret (its last 256
   * characters) and must match at its end: the match is what a pick replaces, and its first group
   * is the query. It runs on every key, so avoid nested quantifiers such as `(a+)+`.
   * `/\[\[([^\]]*)$/` takes wiki links with spaces, `/^\/(\S*)$/` a `/` at a line's start,
   * `/(\w{2,})$/` any word as you type.
   *
   * A function decides by what's around: it gets the text before the caret and returns the
   * trigger that applies there, or nothing. `(before) => before.includes('\n') ? null : '/'` opens
   * commands only at the message's start.
   *
   * Set `open` yourself, from a shortcut such as Ctrl+Space, and it opens at the word the caret is
   * in. Several triggers are several Menus on the same `inputEl`. An editor such as Tiptap finds its
   * own words: leave this out there.
   */
  trigger?: string | RegExp | ((textBeforeCaret: string) => string | RegExp | null | undefined)
  /**
   * How the word after `trigger` filters `items`. `true` matches labels ignoring case and accents; a
   * function decides per row; `false` shows `items` as you pass them, for results you search for
   * yourself on `update:query`. @default true
   */
  filter?: boolean | ((item: T, query: string) => boolean)
  /** What a pick puts in place of the word: the typed trigger and all. @default `${trigger}${item.label} ` */
  insertText?: (item: T) => string
  /** Which side of the trigger the panel opens on. @default 'bottom' */
  side?: MenuSide
  /** How the panel aligns against the trigger along that side. @default 'start' */
  align?: MenuAlign
  /** Gap between the trigger and the panel, in pixels. @default 8 */
  sideOffset?: number
  /** Shifts the panel along the alignment axis, in pixels. @default 0 */
  alignOffset?: number
  /** Escape key closes the panel. @default true */
  closeOnEsc?: boolean
  /** Clicking outside the panel closes it. @default true */
  closeOnOutside?: boolean
  /** A back gesture closes the panel instead of leaving the page. Opening adds a history entry, and any other close removes it. @default false */
  closeOnHistoryBack?: boolean
  /** Runs before the menu closes. Return `true` to close it, `false` to keep it open, or a promise of either, like `() => confirmAction(…).result`. The menu stays open while the promise is pending. */
  beforeClose?: BeforeClose<PopoverCloseReason>
  /** Keeps it mounted while closed, toggled with `v-show`, so its content keeps its state. It opens and closes with its own motion, as without it. @default false */
  forceMount?: boolean
  /**
   * How it moves: `false` for instantly, `{ spring }` to retime the built-in motion, your own
   * `initial` and `exit` for the panel, or `targets` for the rows (`select: '.ui-menu-item'`).
   * Unset, it follows the nearest ConfigProvider's style.
   */
  motion?: MenuMotion
  /** Teleport target: a CSS selector or element. @default 'body' */
  teleportTo?: string | HTMLElement
  /**
   * Masks the panel's top/bottom edge as its content scrolls under it, signaling there's more.
   * @default true
   */
  scrollFade?: boolean
  /** Caps the panel's height in pixels; the item list scrolls past it. Unset, only the viewport limits it. */
  maxPanelHeight?: number
  /**
   * The panel's width: `'trigger'` for at least its trigger's width, as a select's is (longer rows
   * still widen it), or a width in px or any CSS length (`'20rem'`). Unset, it fits its rows.
   * Submenus keep their own width.
   */
  panelWidth?: PanelWidth
  /**
   * Row path to reveal on open, as each row's `value` (or `label`): every submenu along it opens and
   * its last row takes focus instead of the first, e.g. to show the current selection.
   */
  openPath?: readonly string[]
  /** Class and style overrides for each part. */
  ui?: Partial<{
    positioner: UiPartValue
    panel: UiPartValue
    header: UiPartValue
    footer: UiPartValue
    /** Each row. */
    item: UiPartValue
    /** The icon at the start of an item. */
    icon: UiPartValue
    /** The chevron at the end of an item that opens a submenu. */
    chevron: UiPartValue
    /** An item's `shortcut` text. Give it `truncate` and a `max-width` to end a long one in "…". */
    shortcut: UiPartValue
    /** A group's box, around its label and rows. */
    group: UiPartValue
    /** A group's label. */
    groupLabel: UiPartValue
    /** The line between items. */
    separator: UiPartValue
    /** The check on a checked item. */
    check: UiPartValue
    /** The line shown when `items` is empty, such as "No results". */
    empty: UiPartValue
  }>
}
