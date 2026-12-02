<template>
  <Tour v-bind="$attrs" :steps="steps" />
</template>

<script setup lang="ts">
// Loaded only once a tour first opens: App.vue keeps it out of the shell's first paint.
import { Tour } from 'vael-ui'
import type { TourStep } from 'vael-ui'

defineProps<{ steps: readonly TourStep[] }>()
</script>
