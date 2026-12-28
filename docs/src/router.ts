import type { NavigationGuard, RouteRecordRaw, RouterScrollBehavior } from 'vue-router'
import { allComponents } from './taxonomy'
import { allComposables } from './composablesTaxonomy'
import { DIRECTIVES } from './directivesTaxonomy'
import { MOTION_CHAPTERS } from './motionChapters'
import { FORMS_CHAPTERS } from './formsChapters'
import { AGENT_CHAPTERS } from './agentChapters'
import { CHART_CHAPTERS } from './chartChapters'
import { loadWords, type Guide } from './i18n'

// A guide's page and its words load together, on a visit and on a prefetch alike.
const withWords =
  <T>(guide: Guide, page: () => Promise<T>) =>
  () =>
    Promise.all([page(), loadWords(guide)]).then(([module]) => module)

// Pages live at their folder (/forms/), the address the server answers without a redirect.
const withSlash = (path: string) => (path.endsWith('/') || path.includes('(') ? path : `${path}/`)

const pages: RouteRecordRaw[] = [
  { path: '/', name: 'home', component: withWords('benchmarks', () => import('./pages/Home.vue')) },
  {
    path: '/docs/getting-started',
    name: 'getting-started',
    component: () => import('./pages/GettingStarted.vue'),
  },
  {
    path: '/docs/guides/tailwind',
    name: 'guide-tailwind',
    component: () => import('./pages/guides/UsingWithTailwind.vue'),
  },
  {
    path: '/docs/guides/global-setup',
    name: 'guide-global-setup',
    component: () => import('./pages/guides/GlobalSetup.vue'),
  },
  {
    path: '/docs/guides/animation-integration',
    name: 'guide-animation-integration',
    component: withWords('animation', () => import('./pages/guides/AnimationIntegration.vue')),
  },
  {
    path: '/docs/guides/styling-and-layers',
    name: 'guide-styling-and-layers',
    component: withWords('stylingLayers', () => import('./pages/guides/StylingAndLayers.vue')),
  },
  {
    path: '/docs/guides/i18n-keys',
    name: 'guide-i18n-keys',
    component: () => import('./pages/guides/I18nKeys.vue'),
  },
  {
    path: '/docs/guides/auto-import',
    name: 'guide-auto-import',
    component: () => import('./pages/guides/AutoImport.vue'),
  },
  {
    path: '/docs/guides/nuxt',
    name: 'guide-nuxt',
    component: () => import('./pages/guides/Nuxt.vue'),
  },
  {
    path: '/docs/guides/benchmarks',
    name: 'guide-benchmarks',
    component: withWords('benchmarks', () => import('./pages/guides/Benchmarks.vue')),
  },
  {
    path: '/docs/guides/skill',
    name: 'guide-skill',
    component: () => import('./pages/guides/Skill.vue'),
  },
  {
    path: '/motion',
    name: 'motion-overview',
    component: withWords('motionDocs', () => import('./pages/motion/MotionOverview.vue')),
  },
  {
    path: '/motion/springs',
    name: 'motion-springs',
    component: withWords('motionDocs', () => import('./pages/motion/MotionSprings.vue')),
  },
  // The Motion guide's chapters share one page, driven by motionChapters.ts.
  ...MOTION_CHAPTERS.map((chapter) => ({
    path: chapter.path,
    name: chapter.routeName,
    component: withWords('motionDocs', () => import('./pages/motion/MotionChapter.vue')),
  })),
  // Internal: every showpiece side by side, to compare engines. Not in the nav.
  {
    path: '/motion/side-by-side',
    name: 'motion-showpieces',
    component: withWords('motionDocs', () => import('./pages/motion/MotionShowcase.vue')),
  },
  {
    path: '/motion/examples',
    name: 'motion-blocks',
    component: withWords('motionDocs', () => import('./pages/motion/MotionBlocks.vue')),
  },
  // Its old address, from before it was called Examples.
  { path: '/motion/blocks', redirect: '/motion/examples' },
  {
    path: '/motion/options',
    name: 'motion-options',
    component: withWords('motionDocs', () => import('./pages/motion/MotionOptions.vue')),
  },
  {
    path: '/motion/types',
    name: 'motion-types',
    component: withWords('motionDocs', () => import('./pages/motion/MotionTypes.vue')),
  },
  {
    path: '/motion/engines',
    name: 'motion-engines',
    component: withWords('motionDocs', () => import('./pages/motion/MotionEngines.vue')),
  },
  {
    path: '/forms',
    name: 'forms-overview',
    component: withWords('formsDocs', () => import('./pages/forms/FormsOverview.vue')),
  },
  // The Forms guide's chapters share one page, driven by formsChapters.ts.
  ...FORMS_CHAPTERS.map((chapter) => ({
    path: chapter.path,
    name: chapter.routeName,
    component: withWords('formsDocs', () => import('./pages/forms/FormsChapter.vue')),
  })),
  {
    path: '/forms/api',
    name: 'forms-api',
    component: withWords('formsDocs', () => import('./pages/forms/FormsApi.vue')),
  },
  {
    path: '/charts',
    name: 'charts-overview',
    component: withWords('chartDocs', () => import('./pages/charts/ChartsOverview.vue')),
  },
  // The Charts guide's chapters share one page, driven by chartChapters.ts.
  ...CHART_CHAPTERS.map((chapter) => ({
    path: chapter.path,
    name: chapter.routeName,
    component: withWords('chartDocs', () => import('./pages/charts/ChartsChapter.vue')),
  })),
  {
    path: '/agent',
    name: 'agent-overview',
    component: withWords('agentDocs', () => import('./pages/agent/AgentOverview.vue')),
  },
  // The Agent UI guide's chapters share one page, driven by agentChapters.ts.
  ...AGENT_CHAPTERS.map((chapter) => ({
    path: chapter.path,
    name: chapter.routeName,
    component: withWords('agentDocs', () => import('./pages/agent/AgentChapter.vue')),
  })),
  {
    path: '/theming',
    name: 'theming-overview',
    component: withWords('theming', () => import('./pages/theming/ThemingOverview.vue')),
  },
  {
    path: '/theming/colours',
    name: 'theming-colours',
    component: withWords('theming', () => import('./pages/theming/ThemingColours.vue')),
  },
  {
    path: '/theming/dark-mode',
    name: 'theming-dark-mode',
    component: withWords('theming', () => import('./pages/theming/ThemingDarkMode.vue')),
  },
  {
    path: '/theming/components',
    name: 'theming-components',
    component: withWords('theming', () => import('./pages/theming/ThemingComponents.vue')),
  },
  {
    path: '/theming/gallery',
    name: 'theming-gallery',
    component: withWords('theming', () => import('./pages/theming/ThemeGallery.vue')),
  },
  {
    path: '/theming/builder',
    name: 'theming-builder',
    component: withWords('theming', () => import('./pages/theming/ThemeBuilder.vue')),
  },
  {
    // The builder's preview, alone in its own window: its open panels can't reach the builder.
    path: '/theming/builder/frame',
    name: 'theming-builder-frame',
    component: withWords('theming', () => import('./pages/theming/ThemeBuilderFrame.vue')),
    meta: { bare: true },
  },
  {
    path: '/theming/reference',
    name: 'theming-reference',
    component: withWords('theming', () => import('./pages/theming/ThemeReference.vue')),
  },
  {
    path: '/components/:name',
    name: 'component',
    component: () => import('./pages/ComponentPage.vue'),
  },
  {
    path: '/composables/:name',
    name: 'composable',
    component: () => import('./pages/ComposablePage.vue'),
  },
  {
    path: '/directives/:name',
    name: 'directive',
    component: () => import('./pages/DirectivePage.vue'),
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    component: () => import('./pages/NotFound.vue'),
  },
]

export const routes = pages.map((record) =>
  'redirect' in record && typeof record.redirect === 'string'
    ? { ...record, path: withSlash(record.path), redirect: withSlash(record.redirect) }
    : { ...record, path: withSlash(record.path) },
) as RouteRecordRaw[]

// `history` is intentionally omitted — ViteSSG supplies createMemoryHistory()
// during static generation and createWebHistory() on the client itself.
// A new page starts at its top, at once: Safari drops a smooth scroll (the page's
// scroll-behavior) when the page swap changes the height under it.
let pageEntering: (() => void) | undefined
/** App.vue's page Transition calls this as the new page starts to come in. */
export const pageEntered = () => pageEntering?.()
const scrollBehavior: RouterScrollBehavior = (to, from) => {
  if (to.hash) return { el: to.hash, top: 88 }
  // Only the query changed (a gallery pick, a tab): the page stays where it is.
  if (to.path === from.path && to.hash === from.hash) return false
  const top = { top: 0, behavior: 'instant' as ScrollBehavior }
  // The same page component re-renders in place; another one swaps out first, then in.
  if (to.name === from.name) return top
  return new Promise((resolve) => {
    const done = () => {
      pageEntering = undefined
      clearTimeout(fallback)
      resolve(top)
    }
    const fallback = setTimeout(done, 600)
    pageEntering = done
  })
}

export const routerOptions = { routes, scrollBehavior }

// Typed and shared links often get the casing or separators wrong (/components/date-picker).
// Compare names without case, dashes or underscores, then send the visitor to the real page.
const fold = (name: string) => name.replace(/[-_]/g, '').toLowerCase()
const byFolded = (names: readonly string[]) => new Map(names.map((name) => [fold(name), name]))
const DOC_PAGES: Record<string, { segment: string; names: Map<string, string> }> = {
  component: { segment: 'components', names: byFolded(allComponents) },
  composable: { segment: 'composables', names: byFolded(allComposables) },
  directive: { segment: 'directives', names: byFolded(DIRECTIVES) },
}

// A global guard rather than `beforeEnter`, which skips param-only changes such as
// /components/Button to /components/date-picker.
export const canonicalDocsName: NavigationGuard = (to) => {
  const page = DOC_PAGES[to.name as string]
  if (!page) return true
  const name = to.params.name as string
  const canonical = page.names.get(fold(name))
  if (canonical === name) return true
  const { query, hash } = to
  if (canonical) {
    return { name: to.name, params: { name: canonical }, query, hash, replace: true }
  }
  // Unknown names keep their URL but render the 404 page, which suggests close matches.
  return { name: 'not-found', params: { pathMatch: [page.segment, name] }, query, hash }
}
