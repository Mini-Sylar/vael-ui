<template>
  <Chart
    :chart="{ type: 'bar', data: week, x: 'day', y: 'nights' }"
    aria-label="Nights booked by weekday"
  />
</template>

<script setup lang="ts">
import { Chart } from 'vael-ui/chart'

const week = [
  { day: 'Mon', nights: 14 },
  { day: 'Tue', nights: 11 },
  { day: 'Wed', nights: 16 },
  { day: 'Thu', nights: 19 },
  { day: 'Fri', nights: 27 },
  { day: 'Sat', nights: 31 },
  { day: 'Sun', nights: 22 },
]
</script>
