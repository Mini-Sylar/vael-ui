<template>
  <div class="select-demo">
    <Chart
      :chart="{ type: 'bar', data: week, x: 'day', y: ['suites', 'doubles'], stacked: true }"
      aria-label="Nights booked by weekday and room type"
      @select="picked = $event.row"
    />
    <Message v-if="picked" variant="info">
      {{ picked.day }}: {{ picked.suites }} suites and {{ picked.doubles }} doubles booked.
    </Message>
    <Message v-else>Click a column, or focus the chart and press Enter.</Message>
  </div>
</template>

<script setup lang="ts">
import { shallowRef } from 'vue'
import { Message } from 'vael-ui'
import { Chart } from 'vael-ui/chart'

const week = [
  { day: 'Mon', suites: 4, doubles: 7 },
  { day: 'Tue', suites: 3, doubles: 6 },
  { day: 'Wed', suites: 9, doubles: 8 },
  { day: 'Thu', suites: 6, doubles: 9 },
  { day: 'Fri', suites: 13, doubles: 12 },
  { day: 'Sat', suites: 11, doubles: 14 },
  { day: 'Sun', suites: 7, doubles: 10 },
]
const picked = shallowRef<(typeof week)[number]>()
</script>

<style scoped>
.select-demo {
  display: grid;
  gap: 0.75rem;
}
</style>
