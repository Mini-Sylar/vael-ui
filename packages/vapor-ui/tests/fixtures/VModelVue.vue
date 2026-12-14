<template>
  <span class="value">{{ value }}</span>
</template>

<script setup lang="ts" vapor>
const value = defineModel<string>({ default: 'start' })
defineProps<{ title?: string }>()
defineExpose({ set: (v: string) => (value.value = v), get: () => value.value })
</script>
