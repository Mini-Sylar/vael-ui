<template>
  <a :href="to" @click="navigate"><slot /></a>
</template>

<script setup lang="ts" vapor>
// Like a router's Vapor link: a real href, and it navigates in its own click handler.
const props = defineProps<{ to: string }>()
const emit = defineEmits<{ navigate: [to: string] }>()
function navigate(event: MouseEvent) {
  if (event.defaultPrevented) return
  event.preventDefault()
  emit('navigate', props.to)
}
</script>
