<template>
  <div class="pair">
    <ul
      v-hover-indicator="{ itemSelector: '.row', group: 'sidebar' }"
      class="list"
      aria-label="Inbox"
    >
      <li v-for="name in inbox" :key="name">
        <button type="button" class="row">{{ name }}</button>
      </li>
    </ul>
    <ul
      v-hover-indicator="{ itemSelector: '.row', group: 'sidebar' }"
      class="list"
      aria-label="Labels"
    >
      <li v-for="name in labels" :key="name">
        <button type="button" class="row">{{ name }}</button>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { vHoverIndicator } from 'vael-ui'

const inbox = ['Primary', 'Social', 'Updates']
const labels = ['Work', 'Travel', 'Receipts']
</script>

<style scoped>
.pair {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.5rem;
}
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
