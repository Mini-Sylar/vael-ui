<template>
  <Chart
    :chart="{ type: 'rose', data: wind, name: 'from', value: 'hours' }"
    aria-label="Hours of wind by direction in March"
  />
</template>

<script setup lang="ts">
import { Chart } from 'vael-ui/chart'

const wind = [
  { from: 'N', hours: 62 },
  { from: 'NE', hours: 38 },
  { from: 'E', hours: 24 },
  { from: 'SE', hours: 41 },
  { from: 'S', hours: 96 },
  { from: 'SW', hours: 188 },
  { from: 'W', hours: 154 },
  { from: 'NW', hours: 97 },
]
</script>
