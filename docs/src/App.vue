<template>
  <ConfigProvider
    :theme="theme"
    :size="uiSize"
    :motion="motion ? (presetStyle ?? true) : false"
    :loader-type="loaderType"
    :i18n="i18n"
  >
    <!-- A page that is only a preview inside another (the theme builder's) gets no site around it. -->
    <RouterView v-if="bare" />
    <div v-else class="app-shell" :style="accent ? { '--docs-accent': accent } : undefined">
      <a href="#content" class="skip-link" @click.prevent="focusPage">{{ t('nav.skip') }}</a>
      <header class="app-header">
        <RouterLink
          to="/"
          class="brand"
          @pointerenter="onBrand = true"
          @pointerleave="onBrand = false"
        >
          <Logo :size="22" :moving="onBrand" class="brand-logo" />
          <span class="brand-text"
            ><span class="brand-vael">vael</span><span class="brand-hyphen">-</span
            ><span class="brand-ui">ui</span></span
          >
          <Tag size="sm" variant="primary" class="brand-version">
            <template #icon><PhTag :size="12" weight="bold" /></template>
            v{{ version }}
          </Tag>
        </RouterLink>
        <nav class="main-nav" :aria-label="t('nav.mainNav')">
          <RouterLink to="/docs/getting-started/">{{ t('nav.gettingStarted') }}</RouterLink>
          <a href="https://github.com/Mini-Sylar/vael-ui" target="_blank" rel="noreferrer">{{
            t('nav.github')
          }}</a>
          <a
            class="sponsor-link"
            href="https://github.com/sponsors/Mini-Sylar"
            target="_blank"
            rel="noreferrer"
          >
            <PhHeart :size="15" weight="fill" class="sponsor-heart" />
            {{ t('nav.sponsor') }}
          </a>
        </nav>
        <div class="header-controls">
          <SiteSearch class="header-search" />
          <SelectButton
            v-model="defaultVariant"
            size="sm"
            class="header-variant"
            :allow-empty="false"
            :items="[
              { label: t('component.vdom'), value: 'vdom' },
              { label: t('component.vapor'), value: 'vapor' },
            ]"
            :aria-label="t('header.defaultMode')"
          />
          <div class="header-desktop-controls">
            <MotionMenu v-model="motionPreset" v-model:tune="motionTune" @tour="startWhatsNew" />
            <!-- Held open while a "Show me how" points into it, so you can change the setting right there. -->
            <Popover
              :open="themeOpen && swatchesReady"
              :close-on-outside="!holdSettings"
              @update:open="themeOpen = $event"
            >
              <template #trigger="{ setTriggerEl }">
                <Button
                  :ref="setTriggerEl"
                  variant="ghost"
                  size="sm"
                  icon
                  :aria-label="t('header.theme')"
                  @click="themeOpen = !themeOpen"
                >
                  <PhPalette :size="18" />
                </Button>
              </template>
              <template #default>
                <div class="theme-panel">
                  <label class="theme-row">
                    <span>{{ t('header.siteTheme') }}</span>
                    <Select
                      v-model="siteTheme"
                      class="radius-select"
                      :aria-label="t('header.siteTheme')"
                      :items="siteThemeItems"
                    />
                  </label>
                  <div class="theme-row">
                    <span>{{ t('header.primaryColor') }}</span>
                    <component :is="ThemeSwatches" />
                  </div>
                  <label class="theme-row">
                    <span>{{ t('header.radius') }}</span>
                    <Select
                      :model-value="radiusChoice"
                      class="radius-select"
                      :aria-label="t('header.radius')"
                      :items="radiusItems"
                      @update:model-value="onRadiusChange"
                    />
                  </label>
                  <label class="theme-row">
                    <span>{{ t('header.fontSize') }}</span>
                    <span class="settings-slider">
                      <span class="settings-value">{{ fontDraft }}px</span>
                      <Slider
                        v-model="fontDraft"
                        :aria-label="t('header.fontSize')"
                        :min="12"
                        :max="18"
                        :step="1"
                        class="font-slider"
                        @change="(v) => (fontSize = v as number)"
                      />
                    </span>
                  </label>
                  <label class="theme-row">
                    <span>{{ t('header.size') }}</span>
                    <SelectButton
                      v-model="uiSize"
                      :aria-label="t('header.size')"
                      :allow-empty="false"
                      :items="sizeItems"
                    />
                  </label>
                  <label class="theme-row">
                    <span>{{ t('header.animations') }}</span>
                    <Switch v-model="motion" />
                  </label>
                  <div class="theme-row">
                    <span class="loader-label">
                      {{ t('header.loader') }}
                      <Loader size="0.875rem" />
                    </span>
                    <Select
                      v-model="loaderType"
                      :items="loaderItems"
                      :aria-label="t('header.loader')"
                      class="loader-select"
                    />
                  </div>
                  <div class="theme-row">
                    <span>{{ t('dockTour.replayLabel') }}</span>
                    <Button
                      variant="outline"
                      size="sm"
                      @click="((themeOpen = false), startWhatsNew())"
                    >
                      {{ t('motionDocs.tour.cta') }}
                    </Button>
                  </div>
                </div>
              </template>
            </Popover>
            <Select
              :model-value="locale"
              size="sm"
              class="locale-select"
              :items="localeItems"
              :aria-label="t('header.locale')"
              @update:model-value="onLocaleChange"
            />
            <Button
              variant="ghost"
              size="sm"
              icon
              class="scheme-toggle"
              :aria-label="t('header.colorScheme')"
              @click="
                (event: MouseEvent) => switchMode(resolvedMode === 'dark' ? 'light' : 'dark', event)
              "
            >
              <SchemeIcon :dark="schemeRead ? resolvedMode === 'dark' : undefined" :size="18" />
            </Button>
          </div>
        </div>
      </header>
      <div class="app-body" :class="{ 'app-body--editor': route.name === 'theming-builder' }">
        <Sidebar v-model:mobile-open="mobileNavOpen" />
        <main id="content" ref="content" class="app-content">
          <!-- A faint dither at the top of the page, feathering out; still, so it costs one draw. -->
          <div v-if="pageDither" class="page-dither" aria-hidden="true">
            <DitherBackground still />
          </div>
          <!-- And its echo at the bottom, feathering up, so the page ends the way it starts. -->
          <div v-if="pageDither" class="page-dither page-dither--end" aria-hidden="true">
            <DitherBackground still />
          </div>
          <RouterView v-slot="{ Component }">
            <Transition
              name="page"
              mode="out-in"
              @before-enter="pageEntered"
              @after-enter="onPageEntered"
            >
              <component :is="Component" />
            </Transition>
          </RouterView>
          <SiteFooter v-if="route.name !== 'theming-builder'" />
        </main>
      </div>
    </div>

    <Dock
      v-if="!bare"
      class="mobile-dock"
      :class="{ 'mobile-dock--hidden': dockHidden }"
      :inert="dockHidden"
      :items="mobileDockItems"
      :base-size="narrowPhone ? 40 : 48"
      magnify
      tooltips
    />
    <Tour
      v-if="toursUsed && !bare"
      v-model:open="dockTourOpen"
      :steps="dockTourSteps"
      :scroll-into-view="false"
    />
    <Tour
      v-if="toursUsed"
      v-model:open="settingTourOpen"
      :steps="settingTourSteps"
      :scroll-into-view="false"
    />
    <Tour v-if="toursUsed" v-model:open="whatsNewOpen" :steps="whatsNewSteps" />

    <BottomSheet
      v-if="settingsSheetUsed && !bare"
      :open="mobileSettingsOpen && swatchesReady"
      :title="t('header.settings')"
      width="md"
      :snap-points="settingsSnapPoints"
      @update:open="mobileSettingsOpen = $event"
    >
      <div class="mobile-settings">
        <section class="settings-group" aria-labelledby="settings-appearance">
          <h3 id="settings-appearance" class="settings-heading">{{ t('header.appearance') }}</h3>
          <label class="theme-row">
            <span>{{ t('header.mode') }}</span>
            <SelectButton
              :model-value="mode"
              :allow-empty="false"
              :items="appearanceItems"
              :aria-label="t('header.mode')"
              @update:model-value="(value) => switchMode(value as ColorSchemeMode)"
            />
          </label>
          <label class="theme-row">
            <span>{{ t('header.siteTheme') }}</span>
            <Select
              v-model="siteTheme"
              class="radius-select"
              :aria-label="t('header.siteTheme')"
              :items="siteThemeItems"
            />
          </label>
          <div class="theme-row">
            <span>{{ t('header.primaryColor') }}</span>
            <component :is="ThemeSwatches" />
          </div>
          <label class="theme-row">
            <span>{{ t('header.radius') }}</span>
            <Select
              :model-value="radiusChoice"
              class="radius-select"
              :aria-label="t('header.radius')"
              :items="radiusItems"
              @update:model-value="onRadiusChange"
            />
          </label>
          <label class="theme-row">
            <span>{{ t('header.fontSize') }}</span>
            <span class="settings-slider">
              <span class="settings-value">{{ fontDraft }}px</span>
              <Slider
                v-model="fontDraft"
                :aria-label="t('header.fontSize')"
                :min="12"
                :max="18"
                :step="1"
                class="font-slider"
                @change="(v) => (fontSize = v as number)"
              />
            </span>
          </label>
          <label class="theme-row">
            <span>{{ t('header.size') }}</span>
            <SelectButton
              v-model="uiSize"
              :allow-empty="false"
              :items="sizeItems"
              :aria-label="t('header.size')"
            />
          </label>
          <label class="theme-row">
            <span>{{ t('header.animations') }}</span>
            <Switch v-model="motion" />
          </label>
          <label class="theme-row">
            <span>{{ t('motionDocs.presets.label') }}</span>
            <Select
              v-model="motionPreset"
              :items="presetItems"
              @update:model-value="motionTune = null"
              :aria-label="t('motionDocs.presets.label')"
              class="loader-select"
            />
          </label>
          <div class="theme-row">
            <span class="loader-label">
              {{ t('header.loader') }}
              <Loader size="0.875rem" />
            </span>
            <Select
              v-model="loaderType"
              :items="loaderItems"
              :aria-label="t('header.loader')"
              class="loader-select"
            />
          </div>
        </section>
        <section class="settings-group" aria-labelledby="settings-general">
          <h3 id="settings-general" class="settings-heading">{{ t('header.general') }}</h3>
          <label class="theme-row">
            <span>{{ t('header.locale') }}</span>
            <Select
              :model-value="locale"
              class="locale-select"
              :items="localeItems"
              :aria-label="t('header.locale')"
              @update:model-value="onLocaleChange"
            />
          </label>
          <div class="theme-row">
            <span>{{ t('dockTour.replayLabel') }}</span>
            <Button variant="outline" @click="replayDockTour">
              {{ t('dockTour.replay') }}
            </Button>
          </div>
        </section>
      </div>
    </BottomSheet>

    <!-- Global singletons every real consumer app mounts once. Without
         them, v-tooltip/openDialog()/openPopover()/toast() demos render
         nothing at all. Toaster's own page runs a second, page-local
         instance to demo its props live — since the toast queue is a real
         singleton, both would render every fired toast, so this one steps
         aside there. They teleport to <body>, which the prerendered page doesn't carry, so they
         mount after hydration. -->
    <template v-if="hostsMounted">
      <TooltipHost />
      <DialogHost />
      <PopoverHost />
      <Toaster v-if="!isToasterPage" />
    </template>
  </ConfigProvider>
</template>

<script setup lang="ts">
import {
  computed,
  defineAsyncComponent,
  markRaw,
  onMounted,
  provide,
  shallowRef,
  watch,
  h,
  useTemplateRef,
} from 'vue'
import type { Component } from 'vue'
import { useLensSwitch } from './composables/useLensSwitch'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { useEventListener, useLocalStorage, useMediaQuery } from '@vueuse/core'
import {
  PhGear,
  PhHeart,
  PhHouse,
  PhMagnifyingGlass,
  PhSquaresFour,
  PhPalette,
  PhTag,
} from '@phosphor-icons/vue'
import {
  Button,
  ConfigProvider,
  DialogHost,
  Dock,
  Loader,
  openPopover,
  Popover,
  PopoverHost,
  Select,
  SelectButton,
  Slider,
  Switch,
  Tag,
  Toaster,
  TooltipHost,
  useColorScheme,
} from 'vael-ui'
import type { ColorSchemeMode, DockItemData, LoaderType, TourStep, UiTheme } from 'vael-ui'
import type { ThemeId } from './theming/themes'
import MotionMenu from './components/MotionMenu.vue'
import DitherBackground from './components/DitherBackground.vue'
import SiteFooter from './components/SiteFooter.vue'
import { MOTION_PRESETS, motionPresets, tunedStyle } from './motionPresets'
import type { MotionPreset, MotionTune } from './motionPresets'
import Sidebar from './components/Sidebar.vue'
import { pageEntered } from './router'
import { prefetchPages } from './prefetchPages'
import SiteSearch from './components/SiteSearch.vue'
import { siteSearchOpen } from './siteSearch'
import { docsSettingsKey } from './docsSettings'
import SupportMenu from './components/SupportMenu.vue'
import Logo from './components/Logo.vue'
import SchemeIcon from './components/SchemeIcon.vue'
import { setLocale, SUPPORTED_LOCALES, type Locale } from './i18n'
import { defaultVariant, primaryColor, readableAccent, restorePreferences } from './preferences'
import { useHead } from '@unhead/vue'

// Lazy: it pulls in motion. A panel that holds it opens once it's here, so it opens at its size.
const ThemeSwatches = shallowRef<Component>()
const swatchesReady = computed(() => !!ThemeSwatches.value)
let swatchesLoad: Promise<unknown> | undefined
const loadSwatches = () =>
  (swatchesLoad ??= import('./components/ThemeSwatches.vue').then(
    (module) => (ThemeSwatches.value = markRaw(module.default)),
  ))
// Tours and the phone settings sheet load the first time they open, not with the first paint.
const Tour = defineAsyncComponent(() => import('./components/LazyTour.vue'))
const BottomSheet = defineAsyncComponent(() => import('./components/LazyBottomSheet.vue'))

const version = shallowRef(__VAEL_UI_VERSION__)
// Pointing at the brand sends its light round.
const onBrand = shallowRef(false)

// Someone who visited before had the menu in the header and the scheme toggle
// in the dock; a first visit has nothing to relearn. Read here, before the
// shell and the sidebar write their own keys.
const DOCK_TOUR_KEY = 'vael-ui-docs-dock-tour-seen'
const isReturningVisitor = (() => {
  if (typeof localStorage === 'undefined') return false
  try {
    return [
      'vael-ui-docs-theme',
      'vael-ui-docs-radius',
      'vael-ui-docs-font-size',
      'vael-ui-docs-motion',
      'vael-ui-docs-sidebar-width',
      'vael-ui-docs-sidebar-scroll',
    ].some((key) => localStorage.getItem(key) !== null)
  } catch {
    return false
  }
})()

onMounted(() => {
  const root = document.documentElement
  if (!root.hasAttribute('data-docs-theme-bootstrap')) return
  for (const token of [
    '--ui-radius',
    '--ui-primary',
    '--ui-primary-contrast',
    '--ui-primary-hover',
    '--docs-accent',
  ]) {
    root.style.removeProperty(token)
  }
  root.removeAttribute('data-docs-theme-bootstrap')
})

onMounted(async () => {
  try {
    const res = await fetch('https://registry.npmjs.org/vael-ui/latest', { cache: 'no-store' })
    if (!res.ok) return
    const data = await res.json()
    if (typeof data.version === 'string') version.value = data.version
  } catch {
    // Offline, blocked by CSP, registry down — keep the build-time fallback.
  }
})

const route = useRoute()
const bare = computed(() => route.meta.bare === true)
const router = useRouter()
// Pages behind the links on screen load while idle, so navigating doesn't wait on the network.
let rescanLinks = () => {}
onMounted(() => (rescanLinks = prefetchPages(router)))

// The skip link goes to the page's heading. A page that replaced the link you pressed does too:
// focus would be left on nothing, and Tab would start over from the header.
const content = useTemplateRef('content')
function focusPage() {
  const heading = content.value?.querySelector<HTMLElement>('h1')
  if (!heading) return
  heading.tabIndex = -1
  heading.focus()
}
function onPageEntered() {
  rescanLinks()
  if (!route.hash && document.activeElement === document.body) focusPage()
}

const hostsMounted = shallowRef(false)
onMounted(() => (hostsMounted.value = true))
onMounted(restorePreferences)
// The folder address (/forms/): the one the server answers without a redirect.
const canonicalUrl = computed(() => `https://vael-ui.dev${route.path.replace(/\/?$/, '/')}`)

useHead({
  // index.html's own <title>Vael-ui</title> arrives here too: it means no page title.
  titleTemplate: (title) =>
    title && title !== 'Vael-ui' ? `${title} — Vael-ui` : 'Vael-ui — A Vue 3 UI library',
  link: [{ rel: 'canonical', href: () => canonicalUrl.value }],
  meta: [
    {
      name: 'description',
      content:
        'A Vue 3 component library with a real Vue Vapor build: 71 components, one motion system, charts, themes and i18n built in, with published benchmarks.',
    },
    { name: 'robots', content: 'index, follow' },
    { property: 'og:type', content: 'website' },
    { property: 'og:site_name', content: 'vael-ui' },
    { property: 'og:url', content: () => canonicalUrl.value },
    {
      property: 'og:image',
      content: 'https://vael-ui.dev/og-image.png',
    },
    { property: 'og:image:width', content: '1200' },
    { property: 'og:image:height', content: '630' },
    {
      property: 'og:image:alt',
      content:
        'vael-ui: components that compile straight to Vapor, not around it. VDOM and Vapor, charts and themes, benchmarked.',
    },
    { name: 'twitter:card', content: 'summary_large_image' },
    {
      name: 'twitter:image',
      content: 'https://vael-ui.dev/og-image.png',
    },
  ],
  script: [
    {
      type: 'application/ld+json',
      innerHTML: JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: 'vael-ui',
        url: 'https://vael-ui.dev',
        description:
          'A Vue 3 component library with a real Vue Vapor build: 71 components, one motion system, charts, themes and i18n built in, with published benchmarks.',
      }),
    },
    {
      type: 'application/ld+json',
      innerHTML: JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'SoftwareSourceCode',
        name: 'vael-ui',
        description: 'Animation-agnostic Vue 3 UI library with full Vue Vapor support.',
        url: 'https://vael-ui.dev',
        codeRepository: 'https://github.com/Mini-Sylar/vael-ui',
        programmingLanguage: 'TypeScript',
        runtimePlatform: 'Vue 3',
        license: 'https://opensource.org/licenses/MIT',
      }),
    },
  ],
})
// Home and the Motion overview have their own dither heroes.
const pageDither = computed(() => route.name !== 'home' && route.name !== 'motion-overview')
const isToasterPage = computed(() => route.name === 'component' && route.params.name === 'Toaster')

const themeOpen = shallowRef(false)
const mobileNavOpen = shallowRef(false)
const mobileSettingsOpen = shallowRef(false)

const i18n = useI18n()
const { t } = i18n
// Saved choices apply once hydrated (initOnMounted): the first render matches the prerendered page.
const locale = useLocalStorage<Locale>('vael-ui-docs-locale', 'en', { initOnMounted: true })
watch(
  locale,
  (l) => {
    void setLocale(l)
    // Screen readers and the browser's translate prompt read the page's language from here.
    if (typeof document !== 'undefined') document.documentElement.lang = l
  },
  { immediate: true },
)

const localeItems = SUPPORTED_LOCALES.map((l) => ({
  label: l.toUpperCase(),
  value: l,
}))
function onLocaleChange(value: string | number | (string | number)[] | null) {
  if (typeof value === 'string') locale.value = value as Locale
}

const { mode, resolvedMode, setMode } = useColorScheme({
  // The header's colour, so a phone's toolbar runs on from it, and darkens under a modal.
  themeColor: () => (resolvedMode.value === 'dark' ? '#1f1f23' : '#ffffff'),
  persist: {
    get: () => localStorage.getItem('vael-ui-docs-theme'),
    set: (m) => localStorage.setItem('vael-ui-docs-theme', m ?? ''),
  },
})
// After useColorScheme's own mount hook, which reads the saved scheme: the icon follows from here.
const schemeRead = shallowRef(false)
onMounted(() => (schemeRead.value = true))

// Taller than the default 60%: every setting shows on most phones, and it pulls up further.
const settingsSnapPoints = [
  { id: 'open', height: 0.75 },
  { id: 'full', height: 0.92 },
]

const appearanceItems = computed(() => [
  { label: t('header.light'), value: 'light' },
  { label: t('header.dark'), value: 'dark' },
  { label: t('header.system'), value: 'system' },
])

// The smallest phones, or a larger font: five 48px items plus the dock's padding outgrow the
// screen, the browser zooms the page out and the dock lands below the visible area.
const narrowPhone = useMediaQuery('(max-width: 359px)')

const mobileDockItems = computed<DockItemData[]>(() => [
  {
    label: t('nav.home'),
    icon: PhHouse,
    onSelect: () => router.push('/'),
  },
  {
    label: t('nav.components'),
    icon: PhSquaresFour,
    onSelect: () => (mobileNavOpen.value = true),
  },
  {
    label: t('nav.searchShort'),
    icon: PhMagnifyingGlass,
    onSelect: openSearch,
  },
  {
    label: t('header.settings'),
    icon: PhGear,
    onSelect: () => (mobileSettingsOpen.value = true),
  },
  {
    label: t('nav.support'),
    // Filled and pink like the header's heart, so it stands out in the dock.
    icon: () => h(PhHeart, { weight: 'fill', class: 'sponsor-heart' }),
    onSelect: openSupportMenu,
  },
])

// The same palette as the header's search and ⌘K, in reach of the thumb.
function openSearch() {
  siteSearchOpen.value = true
}

// GitHub and sponsoring share the heart: a small menu above it.
function openSupportMenu() {
  const items = document.querySelectorAll<HTMLElement>('.mobile-dock .ui-dock-item')
  const heart = items[items.length - 1]
  if (heart) openPopover(SupportMenu, { triggerEl: heart, side: 'top', align: 'end' })
}

// The mobile dock floats over the page, so it slides away while scrolling
// down (reading, or reaching for a control under it) and returns on scroll up
// or at the end of the page, where the content's bottom padding clears it.
const dockHidden = shallowRef(false)
let lastScrollY = 0
useEventListener(
  typeof window === 'undefined' ? undefined : window,
  'scroll',
  () => {
    const y = window.scrollY
    const delta = y - lastScrollY
    if (Math.abs(delta) < 6) return
    const atEnd = y + window.innerHeight >= document.documentElement.scrollHeight - 8
    dockHidden.value = delta > 0 && y > 64 && !atEnd
    lastScrollY = y
  },
  { passive: true },
)

// Once, on a phone, for a returning visitor: the menu moved into the dock and
// the scheme toggle into Settings. Two steps on the dock itself.
const dockTourOpen = shallowRef(false)
const dockTourSteps = shallowRef<TourStep[]>([])
let dockTourPending = false
function openDockTour() {
  const items = document.querySelectorAll<HTMLElement>('.mobile-dock .ui-dock-item')
  const variant = document.querySelector<HTMLElement>('.header-variant')
  if (items.length < 4 || !variant || dockHidden.value) return
  dockTourPending = false
  dockTourSteps.value = [
    {
      target: items[1]!,
      side: 'top',
      title: t('dockTour.componentsTitle'),
      description: t('dockTour.componentsDescription'),
    },
    {
      target: items[2]!,
      side: 'top',
      title: t('dockTour.searchTitle'),
      description: t('dockTour.searchDescription'),
    },
    {
      target: variant,
      side: 'bottom',
      title: t('dockTour.variantTitle'),
      description: t('dockTour.variantDescription'),
    },
    {
      target: items[3]!,
      side: 'top',
      title: t('dockTour.settingsTitle'),
      description: t('dockTour.settingsDescription'),
    },
  ]
  dockTourOpen.value = true
  try {
    localStorage.setItem(DOCK_TOUR_KEY, '1')
  } catch {
    // Private mode: it may show again next visit, which is harmless.
  }
}
onMounted(() => {
  try {
    if (localStorage.getItem(DOCK_TOUR_KEY)) return
    // Nothing moved for a first visit, so it never needs the tour.
    if (!isReturningVisitor) return localStorage.setItem(DOCK_TOUR_KEY, '1')
  } catch {
    return
  }
  if (!window.matchMedia('(max-width: 850px)').matches) return
  dockTourPending = true
  // After the page settles, so it doesn't land on top of the first paint.
  setTimeout(openDockTour, 1200)
})
// From Settings: close the sheet first, so the tour lands on the dock rather than under the sheet.
function replayDockTour() {
  mobileSettingsOpen.value = false
  dockHidden.value = false
  setTimeout(openDockTour, 450)
}

// The dock was scrolled away when the timer fired: show it once the dock is back.
watch(dockHidden, (hidden) => {
  if (!hidden && dockTourPending) openDockTour()
})

const radiusItems = [
  { label: t('header.radiusDefault'), value: 'default' },
  { label: t('header.radiusSharp'), value: '0px' },
  { label: t('header.radiusSoft'), value: '6px' },
  { label: t('header.radiusRounded'), value: '16px' },
  { label: t('header.radiusPill'), value: '999px' },
]
function initialRadiusChoice(): string {
  try {
    const saved = localStorage.getItem('vael-ui-docs-radius')
    return saved && radiusItems.some((item) => item.value === saved) ? saved : 'default'
  } catch {
    return 'default'
  }
}
const radiusChoice = shallowRef('default')
onMounted(() => (radiusChoice.value = initialRadiusChoice()))
watch(radiusChoice, (r) => {
  if (typeof localStorage !== 'undefined') localStorage.setItem('vael-ui-docs-radius', r)
})
function onRadiusChange(value: string | number | (string | number)[] | null) {
  if (typeof value === 'string') radiusChoice.value = value
}

function storedFontSize(): number {
  try {
    const stored = Number(localStorage.getItem('vael-ui-docs-font-size'))
    return Number.isInteger(stored) && stored >= 12 && stored <= 18 ? stored : 14
  } catch {
    return 14
  }
}
const fontSize = shallowRef(14)
// The page size applies on release: live, it resizes this panel and moves the track under the pointer.
const fontDraft = shallowRef(14)
onMounted(() => (fontSize.value = storedFontSize()))
watch(fontSize, (f) => {
  fontDraft.value = f
  try {
    localStorage.setItem('vael-ui-docs-font-size', String(f))
  } catch {}
  document.documentElement.style.setProperty('--docs-font-size', `${f}px`)
})

// ConfigProvider defaults, so every component on the site follows them.
const uiSize = useLocalStorage<'sm' | 'md' | 'lg'>('vael-ui-docs-size', 'md', {
  initOnMounted: true,
})
const motion = useLocalStorage('vael-ui-docs-motion', true, { initOnMounted: true })

// Every theme switch runs the lens; one without a click spreads from the header's toggle.
const lensSwitch = useLensSwitch(setMode, resolvedMode, motion)
function switchMode(next: ColorSchemeMode, event?: MouseEvent) {
  const toggle = document.querySelector('.scheme-toggle')
  lensSwitch(next, event ?? (toggle?.getClientRects().length ? toggle : null))
}
// The header's motion menu: a preset style on every component, unless animations are off.
const motionPreset = useLocalStorage<MotionPreset>('vael-ui-docs-motion-preset', 'default', {
  initOnMounted: true,
})
const motionTune = useLocalStorage<MotionTune | null>('vael-ui-docs-motion-tune', null, {
  initOnMounted: true,
  serializer: { read: (raw) => (raw ? JSON.parse(raw) : null), write: JSON.stringify },
})
const presetStyle = computed(() =>
  motionTune.value
    ? tunedStyle(motionPreset.value, motionTune.value)
    : motionPreset.value === 'default'
      ? undefined
      : motionPresets[motionPreset.value],
)
const presetItems = computed(() =>
  MOTION_PRESETS.map((id) => ({ label: t(`motionDocs.presets.${id}.label`), value: id })),
)
const LOADER_TYPES: LoaderType[] = ['ring', 'dots', 'bars', 'comet', 'dither']
const storedLoader = useLocalStorage<LoaderType>('vael-ui-docs-loader', 'ring', {
  initOnMounted: true,
})
// A stale or hand-edited value falls back to the ring rather than reaching the library.
const loaderType = computed<LoaderType>({
  get: () => (LOADER_TYPES.includes(storedLoader.value) ? storedLoader.value : 'ring'),
  set: (value) => (storedLoader.value = value),
})
const loaderItems = computed(() =>
  LOADER_TYPES.map((value) => ({
    label: t(`header.loader${value.charAt(0).toUpperCase()}${value.slice(1)}`),
    value,
  })),
)

// The search palette's actions change these, so it gets them from here.
// "Show me how": opens Settings where it lives on this screen, then points at the row once it's open.
// What's new in motion, from the motion menu: on a component page, where every piece is.
const whatsNewOpen = shallowRef(false)
const whatsNewSteps = shallowRef<TourStep[]>([])
async function startWhatsNew() {
  if (route.name !== 'component') {
    await router.push({ name: 'component', params: { name: 'Dialog' } })
    await new Promise((resolve) => setTimeout(resolve, 700))
  }
  const find = (selector: string) =>
    [...document.querySelectorAll<HTMLElement>(selector)].find((el) => el.offsetParent !== null)
  const step = (selector: string, id: string, side: TourStep['side']) => ({
    target: find(selector) as HTMLElement,
    side,
    title: t(`motionDocs.tour.${id}Title`),
    description: t(`motionDocs.tour.${id}Body`),
  })
  whatsNewSteps.value = [
    step('.motion-menu-trigger', 'menu', 'bottom'),
    step('.mode-trigger', 'mode', 'right'),
    step('.pg-inspector-head .ui-select-button', 'tab', 'left'),
    step('.toc-link[data-toc="motion"]', 'section', 'left'),
  ].filter((s) => !!s.target)
  whatsNewOpen.value = true
}
const settingTourOpen = shallowRef(false)
// Mounted from their first open on, so each keeps its closing motion afterwards.
const toursUsed = shallowRef(false)
watch(
  () => dockTourOpen.value || whatsNewOpen.value || settingTourOpen.value,
  (open) => open && (toursUsed.value = true),
)
const settingsSheetUsed = shallowRef(false)
watch(mobileSettingsOpen, (open) => open && (settingsSheetUsed.value = true))
watch([themeOpen, mobileSettingsOpen], (open) => open.some(Boolean) && loadSwatches())
// Fetched while idle, so the first click doesn't wait on the network.
onMounted(() =>
  'requestIdleCallback' in window
    ? requestIdleCallback(loadSwatches)
    : setTimeout(loadSwatches, 2000),
)
const settingTourSteps = shallowRef<TourStep[]>([])
// The tour hands focus back as it closes; the panel stays until your own next click or key.
const holdSettings = shallowRef(false)
watch(settingTourOpen, (open) => {
  if (open) holdSettings.value = true
  else
    for (const type of ['pointerdown', 'keydown'])
      window.addEventListener(type, () => (holdSettings.value = false), {
        capture: true,
        once: true,
      })
})
async function showSetting(name: 'loader') {
  const phone = window.matchMedia('(max-width: 850px)').matches
  await loadSwatches()
  if (phone) mobileSettingsOpen.value = true
  else themeOpen.value = true
  const panel = phone ? '.mobile-settings' : '.theme-panel'
  // The panel's own entrance, so the step lands where the row comes to rest.
  await new Promise((resolve) => setTimeout(resolve, phone ? 450 : 250))
  const row = document.querySelector(`${panel} .loader-select`)?.closest<HTMLElement>('.theme-row')
  if (!row) return
  settingTourSteps.value = [
    {
      target: row,
      side: phone ? 'top' : 'left',
      title: t(`showMe.${name}Title`),
      description: t(`showMe.${name}Description`),
    },
  ]
  settingTourOpen.value = true
}

provide(docsSettingsKey, {
  mode,
  setMode: (next) => switchMode(next),
  size: uiSize,
  motion,
  loaderType,
  locale,
  motionStyle: presetStyle,
  showSetting,
})
const sizeItems = computed(() => [
  { label: t('header.sizeSm'), value: 'sm' },
  { label: t('header.sizeMd'), value: 'md' },
  { label: t('header.sizeLg'), value: 'lg' },
])

// The page gets a readable shade of the picked accent; the swatches keep showing the pick itself.
const accent = computed(() =>
  primaryColor.value ? readableAccent(primaryColor.value, resolvedMode.value === 'dark') : null,
)
// A gallery theme for the whole site, fetched when picked; the accent and radius picks go on top.
const THEME_MODULES = import.meta.glob<Record<string, UiTheme>>([
  './theming/themes/*.ts',
  '!./theming/themes/index.ts',
])
// The gallery's order; a type import, so the gallery's theme sources stay out of the site's bundle.
// Default first, then the boldest looks, then familiar systems, then the quiet ones and Vael OS.
const SITE_THEMES: ThemeId[] = [
  'standard',
  'classic',
  'brutalist',
  'metro',
  'skeuomorphic',
  'candy',
  'github',
  'material',
  'google',
  'android',
  'soft',
  'ledger',
  'vaelOs',
]
const siteTheme = useLocalStorage('vael-ui-docs-site-theme', 'standard', { initOnMounted: true })
const siteThemeItems = computed(() =>
  SITE_THEMES.map((value) => ({ label: t(`theming.gallery.names.${value}`), value })),
)
const baseTheme = shallowRef<UiTheme>({})
const rootThemeCss = () => document.querySelector('style[data-ui-style]')?.textContent ?? ''
watch(
  siteTheme,
  async (id) => {
    const load = THEME_MODULES[`./theming/themes/${id}.ts`]
    // A stale or hand-edited value falls back to the default look.
    const next = load ? ((await load())[id] ?? {}) : {}
    if (siteTheme.value !== id) return
    // Prerendered pages have no saved theme to wait for.
    if (typeof document === 'undefined') return void (baseTheme.value = next)
    const before = rootThemeCss()
    baseTheme.value = next
    // index.html hides a reload with a saved theme until the provider shows it whole: its parts
    // load on their own, and until then it keeps the default look.
    const root = document.documentElement
    if (!root.hasAttribute('data-site-theme-wait')) return
    const start = performance.now()
    while (rootThemeCss() === before && performance.now() - start < 2000)
      await new Promise(requestAnimationFrame)
    root.removeAttribute('data-site-theme-wait')
  },
  { immediate: true },
)
const theme = computed<UiTheme>(() => {
  const base = baseTheme.value
  return {
    ...base,
    // A `dark` block is more than seeds and loads the theme's parts: only when the theme has one.
    ...(accent.value
      ? {
          primary: accent.value,
          ...(base.dark && { dark: { ...base.dark, primary: accent.value } }),
        }
      : {}),
    ...(radiusChoice.value !== 'default' ? { radius: radiusChoice.value } : {}),
  }
})
</script>

<style scoped>
.app-shell {
  display: flex;
  flex-direction: column;
  min-height: 100vh;
  /* The picked accent as a foreground ink (headline word, charts), else plain
     text. Declared here, where App.vue sets --docs-accent, so it resolves. */
  --docs-accent-ink: var(--docs-accent, var(--ui-text));
}

/* Dark mode lifts the ink a little: a saturated accent at full strength sinks
   into the dark surface. */
:root[data-theme='dark'] .app-shell {
  --docs-accent-ink: color-mix(in oklch, var(--docs-accent, var(--ui-text)) 78%, white);
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme='light']) .app-shell {
    --docs-accent-ink: color-mix(in oklch, var(--docs-accent, var(--ui-text)) 78%, white);
  }
}

.app-header {
  display: flex;
  align-items: center;
  gap: 1.5rem;
  height: var(--docs-header-height);
  padding: 0 1.25rem;
  border-bottom: 1px solid var(--ui-border);
  position: sticky;
  top: 0;
  background: color-mix(in oklch, var(--ui-surface) 85%, transparent);
  backdrop-filter: blur(12px) saturate(1.4);
  z-index: 10;
}
/* A dotted seam along the header's lower edge, fading out at both ends. */
.app-header::after {
  content: '';
  position: absolute;
  inset: auto 0 0;
  block-size: 4px;
  background: radial-gradient(circle, var(--ui-text) 0.55px, transparent 0.85px) 0 0 / 4px 4px;
  opacity: 0.18;
  mask-image: linear-gradient(90deg, transparent, #000 25%, #000 75%, transparent);
  pointer-events: none;
}

/* Safari leaves the blur out of a view transition's pictures, so there the header is solid meanwhile. */
@supports (font: -apple-system-body) {
  :root:active-view-transition .app-header {
    background: var(--ui-surface);
  }
}

@media (prefers-reduced-transparency: reduce) {
  .app-header {
    background: var(--ui-surface);
    backdrop-filter: none;
  }
}

/* Off the top until the first Tab reaches it. */
.skip-link {
  position: fixed;
  inset-block-start: 0.5rem;
  inset-inline-start: 0.5rem;
  z-index: 100;
  padding: 0.5rem 0.875rem;
  border-radius: var(--ui-radius);
  background: var(--ui-text);
  color: var(--ui-surface);
  font-size: 0.875rem;
  font-weight: 500;
  text-decoration: none;
}
.skip-link:not(:focus) {
  transform: translateY(-200%);
}
.app-content :deep(h1:focus) {
  outline: none;
}

.brand {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-shrink: 0;
  font-weight: 700;
  font-size: 1.1rem;
  text-decoration: none;
  color: var(--ui-text);
}

/* On the narrowest phones the header keeps the logo and the Vue DOM and Vapor toggle; the
   version tag would push it past the screen's edge. */
@media (max-width: 399px) {
  .brand :deep(.brand-version) {
    display: none;
  }
}

.brand-text {
  white-space: nowrap;
}

.brand .brand-logo {
  color: var(--ui-primary);
}

.brand-vael {
  color: var(--ui-text);
}

.brand-hyphen {
  color: var(--ui-text-muted);
}

.brand-ui {
  color: var(--ui-primary);
}

.main-nav {
  display: flex;
  gap: 1.25rem;
  flex: 1;
}

.main-nav a {
  font-size: 0.9rem;
  white-space: nowrap;
  text-decoration: none;
  color: var(--ui-text-muted);
}

.main-nav a:hover {
  color: var(--ui-primary);
}

.main-nav .sponsor-link {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
}

/* On a narrower desktop the search gives way; the heart and the toggle keep their size. */
.sponsor-link .sponsor-heart,
.header-controls :deep(.header-variant) {
  flex: none;
}

.main-nav a.router-link-active {
  color: var(--ui-primary);
  font-weight: 600;
}

.header-controls {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin-inline-start: auto;
  min-width: 0;
}

.header-desktop-controls {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.sponsor-heart,
.mobile-dock :deep(.sponsor-heart) {
  color: #db61a2;
}
/* Two quick beats on hover or keyboard focus; never a loop that pulls focus from the docs. */
.sponsor-link:focus-visible .sponsor-heart {
  animation: sponsor-beat 650ms var(--ui-ease-out);
}
@media (hover: hover) and (pointer: fine) {
  .sponsor-link:hover .sponsor-heart {
    animation: sponsor-beat 650ms var(--ui-ease-out);
  }
}
@media (prefers-reduced-motion: reduce) {
  .sponsor-link .sponsor-heart {
    animation: none;
  }
}
@keyframes sponsor-beat {
  0%,
  60%,
  100% {
    transform: scale(1);
  }
  15% {
    transform: scale(1.22);
  }
  30% {
    transform: scale(1);
  }
  45% {
    transform: scale(1.12);
  }
}

/* Room for the placeholder and the shortcut badge; it gives way only on narrow screens.
   Its height comes from the row (the Vue DOM and Vapor toggle), so the two always match. */
:deep(.header-search) {
  flex: 0 1 16rem;
  min-width: 8rem;
  align-self: stretch;
  block-size: auto;
}

.mobile-settings {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

/* Grouped like a phone's own settings: a quiet label, then rows of touch
   height split by hairlines. Scoped here; the desktop popover keeps its rows. */
.settings-group {
  display: flex;
  flex-direction: column;
}

.settings-heading {
  margin: 0 0 0.25rem;
  font-size: 0.75rem;
  font-weight: 500;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--ui-text-muted);
}

.mobile-settings .theme-row {
  min-block-size: 3rem;
  padding-block: 0.5rem;
  font-size: 0.9rem;
}

.mobile-settings .theme-row + .theme-row {
  border-block-start: 1px solid var(--ui-border);
}

.settings-slider {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.settings-value {
  min-inline-size: 2.5rem;
  text-align: end;
  font-variant-numeric: tabular-nums;
  color: var(--ui-text-muted);
}

.mobile-dock {
  display: none;
}

.theme-panel {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 0.25rem;
  min-width: 12rem;
}

.theme-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  font-size: 0.85rem;
}

.radius-select {
  width: 9rem;
}

.loader-label {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
}

.loader-label :deep(.ui-loader) {
  color: var(--ui-text-muted);
}

.loader-select {
  flex: none;
  width: 9rem;
}

.font-slider {
  width: 8rem;
}

/* As a flex item it was squeezed a pixel under its width, which cut "EN" to "E…". */
.locale-select {
  flex: none;
}

.app-body {
  display: flex;
  flex: 1;
}
/* An editor page takes the whole width: its own toolbar links back, and the phone drawer stays. */
.app-body--editor > :deep(.sidebar-shell) {
  display: none;
}

.app-content {
  position: relative;
  isolation: isolate;
  flex: 1;
  min-width: 0;
  padding: 2.5rem 3.5rem 4rem;
}

.page-dither {
  position: absolute;
  inset: 0 0 auto;
  block-size: 15rem;
  z-index: -1;
  pointer-events: none;
  --dither-alpha: 0.045;
  mask-image: linear-gradient(to bottom, #000, transparent);
}
.page-dither--end {
  inset: auto 0 0;
  block-size: 10rem;
  mask-image: linear-gradient(to top, #000, transparent);
}

@media (max-width: 850px) {
  .main-nav {
    display: none;
  }

  .header-desktop-controls {
    display: none;
  }

  /* Search sits in the dock on a phone; the header keeps the Vue DOM and Vapor choice. */
  :deep(.header-search) {
    display: none;
  }

  .app-header {
    gap: 0.75rem;
    padding-inline: 0.75rem;
  }

  .app-content {
    padding: 1.5rem 1.25rem 6rem;
  }

  .mobile-dock {
    display: flex;
    position: fixed;
    inset-inline: 0;
    bottom: 1rem;
    inline-size: fit-content;
    margin-inline: auto;
    z-index: 20;
    transition:
      translate var(--ui-duration-exit) var(--ui-ease-out),
      opacity var(--ui-duration-exit) var(--ui-ease-out);
  }

  .mobile-dock--hidden {
    translate: 0 calc(100% + 1.5rem);
    opacity: 0;
  }
}

@media (max-width: 850px) and (prefers-reduced-motion: reduce) {
  .mobile-dock {
    transition: opacity var(--ui-duration-exit) linear;
  }

  .mobile-dock--hidden {
    translate: none;
  }
}
</style>

<style>
/* Global (not scoped): applies to whatever route component's root element
   Vue mounts, which carries that component's own scope id, not App.vue's. */
/* The old page goes at once, so the new one is at the top without a wait; only it fades in. */
.page-enter-active {
  transition:
    opacity var(--ui-duration-enter) var(--ui-ease-out),
    transform var(--ui-duration-enter) var(--ui-ease-out);
}

.page-enter-from {
  opacity: 0;
  transform: translateY(6px);
}

@media (prefers-reduced-motion: reduce) {
  .page-enter-active {
    transition: opacity var(--ui-duration-enter) var(--ui-ease-out);
  }

  .page-enter-from {
    transform: none;
  }
}
</style>
