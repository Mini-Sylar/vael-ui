import { inject, provide } from 'vue'
import type { InjectionKey } from 'vue'

export interface FieldContext {
  controlId: string
  labelId: string
  /** Whether the label renders, so `labelId` names something. Treated as `true` when absent. */
  hasLabel?: () => boolean
  describedBy: () => string | undefined
  invalid: () => boolean
  required: () => boolean
  disabled: () => boolean
  reportFocus: (focused: boolean) => void
  reportFilled: (filled: boolean) => void
  /** Px offset to the control's real content, past any leading icon/slot. */
  reportStartInset: (px: number) => void
  /** Registers a framed control (Input, Select…) outside the cells, with its size; returns its removal. */
  registerFrame?: (size: () => string | undefined) => () => void
}

/** Injection key for advanced consumers to provide/inject field-shaped context. */
export const fieldKey: InjectionKey<FieldContext> = Symbol('ui-field')

/** Inside a Field, the parts below (a filter, a slider) don't take its label, id or state. */
export function endFieldScope(): void {
  if (inject(fieldKey, undefined)) provide(fieldKey, undefined as unknown as FieldContext)
}
