<template>
  <Chart
    :chart="{
      type: 'bar',
      data: week,
      x: 'day',
      y: ['suites', 'doubles', 'singles'],
      stacked: true,
    }"
    aria-label="Nights booked by weekday and room type"
  />
</template>

<script setup lang="ts">
import { Chart } from 'vael-ui/chart'

const week = [
  { day: 'Mon', suites: 4, doubles: 7, singles: 3 },
  { day: 'Tue', suites: 3, doubles: 6, singles: 2 },
  { day: 'Wed', suites: 5, doubles: 8, singles: 3 },
  { day: 'Thu', suites: 6, doubles: 9, singles: 4 },
  { day: 'Fri', suites: 9, doubles: 12, singles: 6 },
  { day: 'Sat', suites: 11, doubles: 14, singles: 6 },
  { day: 'Sun', suites: 7, doubles: 10, singles: 5 },
]
</script>
