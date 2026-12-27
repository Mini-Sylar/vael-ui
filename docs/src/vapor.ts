// Vue's Vapor runtime and the Vapor build of vael-ui load the first time a Vapor preview shows.
import type { App } from 'vue'

let app: App | undefined
let ready: Promise<void> | undefined

/** The docs' app, which Vapor previews render inside. */
export const setVaporHost = (host: App) => void (app = host)

/** Loads something written in Vapor, with the app able to render it. */
export async function withVapor<T>(load: () => Promise<T>): Promise<T> {
  ready ??= import('./vaporInterop').then(
    ({ vaporInteropPlugin }) => void app!.use(vaporInteropPlugin),
  )
  const [loaded] = await Promise.all([load(), ready])
  return loaded
}
