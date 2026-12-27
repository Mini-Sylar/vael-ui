import { shallowRef, watch, type Component } from 'vue'
import { defaultVariant } from '../preferences'
import { withVapor } from '../vapor'

const components = shallowRef<Record<string, Component>>({})
let load: Promise<void> | undefined

/**
 * `vael-ui/vapor` by component name, loaded the first time Vapor is picked. Empty until then, and on
 * the server, which has no Vapor renderer: the preview shows the regular component meanwhile.
 */
export function useVaporComponents() {
  if (!import.meta.env.SSR)
    watch(
      defaultVariant,
      (variant) => {
        if (variant !== 'vapor') return
        load ??= withVapor(() => import('vael-ui/vapor')).then((mod) => {
          components.value = mod as unknown as Record<string, Component>
        })
      },
      { immediate: true },
    )
  return components
}
