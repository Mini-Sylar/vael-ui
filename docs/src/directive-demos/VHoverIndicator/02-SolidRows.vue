<template>
  <!-- Rows with a solid background: the highlight is a tint drawn over them. -->
  <ul v-hover-indicator.over="'.card'" class="list" aria-label="Pinned">
    <li v-for="file in pinned" :key="file">
      <button type="button" class="card">{{ file }}</button>
    </li>
  </ul>
</template>

<script setup lang="ts">
import { vHoverIndicator } from 'vael-ui'

const pinned = ['Team handbook', 'Brand guide', 'Q3 review']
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
.card {
  inline-size: 100%;
  padding: 0.5rem 0.625rem;
  border: 0;
  border-radius: calc(var(--ui-radius) - 4px);
  background: var(--ui-muted);
  color: var(--ui-text);
  font: inherit;
  font-size: 0.875rem;
  text-align: start;
  cursor: pointer;
}
</style>
