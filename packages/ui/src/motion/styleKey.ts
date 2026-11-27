// What every animated component shares, on its own so one that only reads it (Button's states)
// doesn't carry the overlay resolver in context.ts: the nearest ConfigProvider's motion style, and
// the motion chunks on their way.
import { inject } from 'vue'
import type { ComputedRef, InjectionKey } from 'vue'
import type { MotionStyle } from './types'

/** @internal The nearest ConfigProvider's motion style. */
export const motionStyleKey: InjectionKey<ComputedRef<MotionStyle | undefined>> =
  Symbol('ui-motion-style')

/** @internal The nearest ConfigProvider's settings, as motion reads them: `motion: false` stops it,
 * `spring` is its `{ spring }`. */
export const motionSettingsKey: InjectionKey<
  ComputedRef<{ motion?: boolean; spring?: { damping?: number; response?: number } }>
> = Symbol('ui-motion-settings')

/** @internal */
export function useMotionStyle(): ComputedRef<MotionStyle | undefined> | undefined {
  return inject(motionStyleKey, undefined)
}

// Chunks still loading, so settled(el) can wait for them: what a chunk plays once it's in counts.
const pending = new Set<Promise<unknown>>()

/** @internal Counts a motion chunk until it has loaded. */
export function loading<T>(chunk: Promise<T>): Promise<T> {
  pending.add(chunk)
  const done = () => pending.delete(chunk)
  chunk.then(done, done)
  return chunk
}

/** @internal Resolves once the chunks loading now have arrived (or failed). */
export const whenLoaded = (): Promise<unknown> => Promise.allSettled(pending)

/** @internal Whether a motion chunk is still loading. */
export const isLoading = (): boolean => pending.size > 0

/**
 * @internal A wrapper's own style key (`drawer`, `bottomSheet`) under your `motion`, part by part, so
 * your `initial: { panel }` keeps the style's `initial: { header }`. The wrapped component's key
 * still applies beneath both.
 */
export function overStyleKey<M>(keyed: object | undefined, own: M | boolean | undefined) {
  if (!keyed || own === false) return own
  if (typeof own !== 'object' || own === null) return keyed as M
  const style = keyed as Record<string, Record<string, unknown> | undefined>
  const yours = own as Record<string, Record<string, unknown> | undefined>
  const byPart = (field: 'initial' | 'exit') => ({ ...style[field], ...yours[field] })
  return { ...style, ...yours, initial: byPart('initial'), exit: byPart('exit') } as M
}
