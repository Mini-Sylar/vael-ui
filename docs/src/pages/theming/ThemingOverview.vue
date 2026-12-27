<template>
  <GuideLayout :links="tocLinks">
    <header class="theming-hero">
      <DitherBackground class="theming-hero-dither" />
      <ThemeHeroArt class="theming-hero-art" />
      <div class="theming-hero-text">
        <p class="eyebrow">{{ t('theming.overview.eyebrow') }}</p>
        <h1>{{ t('theming.overview.title') }}</h1>
        <p class="lede" v-html="t('theming.overview.lede')" />
      </div>
    </header>

    <h2 id="add-a-theme">{{ t('theming.overview.startTitle') }}</h2>
    <p v-html="t('theming.overview.startBody')" />
    <CodeBlock
      lang="vue"
      code="&lt;script setup lang=&quot;ts&quot;>
import { ConfigProvider } from 'vael-ui'
import type { UiTheme } from 'vael-ui'

const theme = {
  primary: '#6750a4',
  radius: '12px',
} satisfies UiTheme
</script>

<template>
  <ConfigProvider :theme=&quot;theme&quot;>
    <App />
  </ConfigProvider>
</template>"
    />
    <p>{{ t('theming.overview.startResult') }}</p>
    <ThemeDemo name="start" preview-only />
    <p>{{ t('theming.overview.startFull') }}</p>
    <table class="theming-table">
      <thead>
        <tr>
          <th>{{ t('theming.overview.writeTheme') }}</th>
          <th>{{ t('theming.overview.writeAs') }}</th>
          <th>{{ t('theming.overview.writeCost') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in ['seeds', 'server', 'browser']" :key="row">
          <td v-html="t(`theming.overview.write.${row}.theme`)" />
          <td v-html="t(`theming.overview.write.${row}.as`)" />
          <td>{{ t(`theming.overview.write.${row}.cost`) }}</td>
        </tr>
      </tbody>
    </table>

    <h2 id="config-provider">{{ t('theming.overview.configTitle') }}</h2>
    <p v-html="t('theming.overview.configBody')" />
    <p>{{ t('theming.overview.configRoot') }}</p>
    <h3>{{ t('theming.overview.nestedTitle') }}</h3>
    <p v-html="t('theming.overview.nestedBody')" />
    <ThemeNested />
    <i18n-t keypath="theming.overview.configMore" tag="p" scope="global">
      <template #link>
        <RouterLink :to="{ name: 'component', params: { name: 'ConfigProvider' } }">{{
          t('theming.overview.configMoreLink')
        }}</RouterLink>
      </template>
    </i18n-t>

    <h2 id="guide">{{ t('theming.overview.tourTitle') }}</h2>
    <div class="cards">
      <RouterLink
        v-for="(chapter, i) in CHAPTERS"
        :key="chapter.id"
        :to="{ name: chapter.routeName }"
        class="card"
      >
        <span class="card-number">{{ String(i + 1).padStart(2, '0') }}</span>
        <strong>{{ t(`theming.nav.${chapter.id}`) }}</strong>
        <span>{{ t(`theming.overview.card.${chapter.id}`) }}</span>
      </RouterLink>
    </div>

    <h2 id="which-tool">{{ t('theming.overview.fitsTitle') }}</h2>
    <p>{{ t('theming.overview.fitsBody') }}</p>
    <table class="theming-table">
      <thead>
        <tr>
          <th>{{ t('theming.overview.want') }}</th>
          <th>{{ t('theming.overview.reach') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in FITS" :key="row">
          <td>{{ t(`theming.overview.fits.${row}.want`) }}</td>
          <td v-html="t(`theming.overview.fits.${row}.reach`)" />
        </tr>
      </tbody>
    </table>
    <i18n-t keypath="theming.overview.fitsVariablesNote" tag="p" scope="global">
      <template #link>
        <RouterLink to="/docs/guides/styling-and-layers/">{{
          t('theming.overview.fitsVariablesLink')
        }}</RouterLink>
      </template>
    </i18n-t>
  </GuideLayout>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useHead } from '@unhead/vue'
import { usePageDescription } from '../../composables/usePageDescription'
import { useI18n } from 'vue-i18n'
import CodeBlock from '../../components/CodeBlock.vue'
import DitherBackground from '../../components/DitherBackground.vue'
import GuideLayout from '../../components/GuideLayout.vue'
import '../../theming/tables.css'
import { useBreadcrumbSchema } from '../../composables/useBreadcrumbSchema'
import ThemeDemo from '../../theming/ThemeDemo.vue'
import ThemeHeroArt from '../../theming/ThemeHeroArt.vue'
import ThemeNested from '../../theming/ThemeNested.vue'

const { t } = useI18n()
useHead({ title: () => t('theming.overview.title') })
usePageDescription(() => t('theming.overview.lede'))
useBreadcrumbSchema(() => [
  { name: 'Home', url: 'https://vael-ui.dev/' },
  { name: t('theming.overview.title'), url: 'https://vael-ui.dev/theming/' },
])

const CHAPTERS = [
  { id: 'colours', routeName: 'theming-colours' },
  { id: 'darkMode', routeName: 'theming-dark-mode' },
  { id: 'components', routeName: 'theming-components' },
  { id: 'gallery', routeName: 'theming-gallery' },
  { id: 'builder', routeName: 'theming-builder' },
  { id: 'reference', routeName: 'theming-reference' },
] as const
const FITS = ['rebrand', 'component', 'section', 'instance', 'classes', 'variable'] as const
const tocLinks = computed(() => [
  { id: 'add-a-theme', label: t('theming.overview.startTitle') },
  { id: 'config-provider', label: t('theming.overview.configTitle') },
  { id: 'guide', label: t('theming.overview.tourTitle') },
  { id: 'which-tool', label: t('theming.overview.fitsTitle') },
])
</script>

<style scoped>
/* The dither feathers out below and to the sides, so the hero blends into the page. */
.theming-hero {
  position: relative;
  display: flex;
  align-items: center;
  gap: 2rem;
  margin: -1rem -1.5rem 2rem;
  padding: 2.5rem 1.5rem;
  isolation: isolate;
}
.theming-hero-dither {
  --dither-alpha: 0.07;
  mask-image: radial-gradient(ellipse 80% 90% at 30% 40%, #000 30%, transparent 75%);
}
.theming-hero-art,
.theming-hero-text {
  position: relative;
  z-index: 1;
}
.theming-hero h1 {
  margin: 0.15rem 0 0.5rem;
}
.lede {
  margin: 0;
  max-inline-size: 34rem;
  color: var(--ui-text-muted);
  font-size: 1.0625rem;
}
@media (max-width: 640px) {
  .theming-hero {
    flex-direction: column;
    align-items: flex-start;
    gap: 1rem;
    /* The page's own padding here, so the bleed stays inside it. */
    margin-inline: -1.25rem;
    padding-inline: 1.25rem;
  }
}
.cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr));
  gap: 0.75rem;
  margin-block-end: 2rem;
}
.card {
  display: grid;
  align-content: start;
  gap: 0.35rem;
  padding: 1rem;
  border: 1px solid var(--ui-border);
  border-radius: var(--docs-radius);
  color: var(--ui-text);
  text-decoration: none;
  transition: border-color var(--ui-duration-press) var(--ui-ease-out);
}
.card-number {
  color: var(--ui-text-muted);
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
}
.card > span:last-child {
  color: var(--ui-text-muted);
  font-size: 0.875rem;
}
@media (hover: hover) and (pointer: fine) {
  .card:hover {
    border-color: var(--ui-border-strong, var(--ui-text-muted));
  }
}
</style>
