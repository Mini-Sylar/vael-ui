<template>
  <GuideLayout wide :links="[]">
    <header class="head">
      <h1>{{ t('theming.gallery.title') }}</h1>
      <p class="lede">{{ t('theming.gallery.lede') }}</p>
      <i18n-t keypath="theming.gallery.ledeGuide" tag="p" class="lede" scope="global">
        <template #link>
          <RouterLink to="/theming/">{{ t('theming.gallery.ledeLink') }}</RouterLink>
        </template>
      </i18n-t>
    </header>

    <div class="rail" role="group" :aria-label="t('theming.gallery.theme')">
      <ThemeTile
        v-for="value in THEME_IDS"
        :key="value"
        :theme="THEMES[value] as UiTheme"
        :name="t(`theming.gallery.names.${value}`)"
        :selected="id === value"
        @select="id = value"
      />
    </div>

    <div class="bar">
      <SelectButton
        v-model="screen"
        :items="screenItems"
        :allow-empty="false"
        :aria-label="t('theming.gallery.view')"
      />
      <!-- The colour keys: point at one to paint it pink in the window. -->
      <ul class="keys" :aria-label="t('theming.gallery.usedTitle')">
        <li v-for="token in TOKENS" :key="token.key">
          <Button
            variant="outline"
            size="sm"
            :pressed="pinned === token.key"
            @pointerenter="peek = token.key"
            @pointerleave="peek = null"
            @focus="peek = token.key"
            @blur="peek = null"
            @update:pressed="(on) => (pinned = on ? token.key : null)"
          >
            <template #leading>
              <span class="swatch" :style="{ background: colours[token.key] }" />
            </template>
            <code>{{ token.key }}</code>
          </Button>
        </li>
      </ul>
      <div class="bar-end">
        <SelectButton
          v-if="hasDark && scheme === 'dark'"
          v-model="darkChoice"
          :items="darkItems"
          :allow-empty="false"
          size="sm"
          :aria-label="t('theming.gallery.dark')"
        />
        <!-- Only the window changes scheme; the page stays as it is. -->
        <Button
          v-tooltip="t('theming.gallery.scheme')"
          icon
          variant="outline"
          size="sm"
          :aria-label="t('theming.gallery.scheme')"
          @click="
            (event: MouseEvent) => setMode(scheme === 'dark' ? 'light' : 'dark', { from: event })
          "
        >
          <SchemeIcon :dark="scheme === 'dark'" :size="16" />
        </Button>
      </div>
    </div>
    <p class="says" aria-live="polite">
      {{ shown ? t(`theming.colours.keys.${shown}`) : t('theming.gallery.usedHint') }}
    </p>
    <Tabs
      v-if="screen === 'components'"
      v-model:active="group"
      :items="groupKeys"
      :aria-label="t('theming.gallery.view')"
      class="groups"
    >
      <template #tab="{ item }">{{ t(`taxonomy.${item}`) }}</template>
    </Tabs>

    <ConfigProvider :theme="active" :color-scheme="windowMode">
      <div ref="stage" class="stage" :data-style="id" :style="paint">
        <component :is="scenes[id] ?? StudioApp" v-if="screen === 'app'" />
        <ThemeSpecimens v-else :key="group" :category="group" />
        <!-- Read back, so the list (outside the theme) can show what the theme resolved to. -->
        <span
          v-for="token in TOKENS"
          :key="token.key"
          class="probe"
          :data-probe="token.key"
          :style="{ background: `var(--ui-${token.css})` }"
          aria-hidden="true"
        />
      </div>
    </ConfigProvider>

    <h2>{{ t('theming.gallery.sourceTitle') }}</h2>
    <p>{{ t('theming.gallery.sourceBody') }}</p>
    <CodeBlock lang="typescript" :code="source" />
  </GuideLayout>
</template>

<script setup lang="ts">
import type { Component } from 'vue'
import { computed, nextTick, onMounted, shallowRef, useTemplateRef, watch } from 'vue'
import { useHead } from '@unhead/vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { Button, ConfigProvider, SelectButton, Tabs, useColorScheme, vTooltip } from 'vael-ui'
import type { UiTheme } from 'vael-ui'
import CodeBlock from '../../components/CodeBlock.vue'
import SchemeIcon from '../../components/SchemeIcon.vue'
import GuideLayout from '../../components/GuideLayout.vue'
import { useBreadcrumbSchema } from '../../composables/useBreadcrumbSchema'
import { categories } from '../../taxonomy'
import ThemeSpecimens from '../../theming/ThemeSpecimens.vue'
import GitHubScene from '../../theming/gallery/GitHubScene.vue'
import StudioApp from '../../theming/gallery/StudioApp.vue'
import ThemeTile from '../../theming/gallery/ThemeTile.vue'
import { THEMES, THEME_IDS, sourceOf } from '../../theming/themes'
import type { ThemeId } from '../../theming/themes'

const { t } = useI18n()
useHead({ title: () => t('theming.gallery.title') })

useBreadcrumbSchema(() => [
  { name: 'Home', url: 'https://vael-ui.dev/' },
  { name: t('theming.gallery.title'), url: 'https://vael-ui.dev/theming/gallery/' },
])

// Themes with their own scene; the rest show the rehearsal-room app.
const scenes: Partial<Record<ThemeId, Component>> = { github: GitHubScene }
const id = shallowRef<ThemeId>('material')
// The window's own scheme, switched like the page's: it starts by following the page.
const { mode: windowMode, resolvedMode: scheme, setMode } = useColorScheme({ local: true })
// A product first, then every component by its category in the sidebar.
const screen = shallowRef<'app' | 'components'>('app')
const screenItems = computed(() => [
  { label: t('theming.gallery.app'), value: 'app' },
  { label: t('theming.gallery.components'), value: 'components' },
])
const groupKeys = categories.map((category) => category.key).filter((key) => key !== 'setup')
const group = shallowRef(groupKeys[0]!)
// The address keeps the theme and the view, so a link opens what you were looking at. Read after
// mount: the prerendered page always shows the first of each.
const route = useRoute()
const router = useRouter()
onMounted(() => {
  const { theme, view } = route.query
  if (typeof theme === 'string' && theme in THEMES) id.value = theme as ThemeId
  if (typeof view === 'string' && groupKeys.includes(view)) {
    screen.value = 'components'
    group.value = view
  }
  watch([id, screen, group], () =>
    router.replace({
      query: {
        ...route.query,
        theme: id.value,
        view: screen.value === 'app' ? 'app' : group.value,
      },
    }),
  )
})
const darkItems = computed(() => [
  { label: t('theming.gallery.auto'), value: 'auto' },
  { label: t('theming.gallery.themeOwn'), value: 'hand' },
])

// Dark mode: what the theme worked out itself, or what its author wrote on top of that.
const darkChoice = shallowRef<'auto' | 'hand'>('hand')
const hasDark = computed(() => !!(THEMES[id.value] as UiTheme).dark)
const active = computed<UiTheme>(() => {
  const theme = THEMES[id.value] as UiTheme
  return darkChoice.value === 'auto' ? { ...theme, dark: undefined } : theme
})
const source = computed(() => sourceOf(id.value).trim())

// What each name paints, and the loud colour it takes while you point at it.
const TOKENS = [
  { key: 'background', css: 'background' },
  { key: 'primary', css: 'primary' },
  { key: 'text', css: 'text' },
  { key: 'textMuted', css: 'text-muted' },
  { key: 'surface', css: 'surface' },
  { key: 'muted', css: 'muted' },
  { key: 'border', css: 'border' },
] as const
type TokenKey = (typeof TOKENS)[number]['key']
// Pointing at a name shows it; pressing it keeps it painted.
const peek = shallowRef<TokenKey | null>(null)
const pinned = shallowRef<TokenKey | null>(null)
const shown = computed(() => peek.value ?? pinned.value)

// What the theme resolves each name to, read from the stage, for the list beside it.
const stage = useTemplateRef<HTMLElement>('stage')
const colours = shallowRef<Record<string, string>>({})
function measure() {
  const root = stage.value
  if (!root) return
  colours.value = Object.fromEntries(
    TOKENS.map((token) => {
      const probe = root.querySelector(`[data-probe="${token.key}"]`)
      return [token.key, probe ? getComputedStyle(probe).backgroundColor : '']
    }),
  )
}
// The theme's style and the scheme land a frame after the change.
const settle = () => requestAnimationFrame(() => requestAnimationFrame(measure))
watch([active, scheme], () => nextTick(settle))
onMounted(settle)
const paint = computed(() => {
  const token = TOKENS.find((entry) => entry.key === shown.value)
  return token ? { [`--ui-${token.css}`]: '#ff2d95' } : undefined
})
</script>

<style scoped>
.head {
  display: grid;
  gap: 0.5rem;
  justify-items: start;
  margin-block-end: 1.5rem;
}
.head h1 {
  margin: 0;
}
.lede {
  margin: 0;
  max-inline-size: 42rem;
  color: var(--ui-text-muted);
  text-wrap: pretty;
}

/* The themes, each a live look at itself; one row that scrolls on a narrow screen. */
.rail {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(9rem, 1fr);
  gap: 0.75rem;
  margin-block-end: 1.25rem;
  padding: 0.25rem;
  overflow-x: auto;
  scroll-snap-type: x proximity;
  scrollbar-width: none;
}
.rail > * {
  scroll-snap-align: start;
}
@media (min-width: 1100px) {
  .rail {
    grid-auto-columns: 1fr;
    overflow: visible;
  }
}
.bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin-block-end: 1rem;
}
.bar-end {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.groups {
  margin-block-end: 1rem;
}

/* The canvas: the app on the page the theme draws, framed so it reads as a window. */
.stage {
  position: relative;
  margin-block-end: 2rem;
  border-radius: 1rem;
  box-shadow:
    0 0 0 1px color-mix(in oklch, currentColor 12%, transparent),
    0 12px 32px -12px color-mix(in oklch, black 22%, transparent);
  overflow: clip;
  background: var(--ui-background, transparent);
}

.keys {
  display: flex;
  flex: 1;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.375rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.swatch {
  flex: none;
  inline-size: 1rem;
  block-size: 1rem;
  border-radius: 0.3rem;
  box-shadow: inset 0 0 0 1px color-mix(in oklch, currentColor 22%, transparent);
}
.says {
  margin: 0 0 1rem;
  min-block-size: 1.4em;
  text-align: center;
  color: var(--ui-text-muted);
  font-size: 0.8125rem;
  text-wrap: pretty;
}
</style>
