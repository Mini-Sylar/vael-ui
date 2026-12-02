<template>
  <GuideLayout wide :links="[]">
    <header class="head">
      <Tag>{{ t('experimentalDocs.badge') }}</Tag>
      <h1>{{ t('experimentalDocs.themes.title') }}</h1>
      <p class="lede">{{ t('experimentalDocs.themes.lede') }}</p>
    </header>

    <div class="bar">
      <SelectButton
        v-model="id"
        :items="themeItems"
        :allow-empty="false"
        :aria-label="t('experimentalDocs.themes.theme')"
      />
      <SelectButton
        :model-value="resolvedMode"
        :items="schemeItems"
        :allow-empty="false"
        :aria-label="t('experimentalDocs.themes.scheme')"
        @update:model-value="(value) => setMode(value as 'light' | 'dark')"
      />
      <SelectButton
        v-model="darkChoice"
        :items="darkItems"
        :disabled="!hasDark"
        :allow-empty="false"
        :aria-label="t('experimentalDocs.themes.dark')"
      />
    </div>

    <div class="lab">
      <ConfigProvider :theme="active">
        <div ref="stage" class="stage" :data-style="id">
          <ThemeStage :paint="paint" />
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

      <aside class="paints" :aria-label="t('experimentalDocs.themes.paintsTitle')">
        <h2>{{ t('experimentalDocs.themes.paintsTitle') }}</h2>
        <p class="hint">{{ t('experimentalDocs.themes.paintsHint') }}</p>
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
              t(`experimentalDocs.themes.paints.${token.key}`)
            }}</span>
          </li>
        </ul>
      </aside>
    </div>

    <h2>{{ t('experimentalDocs.themes.sourceTitle') }}</h2>
    <p>{{ t('experimentalDocs.themes.sourceBody') }}</p>
    <CodeBlock lang="typescript" :code="source" />

    <h2>{{ t('experimentalDocs.themes.rulesTitle') }}</h2>
    <ol class="rules">
      <li>{{ t('experimentalDocs.themes.rule1') }}</li>
      <li>{{ t('experimentalDocs.themes.rule2') }}</li>
      <li>{{ t('experimentalDocs.themes.rule3') }}</li>
    </ol>

    <h2>{{ t('experimentalDocs.themes.gapsTitle') }}</h2>
    <ul class="gaps">
      <li v-for="n in 7" :key="n">{{ t(`experimentalDocs.themes.gap${n}`) }}</li>
    </ul>
  </GuideLayout>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, shallowRef, useTemplateRef, watch } from 'vue'
import { useHead } from '@unhead/vue'
import { useI18n } from 'vue-i18n'
import { Button, ConfigProvider, SelectButton, Tag, useColorScheme } from 'vael-ui'
import type { UiTheme } from 'vael-ui'
import CodeBlock from '../../components/CodeBlock.vue'
import GuideLayout from '../../components/GuideLayout.vue'
import ThemeStage from '../../experimental/ThemeStage.vue'
import { THEMES, THEME_IDS, sourceOf } from '../../experimental/themes'
import type { ThemeId } from '../../experimental/themes'

const { t } = useI18n()
useHead({ title: () => t('experimentalDocs.themes.title') })

const id = shallowRef<ThemeId>('material')
// The same state the header's switch writes: the whole page changes scheme, as an app would.
const { resolvedMode, setMode } = useColorScheme()

const themeItems = computed(() =>
  THEME_IDS.map((value) => ({ label: t(`experimentalDocs.themes.names.${value}`), value })),
)
const schemeItems = computed(() => [
  { label: t('header.light'), value: 'light' },
  { label: t('header.dark'), value: 'dark' },
])
const darkItems = computed(() => [
  { label: t('experimentalDocs.themes.auto'), value: 'auto' },
  { label: t('experimentalDocs.themes.handTuned'), value: 'hand' },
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
.rules,
.gaps {
  display: grid;
  gap: 0.5rem;
  max-inline-size: 46rem;
  text-wrap: pretty;
}
</style>
