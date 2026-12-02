<template>
  <div class="not-found">
    <div class="not-found-content">
      <!-- Decorative: the title below says it. The 0 came loose: drag or throw it, it springs home. -->
      <p class="not-found-code" aria-hidden="true">
        <span v-animate:lost.rise.stagger class="digit">4</span>
        <span
          ref="zero"
          v-animate:lost.rise.stagger="{
            animate: { rotate: () => mapRange(drag.x.value, [-240, 240], [-28, 28]) },
          }"
          class="digit digit--loose"
          :data-dragging="drag.isDragging.value || undefined"
          >0</span
        >
        <span v-animate:lost.rise.stagger class="digit">4</span>
      </p>
      <h1 v-animate:lost.rise.stagger class="not-found-title">{{ t('notFound.title') }}</h1>
      <p v-animate:lost.rise.stagger class="not-found-body">{{ t('notFound.body') }}</p>
      <p v-if="suggestions.length" v-animate:lost.rise.stagger class="not-found-suggestions">
        {{ t('notFound.didYouMean') }}
        <template v-for="(entry, index) in suggestions" :key="entry.value">
          <RouterLink :to="routeFor(entry.value)" class="suggestion-link">{{
            entry.label
          }}</RouterLink
          ><template v-if="index < suggestions.length - 1">, </template>
        </template>
      </p>
      <div v-animate:lost.rise.stagger class="not-found-actions">
        <RouterLink to="/" class="cta-link">
          <Button>{{ t('notFound.home') }}</Button>
        </RouterLink>
        <RouterLink to="/docs/getting-started/" class="cta-link">
          <Button variant="outline">{{ t('nav.gettingStarted') }}</Button>
        </RouterLink>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { useHead } from '@unhead/vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { Button, useDrag } from 'vael-ui'
import { mapRange, vAnimate } from 'vael-ui/motion'
import { allComponents } from '../taxonomy'
import { allComposables } from '../composablesTaxonomy'
import { DIRECTIVES } from '../directivesTaxonomy'
import { directivesContent } from '../directivesContent'
import { composableValue, directiveValue, routeFor } from '../docsNav'
import { search, type SearchEntry } from '../search/fuzzy'

const { t } = useI18n()
const route = useRoute()

// Always goes home, with a little give since it was thrown.
const zero = useTemplateRef<HTMLElement>('zero')
const drag = useDrag({ el: zero, spring: { damping: 0.6, response: 0.4 }, onRelease: () => null })

const entries: (SearchEntry & { value: string })[] = [
  ...allComponents.map((name) => ({ label: name, value: name })),
  ...allComposables.map((name) => ({ label: name, value: composableValue(name) })),
  // The sidebar's label (v-tooltip), so the suggestion reads like the page it opens.
  ...DIRECTIVES.map((name) => ({
    label: directivesContent[name]?.label ?? name,
    value: directiveValue(name),
  })),
]

// The last path segment is usually a mistyped page name, so offer the closest real ones.
const suggestions = computed(() => {
  const slug = route.path.split('/').filter(Boolean).at(-1) ?? ''
  let query = slug
  try {
    query = decodeURIComponent(slug)
  } catch {
    // A malformed escape is still worth matching as typed.
  }
  query = query.replace(/[-_]+/g, ' ').trim()
  return query ? search(query, entries, 3) : []
})

useHead({
  title: () => t('notFound.title'),
  meta: [{ name: 'robots', content: 'noindex' }],
})
</script>

<style scoped>
.not-found {
  position: relative;
  min-height: calc(100vh - var(--docs-header-height));
  display: flex;
  align-items: center;
  justify-content: center;
}

.not-found-content {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
  text-align: center;
  padding: 2rem;
}

.not-found-code {
  display: flex;
  margin: 0 0 0.5rem;
  font-size: clamp(5.5rem, 22vw, 11rem);
  font-weight: 700;
  letter-spacing: -0.04em;
  line-height: 0.9;
  font-variant-numeric: tabular-nums;
  color: var(--ui-text-muted);
  user-select: none;
}

.digit {
  display: inline-block;
}

.digit--loose {
  color: var(--docs-accent-ink, var(--ui-primary));
  cursor: grab;
  touch-action: none;
}

.digit--loose[data-dragging] {
  cursor: grabbing;
}

.not-found-title {
  margin: 0;
  font-size: 1.5rem;
  font-weight: 600;
  letter-spacing: -0.01em;
}

.not-found-body {
  margin: 0;
  color: var(--ui-text-muted);
  max-inline-size: 26rem;
}

.not-found-suggestions {
  margin: 0;
  color: var(--ui-text-muted);
  max-inline-size: 26rem;
}

.suggestion-link {
  color: var(--ui-text);
  text-decoration: underline;
  text-decoration-color: var(--ui-text-muted);
  text-underline-offset: 3px;
}

.not-found-actions {
  display: flex;
  gap: 0.75rem;
  margin-block-start: 1rem;
}

.cta-link {
  text-decoration: none;
}
</style>
