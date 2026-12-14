<template>
  <Chart
    :chart="{
      type: 'density',
      data: bookings,
      x: 'lead',
      y: 'rate',
      format: (v) => usd.format(v),
      xFormat: (v) => days.format(v),
    }"
    aria-label="Nightly rate against days booked ahead"
  />
</template>

<script setup lang="ts">
import { Chart } from 'vael-ui/chart'

const usd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
})
const days = new Intl.NumberFormat('en-US', { style: 'unit', unit: 'day', unitDisplay: 'narrow' })
// Hotel bookings: last-minute city stays at higher rates, early holiday stays at lower ones.
let seed = 17
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const normal = (mean: number, sd: number) => mean + sd * (rand() + rand() + rand() - 1.5) * 2
const bookings = Array.from({ length: 260 }, () => {
  const early = rand() < 0.45
  return {
    lead: Math.max(0, Math.round(early ? normal(62, 14) : normal(9, 6))),
    rate: Math.round(early ? normal(108, 14) : normal(142, 18)),
  }
})
</script>
