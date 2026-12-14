<template>
  <div class="outside" data-testid="outside" />
  <ConfigProvider :theme="theme">
    <div class="swatch" data-testid="swatch" />
    <div class="probe" data-testid="probe" />
  </ConfigProvider>
</template>

<script setup lang="ts">
import ConfigProvider from '../../src/components/ConfigProvider/ConfigProvider.vue'
import type { UiTheme } from '../../src/theme'

defineProps<{ theme: UiTheme }>()
</script>

<style>
.swatch {
  background: var(--ui-surface);
  color: var(--ui-text);
  border-color: var(--ui-border);
  outline-color: var(--ui-muted-hover);
}
</style>
