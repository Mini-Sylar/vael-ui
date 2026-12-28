import type { ComputedRef, InjectionKey, Ref } from 'vue'
import type { MotionTiming } from '../motion/types'

/** @internal Tour's say over its callout's glide: the spotlight's timing, and a jump while it scrolls. */
export interface AnchorGlideContext {
  timing: ComputedRef<MotionTiming | undefined>
  still: Ref<boolean>
}
/** @internal */
export const anchorGlideKey: InjectionKey<AnchorGlideContext> = Symbol('anchorGlide')
