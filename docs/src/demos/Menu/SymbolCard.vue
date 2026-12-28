<template>
  <div class="symbol-card">
    <header class="head">
      <component :is="kind === 'function' ? PhFunction : PhCube" class="icon" :data-kind="kind" />
      <span class="name">{{ name }}</span>
      <Tag size="sm" variant="muted">{{ kind }}</Tag>
    </header>
    <code class="signature">{{ signature }}</code>
    <p class="about">{{ about }}</p>
  </div>
</template>

<script setup lang="ts">
import { PhCube, PhFunction } from '@phosphor-icons/vue'
import { Tag } from 'vael-ui'

defineProps<{ name: string; kind: 'function' | 'variable'; signature: string; about: string }>()
</script>

<style scoped>
.symbol-card {
  display: grid;
  gap: 0.5rem;
  max-inline-size: 24rem;
}
.head {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.icon {
  font-size: 1rem;
  color: var(--ui-primary);
}
.icon[data-kind='variable'] {
  color: var(--ui-info, var(--ui-primary));
}
.name {
  font-family: var(--ui-font-mono, ui-monospace, monospace);
  font-weight: 600;
  font-size: 0.8125rem;
}
.signature {
  padding: 0.375rem 0.5rem;
  border-radius: calc(var(--ui-radius) - 4px);
  background: var(--ui-muted);
  font-family: var(--ui-font-mono, ui-monospace, monospace);
  font-size: 0.75rem;
  overflow-wrap: anywhere;
}
.about {
  margin: 0;
  font-size: 0.8125rem;
  color: var(--ui-text-muted);
}
</style>
