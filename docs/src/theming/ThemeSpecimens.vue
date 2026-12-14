<template>
  <div class="specimens" :data-cells="editable ? '' : undefined">
    <article
      v-for="{ name, specimen } in tiles"
      :key="name"
      class="tile"
      :data-wide="WIDE.has(name) ? '' : undefined"
    >
      <h3 class="tile-name">
        <!-- Builder chrome inside the theme: a plain button, so the theme doesn't restyle it. -->
        <button
          v-if="editable?.(name)"
          type="button"
          class="tile-edit"
          :aria-label="t('theming.builder.editComponent', { name })"
          @click="emit('pick', name)"
        >
          {{ name }}
          <PhPencilSimple :size="12" aria-hidden="true" class="tile-edit-icon" />
        </button>
        <span v-else-if="editable">{{ name }}</span>
        <RouterLink v-else :to="{ name: 'component', params: { name } }">{{ name }}</RouterLink>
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
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { PhPencilSimple } from '@phosphor-icons/vue'
import { loadSpecimen } from '../anatomyOf'
import { categories } from '../taxonomy'

// Every component of one category, each as its anatomy specimen: all its parts, panels open.
// With `editable` (the theme builder), they sit in cells and each name opens it for editing.
const props = defineProps<{ category: string; editable?: (name: string) => boolean }>()
const emit = defineEmits<{ pick: [name: string] }>()
const { t } = useI18n()

// Specimens that need the row: wide tables, boards and planners.
const WIDE = new Set(['DataTable', 'Calendar', 'Sortable', 'Tour', 'Chart', 'Splitter', 'Timeline'])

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

/* Cells: hairlines in the theme's own border colour, every row the height of its tallest. Each cell
   draws its end and bottom edge; the last column's end edge falls just outside and is cut. */
.specimens[data-cells] {
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 24rem), 1fr));
  gap: 0;
  align-items: stretch;
  margin-inline-end: -1px;
  padding: 0;
}
.specimens[data-cells] .tile {
  grid-template-rows: auto 1fr;
  align-content: start;
  gap: 1.25rem;
  padding: 1.25rem 1.5rem 2rem;
  border-inline-end: 1px solid var(--ui-border);
  border-block-end: 1px solid var(--ui-border);
}
/* One axis for every specimen, whatever its own layout. */
.specimens[data-cells] .tile-body {
  display: grid;
  justify-items: center;
}
.specimens[data-cells] .tile-body > :deep(*) {
  max-inline-size: 100%;
}
.specimens[data-cells] .tile[data-wide] {
  grid-column: 1 / -1;
}
.specimens[data-cells] .tile-name {
  color: var(--ui-text-muted);
  font-size: 0.75rem;
  font-weight: 500;
}
.tile-edit {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  margin: -0.25rem -0.5rem;
  padding: 0.25rem 0.5rem;
  border: 0;
  border-radius: 6px;
  background: none;
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.tile-edit-icon {
  opacity: 0;
}
.tile-edit:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: 1px;
}
.tile-edit:focus-visible .tile-edit-icon {
  opacity: 1;
}
@media (hover: hover) and (pointer: fine) {
  .tile-edit:hover {
    background: color-mix(in oklch, var(--ui-text) 6%, transparent);
    color: var(--ui-text);
  }
  .tile:hover .tile-edit-icon {
    opacity: 1;
  }
}
</style>
