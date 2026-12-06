<template>
  <Chart
    :chart="{ type: 'ridgeline', data: days, value: 'high', by: 'month', format: (v) => `${v}°` }"
    :height="320"
    aria-label="Daily high temperature by month"
  />
</template>

<script setup lang="ts">
import { Chart } from 'vael-ui/chart'

// A year of daily highs in °C, a row per month.
let seed = 13
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const normal = (mean: number, sd: number) => mean + sd * (rand() + rand() + rand() - 1.5) * 2
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const means = [5, 6, 10, 14, 18, 22, 25, 24, 20, 15, 9, 6]
const days = months.flatMap((month, i) =>
  Array.from({ length: 30 }, () => ({ month, high: Math.round(normal(means[i]!, 3) * 10) / 10 })),
)
</script>
