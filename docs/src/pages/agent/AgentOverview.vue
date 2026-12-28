<template>
  <GuideLayout :links="tocLinks">
    <header class="agent-hero">
      <DitherBackground class="agent-hero-dither" />
      <!-- A request, then the screen it became: a title, two figures, a row of bars. -->
      <div class="agent-hero-art" aria-hidden="true">
        <span class="agent-hero-ask"><PhSparkle :size="10" weight="fill" /></span>
        <span v-animate:agent-hero="art" class="agent-hero-title" />
        <span v-animate:agent-hero="art" class="agent-hero-stats"> <span /><span /> </span>
        <span v-animate:agent-hero="art" class="agent-hero-bars">
          <span v-for="(bar, i) in BARS" :key="i" :style="bar" />
        </span>
      </div>
      <div class="agent-hero-text">
        <p class="eyebrow">{{ t('agentDocs.eyebrow') }} · {{ t('skill.experimentalTitle') }}</p>
        <h1>{{ t('agentDocs.title') }}</h1>
        <p class="lede" v-html="t('agentDocs.lede')" />
      </div>
    </header>

    <h2 id="steps">{{ t('agentDocs.stepsTitle') }}</h2>
    <ol class="agent-steps">
      <li v-for="(step, i) in steps" :key="i" v-html="step" />
    </ol>

    <h2 id="quick">{{ t('agentDocs.quickTitle') }}</h2>
    <p v-html="t('agentDocs.quickBody')" />
    <AgentDemo id="overview/01-Replay" />

    <h2 id="setup">{{ t('agentDocs.setup.title') }}</h2>
    <p>{{ t('agentDocs.setup.intro') }}</p>
    <ol class="agent-setup">
      <li>
        <p>{{ t('agentDocs.setup.install') }}</p>
        <CodeBlock lang="bash" code="pnpm add vael-agent" />
      </li>
      <li>
        <p>{{ t('agentDocs.setup.shared') }}</p>
        <CodeBlock lang="typescript" :code="CATALOG_FILE" />
      </li>
      <li>
        <p>{{ t('agentDocs.setup.server') }}</p>
        <CodeBlock lang="typescript" :code="SERVER_FILE" />
      </li>
      <li>
        <p v-html="t('agentDocs.setup.page')" />
        <CodeBlock lang="vue" :code="PAGE_FILE" />
      </li>
    </ol>

    <h2 id="why">{{ t('agentDocs.why.title') }}</h2>
    <ul class="agent-why">
      <li v-for="(item, i) in why" :key="i" v-html="item" />
    </ul>

    <h2 id="tour">{{ t('agentDocs.tourTitle') }}</h2>
    <div class="agent-cards">
      <RouterLink
        v-for="(chapter, i) in AGENT_CHAPTERS"
        :key="chapter.id"
        :to="{ name: chapter.routeName }"
        class="agent-card"
      >
        <span class="agent-card-number">{{ String(i + 1).padStart(2, '0') }}</span>
        <strong>{{ t(`agentDocs.chapters.${chapter.id}.title`) }}</strong>
        <span>{{ t(`agentDocs.card.${chapter.id}`) }}</span>
      </RouterLink>
    </div>
  </GuideLayout>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useHead } from '@unhead/vue'
import { usePageDescription } from '../../composables/usePageDescription'
import { useI18n } from 'vue-i18n'
import { PhSparkle } from '@phosphor-icons/vue'
import { vAnimate } from 'vael-ui/motion'
import AgentDemo from '../../components/AgentDemo.vue'
import CodeBlock from '../../components/CodeBlock.vue'
import DitherBackground from '../../components/DitherBackground.vue'
import GuideLayout from '../../components/GuideLayout.vue'
import { AGENT_CHAPTERS, PAGE_FILE, CATALOG_FILE, SERVER_FILE } from '../../agentChapters'
import { useBreadcrumbSchema } from '../../composables/useBreadcrumbSchema'

const { t, tm, rt } = useI18n()
useHead({ title: () => t('agentDocs.title') })
usePageDescription(() => t('agentDocs.lede'))
useBreadcrumbSchema(() => [
  { name: 'Home', url: 'https://vael-ui.dev/' },
  { name: t('agentDocs.title'), url: 'https://vael-ui.dev/agent' },
])

// The screen's parts rise in one after another, once per visit, as a streamed screen does.
const art = { initial: { opacity: 0, y: 6 }, duration: 260, easing: 'out', stagger: 0.08 } as const
const BARS = [
  { marginInlineStart: '0%', inlineSize: '46%' },
  { marginInlineStart: '22%', inlineSize: '38%' },
  { marginInlineStart: '50%', inlineSize: '34%' },
]

const list = (key: string) => (tm(key) as unknown[]).map((item) => rt(item as never))
const steps = computed(() => list('agentDocs.steps'))
const why = computed(() => list('agentDocs.why.items'))

const tocLinks = computed(() => [
  { id: 'steps', label: t('agentDocs.stepsTitle') },
  { id: 'quick', label: t('agentDocs.quickTitle') },
  { id: 'setup', label: t('agentDocs.setup.title') },
  { id: 'why', label: t('agentDocs.why.title') },
  { id: 'tour', label: t('agentDocs.tourTitle') },
])
</script>

<style scoped>
/* The dither feathers out below and to the sides, so the hero blends into the page. */
.agent-hero {
  position: relative;
  display: flex;
  align-items: center;
  gap: 2rem;
  margin: -1rem -1.5rem 2rem;
  padding: 2.5rem 1.5rem;
  isolation: isolate;
}
.agent-hero-dither {
  --dither-alpha: 0.07;
  mask-image: radial-gradient(ellipse 80% 90% at 30% 40%, #000 30%, transparent 75%);
}
.agent-hero-art,
.agent-hero-text {
  position: relative;
  z-index: 1;
}
.agent-hero-art {
  display: grid;
  gap: 0.5rem;
  flex: none;
  inline-size: 8.25rem;
  padding: 0.875rem;
  border: 1px solid var(--ui-border);
  border-radius: var(--docs-radius);
  background: var(--ui-surface);
  box-shadow: 0 6px 20px rgb(0 0 0 / 0.06);
}
.agent-hero-ask {
  display: grid;
  place-items: center;
  justify-self: end;
  inline-size: 1.125rem;
  block-size: 1.125rem;
  border-radius: 999px;
  background: var(--ui-muted);
  color: var(--ui-primary);
}
.agent-hero-title {
  inline-size: 58%;
  block-size: 0.375rem;
  border-radius: 999px;
  background: var(--ui-border-strong, var(--ui-border));
}
.agent-hero-stats {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.375rem;
}
.agent-hero-stats > span {
  block-size: 1.25rem;
  border: 1px solid var(--ui-border);
  border-radius: calc(var(--ui-radius) - 2px);
}
.agent-hero-bars {
  display: grid;
  gap: 0.3rem;
}
.agent-hero-bars > span {
  block-size: 0.4375rem;
  border-radius: 999px;
  background: color-mix(in oklch, var(--ui-primary) 55%, transparent);
}
.agent-hero h1 {
  margin: 0.15rem 0 0.5rem;
}
.lede {
  margin: 0;
  max-inline-size: 34rem;
  color: var(--ui-text-muted);
  font-size: 1.0625rem;
}
.agent-setup {
  display: grid;
  /* A long code line scrolls in its block instead of widening the page. */
  grid-template-columns: minmax(0, 1fr);
  gap: 1rem;
  padding-inline-start: 1.25rem;
}
.agent-setup p {
  margin-block-end: 0.5rem;
}
.agent-why,
.agent-steps {
  display: grid;
  gap: 0.5rem;
  padding-inline-start: 1.25rem;
}
.agent-cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr));
  gap: 0.75rem;
  margin-block-end: 2rem;
}
.agent-card {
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
.agent-card-number {
  color: var(--ui-text-muted);
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
}
.agent-card > span:last-child {
  color: var(--ui-text-muted);
  font-size: 0.875rem;
}
@media (hover: hover) and (pointer: fine) {
  .agent-card:hover {
    border-color: var(--ui-border-strong, var(--ui-text-muted));
  }
}
@media (max-width: 850px) {
  .agent-hero {
    /* The phone page's own side padding. */
    margin-inline: -1.25rem;
    padding-inline: 1.25rem;
  }
}
@media (max-width: 640px) {
  .agent-hero {
    flex-direction: column;
    align-items: flex-start;
    gap: 1rem;
  }
}
</style>
