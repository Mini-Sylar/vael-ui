// The ButtonGroup context on its own: a Button reads it without loading the group's CSS.
import type { InjectionKey } from 'vue'

/** @internal What a Button inside reads to act as a toggle. */
export interface ButtonGroupContext {
  /** True once the group has a `v-model`, so Buttons with a `value` become toggles. */
  toggles: () => boolean
  isPressed: (value: string | number) => boolean
  toggle: (value: string | number) => void
}

/** @internal Injection key for ButtonGroup context. */
export const buttonGroupKey: InjectionKey<ButtonGroupContext> = Symbol('ui-button-group')
