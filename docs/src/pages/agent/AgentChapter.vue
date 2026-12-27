<template>
  <GuideLayout v-if="chapter" :links="tocLinks">
    <p class="fc-eyebrow">{{ t('agentDocs.chapters.eyebrow', { n: number, total }) }}</p>
    <h1>{{ t(`agentDocs.chapters.${chapter.id}.title`) }}</h1>
    <p class="fc-lede" v-html="t(`agentDocs.chapters.${chapter.id}.intro`)" />

    <section v-for="section in chapter.sections" :key="section.id" class="fc-section">
      <h2 :id="section.id">
        {{ t(`agentDocs.chapters.${chapter.id}.${section.id}.title`) }}
      </h2>
      <p v-html="t(`agentDocs.chapters.${chapter.id}.${section.id}.body`)" />
      <ul v-if="items(section.id).length" class="fc-list">
        <li v-for="(item, i) in items(section.id)" :key="i" v-html="item" />
      </ul>
      <CodeBlock v-if="section.code" :lang="langOf(section.code)" :code="section.code" />
      <AgentDemo v-if="section.demo" :id="section.demo" />
    </section>
  </GuideLayout>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useHead } from '@unhead/vue'
import { usePageDescription } from '../../composables/usePageDescription'
import { useI18n } from 'vue-i18n'
import GuideLayout from '../../components/GuideLayout.vue'
import AgentDemo from '../../components/AgentDemo.vue'
import CodeBlock from '../../components/CodeBlock.vue'
import { AGENT_CHAPTERS } from '../../agentChapters'

const { t, tm, rt } = useI18n()
const route = useRoute()
const chapter = computed(() => AGENT_CHAPTERS.find((c) => c.routeName === route.name))
const number = computed(() => AGENT_CHAPTERS.indexOf(chapter.value!) + 1)
const total = AGENT_CHAPTERS.length
useHead({
  title: () =>
    chapter.value
      ? `${t(`agentDocs.chapters.${chapter.value.id}.title`)} · ${t('agentDocs.title')}`
      : '',
})
usePageDescription(() => chapter.value && t(`agentDocs.chapters.${chapter.value.id}.intro`))

const langOf = (code: string) =>
  code.startsWith('pnpm ') ? 'bash' : code.trimStart().startsWith('<') ? 'vue' : 'typescript'

// A section may carry a short list (`items`).
const items = (sectionId: string): string[] => {
  const raw = tm(`agentDocs.chapters.${chapter.value!.id}.${sectionId}.items`) as unknown
  return Array.isArray(raw) ? raw.map((item) => rt(item)) : []
}

const tocLinks = computed(() =>
  (chapter.value?.sections ?? []).map((section) => ({
    id: section.id,
    label: t(`agentDocs.chapters.${chapter.value!.id}.${section.id}.title`),
  })),
)
</script>

<style scoped>
.fc-eyebrow {
  margin: 0 0 0.25rem;
  color: var(--ui-text-muted);
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}
.fc-lede {
  max-inline-size: 38rem;
  color: var(--ui-text-muted);
  font-size: 1.0625rem;
}
.fc-section {
  margin-block-start: 2.5rem;
}
.fc-list {
  display: grid;
  gap: 0.35rem;
  margin-block-end: 1.25rem;
  padding-inline-start: 1.25rem;
}
</style>
