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

    <div class="bar">
      <SelectButton
        v-model="id"
        :items="themeItems"
        :allow-empty="false"
        :aria-label="t('theming.gallery.theme')"
      />
      <SelectButton
        :model-value="resolvedMode"
        :items="schemeItems"
        :allow-empty="false"
        :aria-label="t('theming.gallery.scheme')"
        @update:model-value="(value) => setMode(value as 'light' | 'dark')"
      />
      <SelectButton
        v-model="darkChoice"
        :items="darkItems"
        :disabled="!hasDark"
        :allow-empty="false"
        :aria-label="t('theming.gallery.dark')"
      />
    </div>
    <Tabs
      v-model:active="view"
      :items="viewKeys"
      :aria-label="t('theming.gallery.view')"
      class="views"
    >
      <template #tab="{ item }">{{ viewLabel(item) }}</template>
    </Tabs>

    <div class="lab">
      <ConfigProvider :theme="active">
        <div ref="stage" class="stage" :data-style="id">
          <ThemeStage v-if="view === 'glance'" :paint="paint" />
          <ThemeSpecimens v-else :key="view" :category="view" :style="paint" />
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

      <aside class="paints" :aria-label="t('theming.gallery.usedTitle')">
        <h2>{{ t('theming.gallery.usedTitle') }}</h2>
        <p class="hint">{{ t('theming.gallery.usedHint') }}</p>
        <ul>
          <li
            v-for="token in TOKENS"
            :key="token.key"
            :class="{ on: shown === token.key }"
            @pointerenter="peek = token.key"
            @pointerleave="peek = null"
          >
            <Button
              variant="ghost"
              size="sm"
              block
              :ui="{ root: 'token' }"
              :pressed="pinned === token.key"
              :aria-describedby="`says-${token.key}`"
              @update:pressed="(on) => (pinned = on ? token.key : null)"
            >
              <template #leading>
                <span class="swatch" :style="{ background: colours[token.key] }" />
              </template>
              <code>{{ token.key }}</code>
            </Button>
            <span :id="`says-${token.key}`" class="says">{{
              t(`theming.colours.keys.${token.key}`)
            }}</span>
          </li>
        </ul>
      </aside>
    </div>

    <h2>{{ t('theming.gallery.sourceTitle') }}</h2>
    <p>{{ t('theming.gallery.sourceBody') }}</p>
    <CodeBlock lang="typescript" :code="source" />
  </GuideLayout>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, shallowRef, useTemplateRef, watch } from 'vue'
import { useHead } from '@unhead/vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { Button, ConfigProvider, SelectButton, Tabs, useColorScheme } from 'vael-ui'
import type { UiTheme } from 'vael-ui'
import CodeBlock from '../../components/CodeBlock.vue'
import GuideLayout from '../../components/GuideLayout.vue'
import { useBreadcrumbSchema } from '../../composables/useBreadcrumbSchema'
import { categories } from '../../taxonomy'
import ThemeSpecimens from '../../theming/ThemeSpecimens.vue'
import ThemeStage from '../../theming/ThemeStage.vue'
import { THEMES, THEME_IDS, sourceOf } from '../../theming/themes'
import type { ThemeId } from '../../theming/themes'

const { t } = useI18n()
useHead({ title: () => t('theming.gallery.title') })

useBreadcrumbSchema(() => [
  { name: 'Home', url: 'https://vael-ui.dev/' },
  { name: t('theming.gallery.title'), url: 'https://vael-ui.dev/theming/gallery/' },
])

const id = shallowRef<ThemeId>('material')
// The same state the header's switch writes: the whole page changes scheme, as an app would.
const { resolvedMode, setMode } = useColorScheme()

const themeItems = computed(() =>
  THEME_IDS.map((value) => ({ label: t(`theming.gallery.names.${value}`), value })),
)
const schemeItems = computed(() => [
  { label: t('header.light'), value: 'light' },
  { label: t('header.dark'), value: 'dark' },
])
// One composed screen first, then every component by its category in the sidebar.
const view = shallowRef('glance')
const viewKeys = [
  'glance',
  ...categories.map((category) => category.key).filter((key) => key !== 'setup'),
]
const viewLabel = (key: string) =>
  key === 'glance' ? t('theming.gallery.glance') : t(`taxonomy.${key}`)
// The address keeps the theme and the group, so a link opens what you were looking at. Read after
// mount: the prerendered page always shows the first of each.
const route = useRoute()
const router = useRouter()
onMounted(() => {
  const { theme, view: group } = route.query
  if (typeof theme === 'string' && theme in THEMES) id.value = theme as ThemeId
  if (typeof group === 'string' && viewKeys.includes(group)) view.value = group
  watch([id, view], () =>
    router.replace({ query: { ...route.query, theme: id.value, view: view.value } }),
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
watch([active, resolvedMode], () => nextTick(settle))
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
.bar {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  margin-block-end: 1rem;
}
.views {
  margin-block-end: 1rem;
}
.lab {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 17rem;
  gap: 1.25rem;
  align-items: start;
}
@media (max-width: 1000px) {
  .lab {
    grid-template-columns: minmax(0, 1fr);
  }
}

/* The page the theme sits on: its own background, when it has one. */
.stage {
  position: relative;
  border-radius: 1rem;
  outline: 1px solid color-mix(in oklch, currentColor 12%, transparent);
  overflow: clip;
  background: var(--ui-background, transparent);
}

.paints h2 {
  margin: 0 0 0.25rem;
  font-size: 1rem;
}
.hint {
  margin: 0 0 0.75rem;
  color: var(--ui-text-muted);
  font-size: 0.8125rem;
}
.paints ul {
  display: grid;
  gap: 0.25rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.paints li {
  display: grid;
  gap: 0.125rem;
  padding: 0.5rem 0.625rem;
  border-radius: 0.5rem;
  transition: background-color 120ms ease;
}
.paints li.on {
  background: color-mix(in oklch, #ff2d95 10%, transparent);
}
.paints :deep(.token) {
  justify-content: start;
  block-size: auto;
  padding: 0.125rem 0.25rem;
  font-size: inherit;
}
.swatch {
  flex: none;
  inline-size: 1rem;
  block-size: 1rem;
  border-radius: 0.3rem;
  box-shadow: inset 0 0 0 1px color-mix(in oklch, currentColor 22%, transparent);
}
.says {
  padding-inline-start: 1.5rem;
  color: var(--ui-text-muted);
  font-size: 0.8125rem;
  line-height: 1.4;
  text-wrap: pretty;
}
</style>
