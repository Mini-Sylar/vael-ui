<template>
  <Chart
    :chart="{ type: 'area', data: occupancy, x: 'date', y: 'percent', format: (v) => `${v}%` }"
    aria-label="Occupancy over the last 30 days, in percent"
  />
</template>

<script setup lang="ts">
import { Chart } from 'vael-ui/chart'

const percent = [
  62, 58, 64, 71, 83, 91, 88, 66, 61, 63, 69, 80, 94, 90, 70, 64, 60, 67, 75, 86, 95, 92, 72, 65,
  63, 70, 78, 89, 97, 93,
]
const occupancy = percent.map((p, i) => ({ date: new Date(Date.UTC(2026, 10, i + 1)), percent: p }))
</script>
