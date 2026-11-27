<template>
  <div ref="body" data-testid="container" style="block-size: 200px; overflow-y: auto">
    <slot />
  </div>
</template>

<script setup lang="ts">
import { useTemplateRef } from 'vue'

// A child that hands its scroll element up through an exposed ref, as a card body does.
const body = useTemplateRef<HTMLElement>('body')
defineExpose({ body })
</script>
