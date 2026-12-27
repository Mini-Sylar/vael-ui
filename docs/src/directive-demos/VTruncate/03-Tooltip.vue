<template>
  <nav class="tasks" aria-label="Tasks">
    <Button
      v-for="task in tasks"
      :key="task"
      v-truncate.tooltip
      block
      variant="ghost"
      :motion="false"
      class="task"
    >
      {{ task }}
    </Button>
  </nav>
</template>

<script setup lang="ts">
import { Button, vTruncate } from 'vael-ui'

const tasks = [
  'Review the onboarding emails with Sam Taylor before Friday',
  'Fix login',
  'Move the billing settings into their own page and update every link to them',
]
</script>

<style scoped>
.tasks {
  display: grid;
  /* A grid track grows to its content unless told otherwise, and then nothing overflows. */
  grid-template-columns: minmax(0, 1fr);
  gap: 2px;
  padding: 0.25rem;
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-radius);
}
.task {
  justify-content: start;
}
</style>
