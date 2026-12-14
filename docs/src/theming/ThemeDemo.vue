<template>
  <figure class="theme-demo">
    <CodeBlock v-if="!previewOnly" lang="typescript" :code="exampleSource(name)" />
    <ConfigProvider :theme="exampleTheme(name)">
      <ThemePreview class="theme-demo-preview" />
    </ConfigProvider>
  </figure>
</template>

<script setup lang="ts">
import { ConfigProvider } from 'vael-ui'
import CodeBlock from '../components/CodeBlock.vue'
import ThemePreview from './ThemePreview.vue'
import { exampleSource, exampleTheme } from './examples'

// A theme from ./examples, shown as its source and as a live preview under it.
defineProps<{ name: string; previewOnly?: boolean }>()
</script>

<style scoped>
.theme-demo {
  display: grid;
  gap: 0.75rem;
  margin: 1rem 0 1.5rem;
}
.theme-demo :deep(.code-block) {
  margin: 0;
}
.theme-demo-preview {
  border: 1px solid color-mix(in oklch, currentColor 14%, transparent);
  border-radius: var(--docs-radius, 0.75rem);
  overflow: clip;
}
</style>
