<template>
  <Chart
    :chart="{
      type: 'scatter',
      data: stays,
      x: 'nights',
      y: 'spend',
      by: 'room',
      trend: true,
      format: (v) => usd.format(v),
    }"
    aria-label="Spend by length of stay, per room type"
  />
</template>

<script setup lang="ts">
import { Chart } from 'vael-ui/chart'

const usd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
})
// A seeded generator, so the spread is the same on every load.
let seed = 23
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const rooms = [
  { room: 'Single', rate: 95, guests: 14 },
  { room: 'Double', rate: 150, guests: 18 },
  { room: 'Suite', rate: 290, guests: 12 },
]
// Spend is the nightly rate times the stay, plus extras that vary by guest.
const stays = rooms.flatMap(({ room, rate, guests }) =>
  Array.from({ length: guests }, () => {
    const nights = 1 + Math.floor(rand() * rand() * 10)
    const spend = rate * nights * (0.85 + rand() * 0.3) + rand() * rand() * 260
    return { room, nights, spend: Math.round(spend) }
  }),
)
</script>
