<template>
  <Chart
    :chart="{ type: 'histogram', data: stays, value: 'rate', format: (v) => usd.format(v) }"
    aria-label="Hotel stays by nightly rate"
  />
</template>

<script setup lang="ts">
import { Chart } from 'vael-ui/chart'

const usd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
})
// 240 hotel stays: most near $130 a night, a few suites far above.
let seed = 3
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const normal = (mean: number, sd: number) => mean + sd * (rand() + rand() + rand() - 1.5) * 2
const stays = Array.from({ length: 240 }, () => ({
  rate: Math.round(rand() < 0.12 ? normal(240, 30) : normal(128, 22)),
}))
</script>
