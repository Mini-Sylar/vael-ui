<template>
  <section class="demo">
    <h3>Hours you're free</h3>
    <p class="note">
      Press an hour and drag across the others: each takes the state the first is switching to, and
      going back puts them back. A click is still one toggle, and Tab, Space and Enter work as on
      any button. {{ free.length }} hours free.
    </p>
    <div ref="hours" class="hours" role="group" aria-label="Hours you're free">
      <Button
        v-for="hour in hours"
        :key="hour"
        :data-hour="hour"
        size="sm"
        variant="outline"
        :pressed="free.includes(hour)"
        @update:pressed="(on: boolean) => set(hour, on)"
      >
        {{ hour }}:00
      </Button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { shallowRef, useTemplateRef } from 'vue'
import { Button, useDragToggle } from 'vael-ui'

const hours = Array.from({ length: 12 }, (_, i) => i + 8)
const free = shallowRef<number[]>([10, 11])
const set = (hour: number, on: boolean) =>
  (free.value = on ? [...free.value, hour] : free.value.filter((h) => h !== hour))

useDragToggle({
  el: useTemplateRef<HTMLElement>('hours'),
  items: '.ui-button',
  getKey: (el) => Number((el as HTMLElement).dataset.hour),
  selected: free,
})
</script>

<style scoped>
.hours {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(5rem, 1fr));
  gap: 0.375rem;
  user-select: none;
}
</style>
