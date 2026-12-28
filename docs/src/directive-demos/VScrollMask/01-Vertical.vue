<template>
  <div v-scroll-mask class="box" tabindex="0" role="region" aria-label="Scrolling content">
    <p v-for="n in 12" :key="n">Line {{ n }} of a tall block of content.</p>
  </div>
</template>

<script setup lang="ts">
import { vScrollMask } from 'vael-ui'
</script>

<style scoped>
.box {
  max-inline-size: 22rem;
  max-block-size: 8rem;
  overflow-y: auto;
  padding: 0.75rem 1rem;
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-radius);
  font-size: 0.875rem;
}
.box p {
  margin: 0.375rem 0;
}
</style>
