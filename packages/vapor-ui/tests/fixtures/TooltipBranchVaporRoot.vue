<template>
  <p class="line">
    <template v-for="(part, i) in parts" :key="i">
      <span v-if="part.person" v-tooltip="part.person.role" class="mention">{{ part.text }}</span>
      <template v-else>{{ part.text }}</template>
    </template>
  </p>
</template>

<script setup lang="ts" vapor>
import { computed, shallowRef } from 'vue'
import { vTooltip } from 'vael-ui/vapor'

const people: Record<string, { role: string }> = { grace: { role: 'Engineering' } }
const text = shallowRef('Thanks @grace, hi')
const parts = computed(() =>
  text.value.split(/(@\w+)/).map((t) => ({ text: t, person: people[t.slice(1)] })),
)
defineExpose({ text })
</script>
