import { createI18n } from 'vue-i18n'
import type en from './locales/en.json'
import shell from 'virtual:en/shell'

export const SUPPORTED_LOCALES = ['en', 'fr', 'es', 'de', 'pt', 'it', 'ja', 'zh'] as const
export type Locale = (typeof SUPPORTED_LOCALES)[number]

const initialLocale: Locale = 'en'

// `fr` isn't loaded yet (that's the whole point, see setLocale below), but
// typing messages against every supported locale up front is what makes
// `i18n.global.locale` a `Locale` ref instead of narrowing to the literal
// `'en'` from the one key actually present at startup.
export const i18n = createI18n({
  legacy: false,
  locale: initialLocale,
  fallbackLocale: initialLocale,
  messages: { en: shell } as Record<Locale, typeof en>,
  // Guide prose keeps inline <code>/<a> markup in the locale files and renders
  // it with v-html. The messages are static and ship with the build, so the
  // XSS warning doesn't apply.
  warnHtmlMessage: false,
})

// Each guide's words load with its pages: together they're most of the text on the site.
const GUIDES = {
  motionDocs: () => import('virtual:en/motionDocs'),
  chartDocs: () => import('virtual:en/chartDocs'),
  formsDocs: () => import('virtual:en/formsDocs'),
  theming: () => import('virtual:en/theming'),
  agentDocs: () => import('virtual:en/agentDocs'),
  benchmarks: () => import('virtual:en/benchmarks'),
  animation: () => import('virtual:en/animation'),
  stylingLayers: () => import('virtual:en/stylingLayers'),
}
export type Guide = keyof typeof GUIDES
const words = new Map<Guide, Promise<void>>()

/** Loads a guide's English text (the fallback for every language), or every guide's. */
export async function loadWords(...guides: Guide[]) {
  await Promise.all(
    (guides.length ? guides : (Object.keys(GUIDES) as Guide[])).map((guide) => {
      let load = words.get(guide)
      if (!load) {
        load = GUIDES[guide]().then((part) => i18n.global.mergeLocaleMessage('en', part.default))
        words.set(guide, load)
        load.catch(() => words.delete(guide))
      }
      return load
    }),
  )
}

const loaded = new Set<Locale>(['en'])

// Fetches a locale's messages on first use only; every subsequent switch is
// just re-setting `locale` against the already-cached messages object.
export async function setLocale(locale: Locale) {
  if (!loaded.has(locale)) {
    const messages = await import(`./locales/${locale}.json`)
    i18n.global.setLocaleMessage(locale, messages.default)
    loaded.add(locale)
  }
  i18n.global.locale.value = locale
}
