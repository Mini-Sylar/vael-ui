<template>
  <Chart
    :chart="{
      type: 'scatter',
      data: cities,
      x: 'nightlyRate',
      y: 'rating',
      size: 'bookings',
      by: 'region',
      xFormat: (v) => usd.format(v),
    }"
    aria-label="Guest rating against nightly rate, sized by bookings"
  />
</template>

<script setup lang="ts">
import { Chart } from 'vael-ui/chart'

const usd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
})
const cities = [
  { city: 'Lisbon', nightlyRate: 140, rating: 4.6, bookings: 1840, region: 'Europe' },
  { city: 'Paris', nightlyRate: 260, rating: 4.3, bookings: 3120, region: 'Europe' },
  { city: 'Prague', nightlyRate: 110, rating: 4.5, bookings: 960, region: 'Europe' },
  { city: 'Tokyo', nightlyRate: 210, rating: 4.8, bookings: 2650, region: 'Asia' },
  { city: 'Bangkok', nightlyRate: 80, rating: 4.4, bookings: 1420, region: 'Asia' },
  { city: 'Seoul', nightlyRate: 150, rating: 4.6, bookings: 1180, region: 'Asia' },
  { city: 'New York', nightlyRate: 320, rating: 4.1, bookings: 3480, region: 'Americas' },
  { city: 'Mexico City', nightlyRate: 95, rating: 4.5, bookings: 1050, region: 'Americas' },
  { city: 'Toronto', nightlyRate: 190, rating: 4.2, bookings: 870, region: 'Americas' },
]
</script>
