import type { InjectionKey } from 'vue'

export interface RadioGroupContext {
  /** Shared native `name` every Radio's input binds to. */
  name: () => string
  /** The `form` attribute set on the group, for each Radio's input. */
  form?: () => string | undefined
  isChecked: (value: string | number) => boolean
  select: (value: string | number) => void
  disabled: () => boolean
  invalid?: () => boolean
}

export const radioGroupKey: InjectionKey<RadioGroupContext> = Symbol('ui-radio-group')
