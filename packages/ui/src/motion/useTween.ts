// `useTween`: a number that eases to each new value of its source, for a total, a percentage or
// anything you draw yourself. `useSpringValue`'s sibling on a timing: what plays loads on first use.
import {
  getCurrentScope,
  hasInjectionContext,
  inject,
  onScopeDispose,
  shallowReadonly,
  shallowRef,
  toValue,
  watch,
} from 'vue'
import type { MaybeRefOrGetter, ShallowRef } from 'vue'
import { prefersReducedMotion } from '../composables/dom'
import { loading, motionSettingsKey, motionStyleKey } from './styleKey'
import { motionSpringOfPage } from './styleHolder'
import { springOf } from './springNames'
import type { Spring, TweenOptions } from './types'

/**
 * Follows `source`, easing from where it is to each new value: the app's spring by default, or
 * your `spring`, `duration` and `easing`. With motion off or reduced motion it jumps.
 *
 * @example const shown = useTween(() => cart.total, { duration: 600, easing: 'out' })
 */
export function useTween(
  source: MaybeRefOrGetter<number>,
  options: MaybeRefOrGetter<TweenOptions> = {},
): Readonly<ShallowRef<number>> {
  const value = shallowRef(toValue(source))
  const inTree = hasInjectionContext()
  const settings = inTree ? inject(motionSettingsKey, undefined) : undefined
  const style = inTree ? inject(motionStyleKey, undefined) : undefined
  // The nearest provider's spring, as ConfigProvider hands it to v-animate; outside a component, the page's.
  const appSpring = (): Spring | undefined =>
    inTree
      ? (springOf(style?.value?.spring ?? settings?.value.spring) as Spring | undefined)
      : motionSpringOfPage()
  let run: Animation | undefined
  let change = 0
  watch(
    () => toValue(source),
    (to) => {
      run?.cancel()
      run = undefined
      const mine = ++change
      if (settings?.value.motion === false || prefersReducedMotion() || to === value.value)
        return void (value.value = to)
      const from = value.value
      void loading(import('./animatePlay')).then(
        (kit) => {
          if (mine !== change) return
          run = kit.tweenOn(from, to, toValue(options), (now) => (value.value = now), appSpring())
        },
        // What plays it couldn't be fetched (offline, a new deploy): the number is right all the same.
        () => {
          if (mine === change) value.value = to
        },
      )
    },
  )
  // Outside a component or scope it lives as long as the page.
  if (getCurrentScope())
    onScopeDispose(() => {
      change++
      run?.cancel()
    })
  return shallowReadonly(value)
}
