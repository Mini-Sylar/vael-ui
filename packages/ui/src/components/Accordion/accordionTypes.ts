import type { InjectionKey } from 'vue'

export interface AccordionContext {
  isOpen: (value: string) => boolean
  /** Open and can't close: `collapsible` is off and it's the last open item. */
  isLocked: (value: string) => boolean
  toggle: (value: string) => void
  motion: () => boolean
  /** The `motion` object, for each item's `states`. */
  states: () => unknown
  handOff: () => boolean
  headingLevel: () => 1 | 2 | 3 | 4 | 5 | 6
}

export const accordionKey: InjectionKey<AccordionContext> = Symbol('ui-accordion')
