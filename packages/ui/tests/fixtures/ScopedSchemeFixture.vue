<template>
  <div class="swatch" data-testid="outside" />
  <ConfigProvider :theme="theme" :color-scheme="scheme">
    <div class="swatch" data-testid="swatch" />
    <Button data-testid="button">Save</Button>
    <Popover :open="open" aria-label="Details">
      <template #trigger="{ setTriggerEl }">
        <span :ref="(el) => setTriggerEl(el as HTMLElement)">anchor</span>
      </template>
      <div class="swatch" data-testid="panel" />
    </Popover>
    <ConfigProvider :color-scheme="inner">
      <div class="swatch" data-testid="inner" />
    </ConfigProvider>
  </ConfigProvider>
</template>

<script setup lang="ts">
import ConfigProvider from '../../src/components/ConfigProvider/ConfigProvider.vue'
import Button from '../../src/components/Button/Button.vue'
import Popover from '../../src/components/Popover/Popover.vue'
import type { UiTheme } from '../../src/theme'

defineProps<{
  theme?: UiTheme
  scheme?: 'light' | 'dark'
  inner?: 'light' | 'dark'
  open?: boolean
}>()
</script>

<style>
.swatch {
  background: var(--ui-surface);
  color: var(--ui-text);
}
</style>
