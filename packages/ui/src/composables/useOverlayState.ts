import { computed } from 'vue'
import type { ComputedRef } from 'vue'
import { overlaysCount, overlaysOpen } from './useLayerStack'

export interface UseOverlayStateReturn {
  /** `true` while any vael-ui overlay is open: a Dialog, Drawer, BottomSheet, Popover, Menu, Select, CommandPalette or Tour, among others. */
  isOpen: ComputedRef<boolean>
  /** `true` while a modal one covers the page, with the rest of it inert: a Dialog, Drawer, BottomSheet or CommandPalette, or a modal Tour. One inside a `container` covers only that box, so it doesn't count (it still counts for `isOpen` and `count`). */
  isModalOpen: ComputedRef<boolean>
  /** How many vael-ui overlays are open, counted by the same rules as `isOpen`. A Popover opened from inside a Drawer makes `2`. */
  count: ComputedRef<number>
}

/**
 * Whether a vael-ui overlay is open, for code outside it: skip your global keyboard shortcuts while
 * one is, or dim your own page chrome while a modal is up (the browser's theme colour is
 * `useColorScheme`'s `themeColor`). The values are reactive,
 * and `false` or `0` on the server. Tooltips, toasts, an Editable being edited and a Sortable drag
 * aren't overlays, so none of them count.
 *
 * It needs no component: call it in a plain module or a store, and keep the result for the app's
 * lifetime. Inside a component's setup it works the same.
 *
 * ```ts
 * const { isOpen, isModalOpen, count } = useOverlayState()
 * // Guard a shortcut that belongs to one panel: only that panel is open.
 * if (count.value === 1) completeTask()
 * ```
 */
export function useOverlayState(): UseOverlayStateReturn {
  return {
    isOpen: computed(() => overlaysOpen()),
    isModalOpen: computed(() => overlaysOpen(true)),
    count: computed(() => overlaysCount()),
  }
}
