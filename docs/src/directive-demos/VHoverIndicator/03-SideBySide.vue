<template>
  <div
    v-hover-indicator="{ itemSelector: '.row', orientation: 'horizontal' }"
    class="list bar"
    role="toolbar"
    aria-label="View"
  >
    <button v-for="view in views" :key="view" type="button" class="row">{{ view }}</button>
  </div>
</template>

<script setup lang="ts">
import { vHoverIndicator } from 'vael-ui'

const views = ['Day', 'Week', 'Month', 'Year']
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
.bar {
  grid-auto-flow: column;
  grid-auto-columns: 1fr;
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
  text-align: center;
  cursor: pointer;
}
</style>
