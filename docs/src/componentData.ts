// What a component's page shows, loaded with it: its API, motion, accessibility notes, composables
// and examples. One small file per component (scripts/component-data.ts).
import { shallowReactive, type Component } from 'vue'
import { loaders } from 'virtual:components'
import type { A11yInfo } from './a11yContent'
import type { MotionInfo } from './components/MotionTable.vue'
import type { PairedComposable } from './pairedComposables'
import type { ComponentMetaEntry, DemoManifestExample } from './types'

type Load<T> = () => Promise<T>
type Module = { default: Component }

export interface ComponentExample extends DemoManifestExample {
  vdom: Load<Module>
  vdomSource: Load<string>
  vapor?: Load<Module>
  vaporSource?: Load<string>
  /** A showpiece's twin, made with vael-ui's own motion. */
  twin?: { component: Load<Module>; source: Load<string> }
  parts: { name: string; vdomSource: Load<string>; vaporSource?: Load<string> }[]
}

export interface ComponentData {
  /** Its API, and that of its pieces and the sub-components documented with it. */
  meta: Record<string, ComponentMetaEntry>
  motion?: MotionInfo
  a11y?: A11yInfo
  paired: PairedComposable[]
  examples: ComponentExample[]
  /** Its own playground, where the shared one doesn't fit. */
  playground?: Component
}

const playgrounds: Record<string, Load<Module>> = {
  ConfigProvider: () => import('./playground/ConfigProviderPlayground.vue'),
  Toaster: () => import('./playground/ToasterPlayground.vue'),
  Timeline: () => import('./playground/TimelinePlayground.vue'),
  Chart: () => import('./playground/ChartPlayground.vue'),
}

const data = shallowReactive(new Map<string, ComponentData>())

/** A component's data, once `loadComponentData` has it. The router waits for it. */
export const componentData = (name: string) => data.get(name)

const loading = new Map<string, Promise<void>>()
export function loadComponentData(name: string): Promise<void> {
  const load = loaders[name]
  if (!load) return Promise.resolve()
  let promise = loading.get(name)
  if (!promise) {
    promise = Promise.all([load(), playgrounds[name]?.()]).then(
      ([module, playground]) =>
        void data.set(name, { ...module.default, playground: playground?.default }),
    )
    loading.set(name, promise)
    promise.catch(() => loading.delete(name))
  }
  return promise
}
