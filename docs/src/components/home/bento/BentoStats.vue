<template>
  <dl ref="root" class="stats">
    <div v-for="stat in list" :key="stat.key" class="stat">
      <dt>{{ t(`home.bento.${stat.key}`) }}</dt>
      <dd><AnimatedNumber :value="counting ? 0 : stat.value" /></dd>
    </div>
  </dl>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, shallowRef, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { AnimatedNumber } from 'vael-ui'
import { STATS } from './facts'

const { t } = useI18n()
const list = [
  { key: 'statComponents', value: STATS.components },
  { key: 'statComposables', value: STATS.composables },
  { key: 'statDirectives', value: STATS.directives },
  { key: 'statCharts', value: STATS.charts },
  { key: 'statBuilds', value: STATS.builds },
]

// The HTML has the real numbers. Below the fold they drop to 0 and count up once in view.
const el = useTemplateRef<HTMLElement>('root')
const counting = shallowRef(false)
let observer: IntersectionObserver | undefined
onMounted(() => {
  const node = el.value
  if (!node || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  if (node.getBoundingClientRect().top < window.innerHeight) return
  counting.value = true
  observer = new IntersectionObserver(
    ([entry]) => {
      if (!entry?.isIntersecting) return
      // A beat after the heading's words, so the eye reaches the numbers as they roll.
      setTimeout(() => (counting.value = false), 350)
      observer?.disconnect()
    },
    { threshold: 0.6 },
  )
  observer.observe(node)
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<style scoped>
.stats {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  margin: 0;
}

.stat {
  display: flex;
  flex-direction: column-reverse;
  gap: 0.25rem;
  padding-inline: 1.25rem;
  border-inline-start: 1px solid var(--ui-border);
}

.stat:first-child {
  border-inline-start: 0;
  padding-inline-start: 0;
}

.stat dd {
  margin: 0;
  font-size: clamp(1.875rem, 3.2vw, 2.5rem);
  font-weight: 600;
  letter-spacing: -0.035em;
  line-height: 1;
  font-variant-numeric: tabular-nums;
}

.stat dt {
  font-size: 0.8125rem;
  color: var(--ui-text-muted);
}

@media (max-width: 640px) {
  .stats {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    row-gap: 1.25rem;
  }
  .stat:nth-child(4) {
    border-inline-start: 0;
    padding-inline-start: 0;
  }
}
</style>
