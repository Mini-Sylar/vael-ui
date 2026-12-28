import type { InjectionKey } from 'vue'

/** Where focus goes when the focused chip is removed and no chip is left beside it:
 * Select, CascadeSelect and Combobox give their own field. */
export const chipFocusFallbackKey: InjectionKey<() => HTMLElement | null | undefined> =
  Symbol('ui-chip-focus-fallback')
