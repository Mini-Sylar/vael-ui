<template>
  <nav
    ref="list"
    class="cd drum"
    :style="{ '--cd-cols': columns }"
    :aria-label="t('home.bento.componentsTitle')"
  >
    <Button
      v-for="name in COMPONENT_NAMES"
      :key="name"
      :as="RouterLink"
      v-bind="{ to: `/components/${name}/` }"
      variant="ghost"
      size="sm"
      :motion="false"
      class="cd-row drum-row"
    >
      {{ name }}
    </Button>
  </nav>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { useTemplateRef } from 'vue'
import { Button } from 'vael-ui'
import { COMPONENT_NAMES } from './facts'
import { useAutoScroll } from './useAutoScroll'
import './drum.css'

withDefaults(defineProps<{ columns?: number }>(), { columns: 3 })
const { t } = useI18n()
const list = useTemplateRef<HTMLElement>('list')
useAutoScroll(list)
</script>

<style scoped>
.cd {
  position: relative;
  isolation: isolate;
  display: grid;
  grid-template-columns: repeat(var(--cd-cols), minmax(0, 1fr));
  gap: 0 0.25rem;
  block-size: var(--cd-height, 15rem);
}

.cd-row {
  --ui-button-bg: transparent;
  justify-content: flex-start;
  font-family: 'Geist Mono Variable', ui-monospace, 'SF Mono', Menlo, monospace;
  font-size: 0.75rem;
  font-weight: 400;
  color: var(--ui-text-muted);
}

.cd-row:hover,
.cd-row:focus-visible {
  --ui-button-bg: transparent;
  color: var(--ui-text);
}

@media (max-width: 640px) {
  .cd {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
