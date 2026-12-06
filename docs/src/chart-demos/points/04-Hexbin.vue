<template>
  <Chart
    :chart="{ type: 'hexbin', data: rides, x: 'km', y: 'fare', format: (v) => usd.format(v) }"
    aria-label="Taxi fares by trip distance"
  />
</template>

<script setup lang="ts">
import { Chart } from 'vael-ui/chart'

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
// 800 airport and city rides: fares rise with distance, with a little noise.
let seed = 11
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const rides = Array.from({ length: 800 }, () => {
  const long = rand() < 0.18
  const km = long ? 14 + rand() * 12 : 1 + rand() * 4 + rand() * 5
  const fare = 3.5 + km * 1.8 + (rand() - 0.5) * (2 + km * 0.4)
  return { km: Math.round(km * 10) / 10, fare: Math.round(fare * 100) / 100 }
})
</script>
