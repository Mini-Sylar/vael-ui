<template>
  <!-- `.x` fades the sides of a box that scrolls across. -->
  <div v-scroll-mask.x class="row" tabindex="0" role="region" aria-label="Scrolling tags">
    <span v-for="tag in tags" :key="tag" class="tag">{{ tag }}</span>
  </div>
</template>

<script setup lang="ts">
import { vScrollMask } from 'vael-ui'

const tags = ['Design', 'Engineering', 'Product', 'Support', 'Finance', 'Legal', 'People', 'Sales']
</script>

<style scoped>
.row {
  display: flex;
  max-inline-size: 22rem;
  gap: 0.5rem;
  overflow-x: auto;
  padding: 0.5rem 0.25rem;
  scrollbar-width: none;
}
.tag {
  flex: none;
  padding: 0.25rem 0.75rem;
  border: 1px solid var(--ui-border);
  border-radius: 999px;
  font-size: 0.8125rem;
}
</style>
