<template>
  <ul v-hover-indicator="{ itemSelector: '.row', class: 'accent' }" class="list" aria-label="Plans">
    <li v-for="plan in plans" :key="plan">
      <button type="button" class="row">{{ plan }}</button>
    </li>
  </ul>
</template>

<script setup lang="ts">
import { vHoverIndicator } from 'vael-ui'

const plans = ['Free', 'Team', 'Business']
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
.list :deep(.accent) {
  background: color-mix(in oklch, var(--ui-primary) 16%, transparent);
  border-radius: 999px;
}
</style>
