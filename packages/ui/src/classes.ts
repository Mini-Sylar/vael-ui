import { inject, normalizeClass } from 'vue'
import type { InjectionKey, StyleValue } from 'vue'
import { warnUnknownAttrs } from './composables/warnUnknownAttrs'

/**
 * Optional class post-processor, e.g. `twMerge` from `tailwind-merge`.
 *
 * tailwind-merge is never imported here — auto-detecting an optional
 * dependency at runtime breaks neutral-platform bundling and SSR, so the
 * merger is injected by the consumer via `ConfigProvider` instead.
 */
export type ClassMerger = (classes: string) => string

export const classMergerKey: InjectionKey<ClassMerger> = Symbol('ui-class-merger')

export type ClassValue = string | false | null | undefined

/** Same shape a plain Vue `:class` binding accepts — string, array, object, or any nesting of those. */
export type UiPartClass = string | Record<string, unknown> | ClassValue[] | UiPartClass[]

/** Same shape a plain Vue `:style` binding accepts (`StyleValue`) — string, object, or an array of those. */
export type UiPartStyle = StyleValue

/**
 * The shape every `ui.*` part override accepts: a class string, a class array
 * as `:class` takes (`['a', { b: on }]`), or an object carrying a class AND a
 * real inline style — for overrides that can't be expressed as a class alone
 * (a live-changing `transform`, a one-off custom property, ...). Both `class`
 * and `style` accept anything a plain Vue `:class`/`:style` binding would
 * (arrays, objects, nested combinations), normalized the same way Vue's own
 * compiler normalizes a template binding.
 */
export type UiPartValue =
  | string
  | (ClassValue | Record<string, boolean | null | undefined>)[]
  | { class?: UiPartClass; style?: UiPartStyle }

/**
 * Join internal part classes with consumer `ui.*` overrides, routed through
 * the injected merger when one is provided.
 */
export function useClassMerge(): (...classes: ClassValue[]) => string {
  if (process.env.NODE_ENV !== 'production') warnUnknownAttrs()
  const merger = inject(classMergerKey, undefined)
  // Joined by hand: called for every part on every render, so no array is made for it.
  return (...classes: ClassValue[]) => {
    let joined = ''
    for (const value of classes) if (value) joined = joined ? `${joined} ${value}` : String(value)
    return merger ? merger(joined) : joined
  }
}

/**
 * Splits one `ui.*` part into its raw class + style, with no joining — the
 * building block `resolveUiPart()` is built from. Reach for this directly
 * (instead of `resolveUiPart`) only when a part's class needs to interleave
 * with something else at a specific position — e.g. Input's root, where the
 * plain `class` attr forwarded from the consumer must win over `ui.root`,
 * not the other way around.
 */
export function splitUiPart(value: UiPartValue | undefined): {
  class: ClassValue
  style: UiPartStyle | undefined
} {
  // normalizeClass handles anything a plain `:class` binding would (array, object, nesting) the
  // same way Vue's own compiler does — cx()'s own merge only ever sees a plain string from here.
  // An array is always a class list; only an object can carry a style.
  if (Array.isArray(value)) return { class: normalizeClass(value), style: undefined }
  if (value != null && typeof value === 'object') {
    return {
      class: value.class !== undefined ? normalizeClass(value.class) : undefined,
      style: value.style,
    }
  }
  return { class: value, style: undefined }
}

/** @internal A part nothing overrides: its class alone, one object shared by every instance. */
export const plainPart = (name: string): { class: string; style: UiPartStyle | undefined } => ({
  class: name,
  style: undefined,
})

/**
 * Resolves one `ui.*` part into its final class + style. `override` is taken
 * as the SECOND argument (not last) so call sites read `resolveUiPart(cx,
 * themedUi()?.part, ...internalClasses)` — but internally its class still
 * joins LAST, after every internal class, so a string override keeps
 * exactly the precedence it always had through `cx()` (last write wins when
 * a `ClassMerger` like tailwind-merge is configured).
 */
export function resolveUiPart(
  cx: (...classes: ClassValue[]) => string,
  override: UiPartValue | undefined,
  ...classes: ClassValue[]
): { class: string; style: UiPartStyle | undefined } {
  const { class: overrideClass, style } = splitUiPart(override)
  return { class: cx(...classes, overrideClass), style }
}
