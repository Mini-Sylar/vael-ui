<template>
  <GuideLayout :links="tocLinks">
    <header class="charts-hero">
      <DitherBackground class="charts-hero-dither" />
      <div class="charts-hero-art" aria-hidden="true" inert>
        <Chart :definition="heroChart" :height="112" aria-label="" />
      </div>
      <div class="charts-hero-text">
        <p class="eyebrow">{{ t('chartDocs.eyebrow') }}</p>
        <h1>{{ t('chartDocs.title') }}</h1>
        <p class="lede" v-html="t('chartDocs.lede')" />
      </div>
    </header>

    <h2 id="how">{{ t('chartDocs.howTitle') }}</h2>
    <ol class="charts-steps">
      <li v-for="(step, i) in steps" :key="i" v-html="step" />
    </ol>

    <h2 id="setup">{{ t('chartDocs.setup.title') }}</h2>
    <ol class="charts-setup">
      <li>
        <p v-html="t('chartDocs.setup.install')" />
        <CodeBlock lang="bash" code="pnpm add vael-ui @tanstack/charts" />
      </li>
      <li>
        <p v-html="t('chartDocs.setup.first')" />
        <CodeBlock lang="vue" :code="FIRST_CHART" />
      </li>
    </ol>

    <h2 id="example">{{ t('chartDocs.exampleTitle') }}</h2>
    <p v-html="t('chartDocs.exampleBody')" />
    <ChartDemo id="overview/01-Dashboard" />

    <h2 id="why">{{ t('chartDocs.why.title') }}</h2>
    <ul class="charts-why">
      <li v-for="(item, i) in why" :key="i" v-html="item" />
    </ul>

    <h2 id="tour">{{ t('chartDocs.tourTitle') }}</h2>
    <div class="charts-cards">
      <RouterLink
        v-for="(chapter, i) in CHART_CHAPTERS"
        :key="chapter.id"
        :to="{ name: chapter.routeName }"
        class="charts-card"
      >
        <span class="charts-card-number">{{ String(i + 1).padStart(2, '0') }}</span>
        <strong>{{ t(`chartDocs.chapters.${chapter.id}.title`) }}</strong>
        <span>{{ t(`chartDocs.card.${chapter.id}`) }}</span>
      </RouterLink>
    </div>
  </GuideLayout>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useHead } from '@unhead/vue'
import { usePageDescription } from '../../composables/usePageDescription'
import { useI18n } from 'vue-i18n'
import { Chart } from 'vael-ui/chart'
import { defineChart } from '@tanstack/charts'
import { barY } from '@tanstack/charts/bar'
import { scaleBand } from '@tanstack/charts/scales/band'
import { scaleLinear } from '@tanstack/charts/scales/linear'
import ChartDemo from '../../components/ChartDemo.vue'
import CodeBlock from '../../components/CodeBlock.vue'
import DitherBackground from '../../components/DitherBackground.vue'
import GuideLayout from '../../components/GuideLayout.vue'
import { CHART_CHAPTERS, FIRST_CHART } from '../../chartChapters'
import { useBreadcrumbSchema } from '../../composables/useBreadcrumbSchema'

const { t, tm, rt } = useI18n()
useHead({ title: () => t('chartDocs.title') })
usePageDescription(() => t('chartDocs.lede'))
useBreadcrumbSchema(() => [
  { name: 'Home', url: 'https://vael-ui.dev/' },
  { name: t('chartDocs.title'), url: 'https://vael-ui.dev/charts' },
])

// The hero is a real Chart: its bars rise in one after another on each visit.
const heroChart = defineChart({
  marks: [
    barY(
      [9, 14, 11, 18, 24, 29, 21].map((v, i) => ({ i: String(i), v })),
      { x: 'i', y: 'v', key: 'i' },
    ),
  ],
  scales: {
    x: { scale: () => scaleBand<string>().padding(0.3), axis: false },
    y: { scale: scaleLinear, axis: false },
  },
})

const list = (key: string) => (tm(key) as unknown[]).map((item) => rt(item as never))
const steps = computed(() => list('chartDocs.steps'))
const why = computed(() => list('chartDocs.why.items'))

const tocLinks = computed(() => [
  { id: 'how', label: t('chartDocs.howTitle') },
  { id: 'setup', label: t('chartDocs.setup.title') },
  { id: 'example', label: t('chartDocs.exampleTitle') },
  { id: 'why', label: t('chartDocs.why.title') },
  { id: 'tour', label: t('chartDocs.tourTitle') },
])
</script>

<style scoped>
/* The dither feathers out below and to the sides, so the hero blends into the page. */
.charts-hero {
  position: relative;
  display: flex;
  align-items: center;
  gap: 2rem;
  margin: -1rem -1.5rem 2rem;
  padding: 2.5rem 1.5rem;
  isolation: isolate;
}
.charts-hero-dither {
  --dither-alpha: 0.07;
  mask-image: radial-gradient(ellipse 80% 90% at 30% 40%, #000 30%, transparent 75%);
}
.charts-hero-art,
.charts-hero-text {
  position: relative;
  z-index: 1;
}
.charts-hero-art {
  flex: none;
  inline-size: 11rem;
  padding: 0.875rem;
  border: 1px solid var(--ui-border);
  border-radius: var(--docs-radius);
  background: var(--ui-surface);
  box-shadow: 0 6px 20px rgb(0 0 0 / 0.06);
}
.charts-hero h1 {
  margin: 0.15rem 0 0.5rem;
}
.lede {
  margin: 0;
  max-inline-size: 34rem;
  color: var(--ui-text-muted);
  font-size: 1.0625rem;
}
.charts-setup {
  display: grid;
  gap: 1rem;
  padding-inline-start: 1.25rem;
}
.charts-setup p {
  margin-block-end: 0.5rem;
}
.charts-why,
.charts-steps {
  display: grid;
  gap: 0.5rem;
  padding-inline-start: 1.25rem;
}
.charts-cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr));
  gap: 0.75rem;
  margin-block-end: 2rem;
}
.charts-card {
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
.charts-card-number {
  color: var(--ui-text-muted);
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
}
.charts-card > span:last-child {
  color: var(--ui-text-muted);
  font-size: 0.875rem;
}
@media (hover: hover) and (pointer: fine) {
  .charts-card:hover {
    border-color: var(--ui-border-strong, var(--ui-text-muted));
  }
}
@media (max-width: 640px) {
  .charts-hero {
    flex-direction: column;
    align-items: flex-start;
    gap: 1rem;
  }
}
</style>
