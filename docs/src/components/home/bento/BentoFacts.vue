<template>
  <ul class="facts">
    <li v-for="fact in FACTS" :key="fact.key">
      <RouterLink :to="fact.to" class="fact">
        <component :is="fact.icon" :size="18" class="fact-icon" aria-hidden="true" />
        <strong>{{ t(`home.bento.${fact.key}Title`) }}</strong>
        <span>{{ t(`home.bento.${fact.key}Body`) }}</span>
      </RouterLink>
    </li>
  </ul>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { PhGlobe, PhHardDrives, PhPersonSimpleCircle, PhTextbox, PhWind } from '@phosphor-icons/vue'

const { t } = useI18n()
const FACTS = [
  { key: 'ssr', icon: PhHardDrives, to: '/docs/guides/nuxt/' },
  { key: 'i18n', icon: PhGlobe, to: '/docs/guides/i18n-keys/' },
  { key: 'forms', icon: PhTextbox, to: '/forms/' },
  { key: 'a11y', icon: PhPersonSimpleCircle, to: '/components/Select/' },
  { key: 'tailwind', icon: PhWind, to: '/docs/guides/tailwind/' },
]
</script>

<style scoped>
.facts {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  margin: 0;
  padding: 0;
  list-style: none;
}

.fact {
  display: grid;
  gap: 0.25rem;
  block-size: 100%;
  padding: 1.25rem;
  color: inherit;
  text-decoration: none;
  border-inline-start: 1px solid var(--ui-border);
  transition: background-color var(--ui-duration-press) var(--ui-ease-out);
}

li:first-child .fact {
  border-inline-start: 0;
}

@media (hover: hover) and (pointer: fine) {
  .fact:hover {
    background: color-mix(in oklch, var(--ui-text) 3%, transparent);
  }
}

.fact:focus-visible {
  outline: 2px solid var(--ui-text);
  outline-offset: -2px;
}

.fact-icon {
  margin-block-end: 0.35rem;
  color: var(--docs-accent, var(--ui-text));
}

.fact strong {
  font-size: 0.875rem;
  font-weight: 600;
}

.fact span {
  font-size: 0.8125rem;
  line-height: 1.45;
  color: var(--ui-text-muted);
  text-wrap: pretty;
}

@media (max-width: 900px) {
  .facts {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .fact {
    border-inline-start: 0;
    border-block-start: 1px solid var(--ui-border);
  }
}
</style>
