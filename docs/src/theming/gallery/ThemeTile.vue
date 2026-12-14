<template>
  <div class="tile" :class="{ on: selected }" @click="$emit('select')">
    <ConfigProvider :theme="theme">
      <!-- A live look at the theme; the button below is the one control. -->
      <div class="shot" inert aria-hidden="true">
        <Button size="sm">Book</Button>
        <div class="row">
          <Switch :model-value="true" aria-label="Preview" />
          <Tag variant="primary">New</Tag>
        </div>
      </div>
    </ConfigProvider>
    <Button
      variant="ghost"
      size="sm"
      block
      :ui="{ root: 'pick' }"
      :aria-current="selected ? 'true' : undefined"
    >
      {{ name }}
    </Button>
  </div>
</template>

<script setup lang="ts">
import { Button, ConfigProvider, Switch, Tag } from 'vael-ui'
import type { UiTheme } from 'vael-ui'

defineProps<{ theme: UiTheme; name: string; selected: boolean }>()
defineEmits<{ select: [] }>()
</script>

<style scoped>
.tile {
  position: relative;
  display: grid;
  gap: 0.375rem;
  padding: 0.375rem;
  border-radius: 1rem;
  background: var(--ui-surface);
  box-shadow: 0 0 0 1px color-mix(in oklch, currentColor 10%, transparent);
  transition:
    box-shadow 150ms cubic-bezier(0.23, 1, 0.32, 1),
    scale 150ms cubic-bezier(0.23, 1, 0.32, 1);
}
.tile.on {
  box-shadow: 0 0 0 2px var(--ui-primary);
}
/* The whole tile selects; the name is its keyboard stop. */
.tile {
  cursor: pointer;
}
.tile :deep(.pick) {
  justify-content: center;
  font-weight: 500;
}
.shot {
  display: grid;
  gap: 0.625rem;
  justify-items: start;
  padding: 0.75rem;
  /* Concentric: the tile's radius minus its padding. */
  border-radius: 0.625rem;
  background: var(--ui-background, transparent);
  color: var(--ui-text);
  pointer-events: none;
}
.row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
@media (prefers-reduced-motion: no-preference) {
  .tile:active {
    scale: 0.96;
  }
}
@media (hover: hover) and (pointer: fine) {
  .tile:not(.on):hover {
    box-shadow: 0 0 0 1px color-mix(in oklch, currentColor 28%, transparent);
  }
}
</style>
