<template>
  <Chart
    :chart="{ type: 'box', data: stays, value: 'rate', by: 'room', format: (v) => usd.format(v) }"
    aria-label="Nightly rate by room type"
  />
</template>

<script setup lang="ts">
import { Chart } from 'vael-ui/chart'

const usd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
})
// Nightly rates by room type, with a few festival-week outliers.
let seed = 5
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const normal = (mean: number, sd: number) => mean + sd * (rand() + rand() + rand() - 1.5) * 2
const room = (name: string, count: number, mean: number, sd: number) =>
  Array.from({ length: count }, () => ({ room: name, rate: Math.round(normal(mean, sd)) }))
const stays = [
  ...room('Single', 60, 92, 12),
  ...room('Double', 80, 128, 16),
  ...room('Family', 40, 164, 20),
  ...room('Suite', 30, 228, 28),
  { room: 'Single', rate: 158 },
  { room: 'Double', rate: 214 },
]
</script>
