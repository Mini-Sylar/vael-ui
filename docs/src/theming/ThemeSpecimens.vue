<template>
  <div class="specimens">
    <article v-for="{ name, specimen } in tiles" :key="name" class="tile">
      <h3 class="tile-name">
        <RouterLink :to="{ name: 'component', params: { name } }">{{ name }}</RouterLink>
      </h3>
      <div class="tile-body">
        <component :is="specimen" />
      </div>
    </article>
  </div>
</template>

<script setup lang="ts">
import { markRaw, shallowRef, watch } from 'vue'
import type { Component } from 'vue'
import { RouterLink } from 'vue-router'
import { loadSpecimen } from '../anatomyOf'
import { categories } from '../taxonomy'

// Every component of one category, each as its anatomy specimen: all its parts, panels open.
const props = defineProps<{ category: string }>()

// Shown once all have loaded, so open panels are placed against the final layout.
const tiles = shallowRef<{ name: string; specimen: Component }[]>([])
watch(
  () => props.category,
  async (category) => {
    const names = categories.find((entry) => entry.key === category)?.components ?? []
    const loaded = await Promise.all(
      names.map(async (name) => ({ name, specimen: await loadSpecimen(name) })),
    )
    if (category !== props.category) return
    tiles.value = loaded.flatMap(({ name, specimen }) =>
      specimen ? [{ name, specimen: markRaw(specimen) }] : [],
    )
  },
  { immediate: true },
)
</script>

<style scoped>
.specimens {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 26rem), 1fr));
  gap: 2.5rem 2rem;
  align-items: start;
  padding: 1.75rem;
  color: var(--ui-text);
}
.tile {
  display: grid;
  gap: 0.875rem;
  min-inline-size: 0;
}
.tile-name {
  justify-self: start;
  margin: 0;
  font-size: 0.8125rem;
  font-weight: 600;
  letter-spacing: 0.01em;
}
.tile-name a {
  color: var(--ui-text-muted);
  text-decoration: none;
}
/* Muted text that doesn't read on the theme's background sits on its surface (the gallery says). */
:global([data-captions='raised'] .tile-name a) {
  display: block;
  padding: 0.125rem 0.5rem;
  margin-inline-start: -0.5rem;
  border-radius: calc(var(--ui-radius) - 2px);
  background: var(--ui-surface);
}
@media (hover: hover) and (pointer: fine) {
  .tile-name a:hover {
    color: var(--ui-text);
  }
}
.tile-body {
  min-inline-size: 0;
}
</style>
