<template>
  <ul v-hover-indicator="{ itemSelector: '.row', scope: 'ul' }" class="list" aria-label="Folders">
    <li>
      <button type="button" class="row">Projects</button>
      <ul
        v-hover-indicator="{ itemSelector: '.row', scope: 'ul' }"
        class="list inner"
        aria-label="Projects"
      >
        <li v-for="name in nested" :key="name">
          <button type="button" class="row">{{ name }}</button>
        </li>
      </ul>
    </li>
    <li>
      <button type="button" class="row">Archive</button>
    </li>
  </ul>
</template>

<script setup lang="ts">
import { vHoverIndicator } from 'vael-ui'

const nested = ['Atlas', 'Orbit', 'Pulse']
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
.inner {
  margin: 0.25rem 0 0.25rem 0.75rem;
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
