<template>
  <ul class="files" aria-label="Files">
    <li v-for="file in files" :key="file">
      <span v-truncate.middle class="name">{{ file }}</span>
    </li>
  </ul>
</template>

<script setup lang="ts">
import { vTruncate } from 'vael-ui'

const files = [
  'quarterly-report-final-v2.pdf',
  'quarterly-report-final-v3.pdf',
  'brand-guidelines-2026-draft.fig',
  'customer-interviews-march.mp4',
]
</script>

<style scoped>
.files {
  display: grid;
  /* A grid track grows to its content unless told otherwise, and then nothing overflows. */
  grid-template-columns: minmax(0, 1fr);
  gap: 2px;
  margin: 0;
  padding: 0.25rem;
  list-style: none;
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-radius);
}
.files li {
  padding: 0.375rem 0.5rem;
  font-size: 0.875rem;
}
.name {
  display: block;
}
</style>
