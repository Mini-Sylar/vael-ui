<template>
  <Chart
    :chart="{ type: 'heatmap', data: checkIns, x: 'day', y: 'hour', value: 'guests' }"
    aria-label="Hotel check-ins by weekday and hour"
  />
</template>

<script setup lang="ts">
import { Chart } from 'vael-ui/chart'

const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const hours = ['8am', '11am', '2pm', '5pm', '8pm', '11pm']
// Check-ins peak on Friday and Saturday afternoons.
const busy = [
  [2, 3, 9, 12, 7, 2],
  [2, 4, 8, 11, 6, 1],
  [3, 4, 10, 13, 8, 2],
  [3, 5, 12, 16, 10, 3],
  [4, 7, 18, 26, 19, 6],
  [6, 11, 24, 22, 14, 5],
  [5, 8, 13, 9, 4, 1],
]
const checkIns = days.flatMap((day, d) =>
  hours.map((hour, h) => ({ day, hour, guests: busy[d]![h]! })),
)
</script>
