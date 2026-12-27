import { ViteSSG } from 'vite-ssg'
import './style.css'
import { preventFocusZoom, vTooltip } from 'vael-ui'
import { formPlugin } from 'vael-form'
import './demo-content.css'
import './prose.css'
import App from './App.vue'
import { canonicalDocsName, routerOptions } from './router'
import { i18n } from './i18n'
import { loadComponentData } from './componentData'
import { setVaporHost } from './vapor'
import { adoptPrerendered } from './composables/highlightInline'

export const createApp = ViteSSG(
  App,
  routerOptions,
  ({ app, router }) => {
    app.use(i18n).directive('tooltip', vTooltip)
    // The Forms demos' errors come from the docs' own locales (formKit), in the language you read.
    app.use(formPlugin, { i18n: i18n.global })
    // Fields keep the docs' text size on iPhone without the focus zoom.
    preventFocusZoom()

    // vite-ssg registers a `(to, from, next)` guard right after this callback,
    // which vue-router 5 flags as deprecated. Adapt callback-style guards to
    // the return-value style so the warning never fires.
    const beforeEach = router.beforeEach.bind(router)
    router.beforeEach = (guard) =>
      beforeEach(
        guard.length > 2
          ? (to, from) =>
              new Promise((resolve) => {
                void guard.call(undefined, to, from, resolve as Parameters<typeof guard>[2])
              })
          : guard,
      )
    router.beforeEach(canonicalDocsName)
    // A component's page opens with its data, asked for alongside the page's own code.
    router.beforeEach((to) => {
      if (to.name === 'component') loadComponentData(to.params.name as string).catch(() => {})
    })
    router.beforeResolve(async (to) => {
      if (to.name === 'component') await loadComponentData(to.params.name as string)
    })
    if (!import.meta.env.SSR) {
      setVaporHost(app)
      // The prerendered page is already highlighted: the app reuses it instead of loading the highlighter.
      adoptPrerendered(document)
      // Route components are lazy-loaded (`() => import('./pages/X.vue')`) by
      // their build hash. After a redeploy, a tab still holding the old
      // index.html requests chunk hashes that no longer exist on the server —
      // the import 404s, the promise rejects, and client-side navigation just
      // does nothing with no visible error. A full reload picks up the new
      // build instead of leaving the tab stuck on stale JS.
      // Safari fails a page's pending imports as you leave it: reloading then would cancel the leaving.
      let leaving = false
      window.addEventListener('beforeunload', () => (leaving = true))
      window.addEventListener('pageshow', () => (leaving = false))
      window.addEventListener('vite:preloadError', () => {
        if (!leaving) window.location.reload()
      })
      router.onError((error, to) => {
        if (leaving) return
        if (/dynamically imported module|Importing a module script failed/.test(error.message)) {
          window.location.href = to.fullPath
        }
      })
    }
  },
  { hydration: true },
)
