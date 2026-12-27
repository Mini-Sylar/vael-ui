<template>
  <ul v-hover-indicator="'.row'" class="list" aria-label="Recent files">
    <li v-for="file in files" :key="file">
      <button type="button" class="row">{{ file }}</button>
    </li>
  </ul>
</template>

<script setup lang="ts">
import { vHoverIndicator } from 'vael-ui'

const files = ['Roadmap.md', 'Pricing.xlsx', 'Launch plan.pdf', 'Notes.txt']
</script>

<style scoped>
.list {
  display: grid;
  gap: 2px;
  margin: 0;
  padding: 0.25rem;
  list-style: none;
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-radius);
}
.row {
  inline-size: 100%;
  padding: 0.5rem 0.625rem;
  border: 0;
  border-radius: calc(var(--ui-radius) - 4px);
  background: transparent;
  color: var(--ui-text);
  font: inherit;
  font-size: 0.875rem;
  text-align: start;
  cursor: pointer;
}
</style>
