import type { RouteLocationNormalizedLoaded, RouteLocationRaw } from 'vue-router'
import { categories } from './taxonomy'
import { composableCategories } from './composablesTaxonomy'
import { DIRECTIVES } from './directivesTaxonomy'
import { directivesContent } from './directivesContent'
import { FORMS_CHAPTERS } from './formsChapters'
import { AGENT_CHAPTERS } from './agentChapters'
import { CHART_CHAPTERS } from './chartChapters'

// The sidebar's order, shared with the previous/next pager so the two never disagree.

export const GUIDE_ROUTES = [
  { routeName: 'getting-started', labelKey: 'nav.gettingStarted' },
  { routeName: 'guide-global-setup', labelKey: 'nav.globalSetup' },
  { routeName: 'guide-tailwind', labelKey: 'nav.tailwindGuide' },
  { routeName: 'guide-styling-and-layers', labelKey: 'nav.stylingAndLayersGuide' },
  { routeName: 'guide-i18n-keys', labelKey: 'nav.i18nKeysGuide' },
  { routeName: 'guide-auto-import', labelKey: 'nav.autoImportGuide' },
  { routeName: 'guide-nuxt', labelKey: 'nav.nuxtGuide' },
  { routeName: 'guide-skill', labelKey: 'nav.skillGuide' },
  { routeName: 'guide-benchmarks', labelKey: 'nav.benchmarksGuide' },
] as const

// The Motion section's own pages, then the guide that covers the contract in full.
export const MOTION_ROUTES = [
  { routeName: 'motion-overview', labelKey: 'motionDocs.nav.overview' },
  { routeName: 'motion-options', labelKey: 'motionDocs.nav.options' },
  { routeName: 'motion-start', labelKey: 'motionDocs.chapters.start.title' },
  { routeName: 'motion-elements', labelKey: 'motionDocs.chapters.elements.title' },
  { routeName: 'motion-states', labelKey: 'motionDocs.chapters.states.title' },
  { routeName: 'motion-overlays', labelKey: 'motionDocs.chapters.overlays.title' },
  { routeName: 'motion-choreography', labelKey: 'motionDocs.chapters.choreography.title' },
  { routeName: 'motion-callbacks', labelKey: 'motionDocs.chapters.callbacks.title' },
  { routeName: 'motion-springs', labelKey: 'motionDocs.nav.springs' },
  { routeName: 'motion-styles', labelKey: 'motionDocs.chapters.styles.title' },
  { routeName: 'motion-server', labelKey: 'motionDocs.chapters.server.title' },
  { routeName: 'motion-engines', labelKey: 'motionDocs.nav.engines' },
  { routeName: 'motion-types', labelKey: 'motionDocs.nav.types' },
  { routeName: 'motion-blocks', labelKey: 'motionDocs.nav.blocks' },
  { routeName: 'motion-showpieces', labelKey: 'motionDocs.nav.showpieces' },
  { routeName: 'guide-animation-integration', labelKey: 'nav.animationIntegrationGuide' },
] as const
// The Forms section (vael-form, its own package): the overview, the guide's chapters, the API.
export const FORMS_ROUTES = [
  { routeName: 'forms-overview', labelKey: 'formsDocs.nav.overview' },
  ...FORMS_CHAPTERS.map((chapter) => ({
    routeName: chapter.routeName,
    labelKey: `formsDocs.chapters.${chapter.id}.title`,
  })),
  { routeName: 'forms-api', labelKey: 'formsDocs.nav.api' },
] as const
// The Charts section: the overview, then the guide's chapters.
export const CHART_ROUTES = [
  { routeName: 'charts-overview', labelKey: 'chartDocs.nav.overview' },
  ...CHART_CHAPTERS.map((chapter) => ({
    routeName: chapter.routeName,
    labelKey: `chartDocs.chapters.${chapter.id}.title`,
  })),
] as const
// The Agent UI section (vael-agent, its own package): the overview, then the guide's chapters.
export const AGENT_ROUTES = [
  { routeName: 'agent-overview', labelKey: 'agentDocs.nav.overview' },
  ...AGENT_CHAPTERS.map((chapter) => ({
    routeName: chapter.routeName,
    labelKey: `agentDocs.chapters.${chapter.id}.title`,
  })),
] as const
// The Theming section: the guide's chapters, every demo theme on every component, and each part's name.
export const THEMING_ROUTES = [
  { routeName: 'theming-overview', labelKey: 'theming.nav.overview' },
  { routeName: 'theming-colours', labelKey: 'theming.nav.colours' },
  { routeName: 'theming-dark-mode', labelKey: 'theming.nav.darkMode' },
  { routeName: 'theming-components', labelKey: 'theming.nav.components' },
  { routeName: 'theming-gallery', labelKey: 'theming.nav.gallery' },
  { routeName: 'theming-builder', labelKey: 'theming.nav.builder' },
  { routeName: 'theming-reference', labelKey: 'theming.nav.reference' },
] as const
// Composables (`use…`) hold state in a component; utilities are plain functions you call anywhere.
const MOTION_COMPOSABLES = [
  'useAnimate',
  'useSpringValue',
  'useTween',
  'useScrollProgress',
  'useScrollLength',
  'useScrollVelocity',
  'useHoverIndicator',
  'useTabIndicator',
  // Gestures that ride the same springs and pair with v-animate; filed under Drag & Drop too.
  'useDrag',
  'useWheel',
  'usePanZoom',
  'useDragSelect',
]
const MOTION_UTILITIES = ['springEasing', 'mapRange', 'settled']

// The directives that move things, listed in Motion's sidebar too.
const MOTION_DIRECTIVES = ['vAnimate', 'vHoverIndicator', 'vDraggable']

export type DocsMode =
  | 'components'
  | 'composables'
  | 'motion'
  | 'charts'
  | 'forms'
  | 'theming'
  | 'agent'
export interface DocsNavItem {
  label: string
  value: string
}
export interface DocsNavSection {
  label: string
  items: DocsNavItem[]
}

export const guideValue = (routeName: string) => `guide:${routeName}`
/** The row that opens the Motion section from the components' sidebar. */
export const MOTION_LINK = guideValue('motion-overview')
/** The row that opens the Forms section, among the guides. */
export const FORMS_LINK = guideValue('forms-overview')
/** The row that opens the Charts section, among the guides. */
export const CHARTS_LINK = guideValue('charts-overview')
/** The row that opens the Agent UI section, among the guides. */
export const AGENT_LINK = guideValue('agent-overview')
/** The row that opens the Theming section, among the guides. */
export const THEMING_LINK = guideValue('theming-overview')
/** The section a page belongs to, when it has one of its own. */
export function sectionOf(
  routeName: unknown,
): 'motion' | 'charts' | 'forms' | 'theming' | 'agent' | null {
  if (MOTION_ROUTES.some((g) => g.routeName === routeName)) return 'motion'
  if (CHART_ROUTES.some((g) => g.routeName === routeName)) return 'charts'
  if (FORMS_ROUTES.some((g) => g.routeName === routeName)) return 'forms'
  if (THEMING_ROUTES.some((g) => g.routeName === routeName)) return 'theming'
  if (AGENT_ROUTES.some((g) => g.routeName === routeName)) return 'agent'
  return null
}
export const composableValue = (name: string) => `composable:${name}`
export const directiveValue = (name: string) => `directive:${name}`

export function routeFor(value: string): RouteLocationRaw {
  if (value.startsWith('guide:')) return { name: value.slice('guide:'.length) }
  if (value.startsWith('composable:')) {
    return { name: 'composable', params: { name: value.slice('composable:'.length) } }
  }
  if (value.startsWith('directive:')) {
    return { name: 'directive', params: { name: value.slice('directive:'.length) } }
  }
  return { name: 'component', params: { name: value } }
}

export function valueFor(
  to: Pick<RouteLocationNormalizedLoaded, 'name' | 'params'>,
): string | null {
  if (to.name === 'component') return to.params.name as string
  if (to.name === 'composable') return composableValue(to.params.name as string)
  if (to.name === 'directive') return directiveValue(to.params.name as string)
  if (GUIDE_ROUTES.some((g) => g.routeName === to.name)) return guideValue(to.name as string)
  if (sectionOf(to.name)) return guideValue(to.name as string)
  return null
}

export function navSections(mode: DocsMode, t: (key: string) => string): DocsNavSection[] {
  if (mode === 'forms') {
    return [
      {
        label: t('formsDocs.nav.forms'),
        items: FORMS_ROUTES.map((g) => ({ label: t(g.labelKey), value: guideValue(g.routeName) })),
      },
    ]
  }
  if (mode === 'charts') {
    return [
      {
        label: t('chartDocs.nav.charts'),
        items: CHART_ROUTES.map((g) => ({ label: t(g.labelKey), value: guideValue(g.routeName) })),
      },
    ]
  }
  if (mode === 'agent') {
    return [
      {
        label: t('agentDocs.nav.agent'),
        items: AGENT_ROUTES.map((g) => ({ label: t(g.labelKey), value: guideValue(g.routeName) })),
      },
    ]
  }
  if (mode === 'theming') {
    return [
      {
        label: t('theming.nav.theming'),
        items: THEMING_ROUTES.map((g) => ({
          label: t(g.labelKey),
          value: guideValue(g.routeName),
        })),
      },
    ]
  }
  if (mode === 'motion') {
    return [
      {
        label: t('motionDocs.nav.motion'),
        items: MOTION_ROUTES.map((g) => ({ label: t(g.labelKey), value: guideValue(g.routeName) })),
      },
      {
        label: t('nav.directives'),
        items: MOTION_DIRECTIVES.map((name) => ({
          label: directivesContent[name]!.label,
          value: directiveValue(name),
        })),
      },
      {
        label: t('nav.composables'),
        items: MOTION_COMPOSABLES.map((name) => ({ label: name, value: composableValue(name) })),
      },
      {
        label: t('composablesTaxonomy.utilities'),
        items: MOTION_UTILITIES.map((name) => ({ label: name, value: composableValue(name) })),
      },
    ]
  }
  if (mode === 'composables') {
    return composableCategories.map((category) => ({
      label: t(`composablesTaxonomy.${category.key}`),
      items: category.items.map((name) => ({ label: name, value: composableValue(name) })),
    }))
  }
  return [
    {
      label: t('nav.guides'),
      items: [
        ...GUIDE_ROUTES.map((g) => ({ label: t(g.labelKey), value: guideValue(g.routeName) })),
        // Charts, Theming, Forms and Agent UI have sections of their own: these rows take you there.
        { label: t('chartDocs.nav.charts'), value: CHARTS_LINK },
        { label: t('theming.nav.theming'), value: THEMING_LINK },
        { label: t('formsDocs.nav.forms'), value: FORMS_LINK },
        { label: t('agentDocs.nav.agent'), value: AGENT_LINK },
      ],
    },
    // Motion has a section of its own: this row takes you there.
    {
      label: t('nav.motionSystem'),
      items: [{ label: t('motionDocs.nav.motion'), value: MOTION_LINK }],
    },
    {
      label: t('nav.directives'),
      items: DIRECTIVES.map((name) => ({
        label: directivesContent[name]!.label,
        value: directiveValue(name),
      })),
    },
    ...categories.map((category) => ({
      label: t(`taxonomy.${category.key}`),
      items: category.components.map((name) => ({ label: name, value: name })),
    })),
  ]
}
