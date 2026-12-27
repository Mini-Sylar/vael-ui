<template>
  <GuideLayout :links="tocLinks">
    <h1>{{ t('theming.colours.title') }}</h1>
    <p>{{ t('theming.colours.intro') }}</p>

    <h2 id="brand">{{ t('theming.colours.brandTitle') }}</h2>
    <p v-html="t('theming.colours.brandBody')" />
    <p v-html="t('theming.colours.brandOthers')" />
    <ThemeDemo name="brand" />
    <p v-html="t('theming.colours.brandCost')" />

    <h2 id="neutral">{{ t('theming.colours.neutralTitle') }}</h2>
    <p v-html="t('theming.colours.neutralBody')" />
    <ThemeDemo name="colours" />
    <table class="theming-table">
      <thead>
        <tr>
          <th>{{ t('theming.colours.key') }}</th>
          <th>{{ t('theming.colours.used') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="name in COLOURS" :key="name">
          <td>
            <code>{{ name }}</code>
          </td>
          <td>{{ t(`theming.colours.keys.${name}`) }}</td>
        </tr>
      </tbody>
    </table>

    <h2 id="your-own">{{ t('theming.colours.varsTitle') }}</h2>
    <p v-html="t('theming.colours.varsBody')" />
    <CodeBlock
      lang="typescript"
      code="const theme = {
  vars: { '--brand-well': '#f6f8fa' },
  dark: { vars: { '--brand-well': '#161b22' } },
  card: { root: { background: 'var(--brand-well)' } },
} satisfies UiTheme"
    />
    <p v-html="t('theming.colours.varsDark')" />

    <h2 id="background">{{ t('theming.colours.backgroundTitle') }}</h2>
    <p v-html="t('theming.colours.backgroundBody')" />
    <CodeBlock
      lang="css"
      code=".app {
  min-block-size: 100dvh;
  background: var(--ui-background);
  color: var(--ui-text);
}"
    />
    <p v-html="t('theming.colours.boxText')" />
    <CodeBlock
      lang="typescript"
      code="const theme = {
  background: '#008080',
  surface: '#c0c0c0',
  text: '#000000',
  textMuted: '#404040',
  breadcrumb: { root: { '--ui-text': '#ffffff', '--ui-text-muted': '#e0e0e0' } },
} satisfies UiTheme"
    />
  </GuideLayout>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useHead } from '@unhead/vue'
import { usePageDescription } from '../../composables/usePageDescription'
import { useI18n } from 'vue-i18n'
import CodeBlock from '../../components/CodeBlock.vue'
import GuideLayout from '../../components/GuideLayout.vue'
import '../../theming/tables.css'
import { useBreadcrumbSchema } from '../../composables/useBreadcrumbSchema'
import ThemeDemo from '../../theming/ThemeDemo.vue'

const { t } = useI18n()
useHead({ title: () => t('theming.colours.title') })
usePageDescription(() => t('theming.colours.intro'))
useBreadcrumbSchema(() => [
  { name: 'Home', url: 'https://vael-ui.dev/' },
  { name: t('theming.colours.title'), url: 'https://vael-ui.dev/theming/colours/' },
])

const COLOURS = [
  'background',
  'surface',
  'muted',
  'text',
  'textMuted',
  'border',
  'mutedHover',
  'borderStrong',
  'panelShadow',
  'fontFamily',
] as const
const tocLinks = computed(() => [
  { id: 'brand', label: t('theming.colours.brandTitle') },
  { id: 'neutral', label: t('theming.colours.neutralTitle') },
  { id: 'your-own', label: t('theming.colours.varsTitle') },
  { id: 'background', label: t('theming.colours.backgroundTitle') },
])
</script>
