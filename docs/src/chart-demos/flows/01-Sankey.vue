<template>
  <Chart
    :chart="{ type: 'sankey', data: bookings, source: 'from', target: 'to', value: 'guests' }"
    :height="300"
    aria-label="Hotel bookings from channel to stay"
  />
</template>

<script setup lang="ts">
import { Chart } from 'vael-ui/chart'

// Each row is one flow: guests who went from one stage to the next.
const bookings = [
  { from: 'Website', to: 'Confirmed', guests: 420 },
  { from: 'Website', to: 'Cancelled', guests: 64 },
  { from: 'Travel agent', to: 'Confirmed', guests: 258 },
  { from: 'Travel agent', to: 'Cancelled', guests: 38 },
  { from: 'Phone', to: 'Confirmed', guests: 92 },
  { from: 'Walk-in', to: 'Confirmed', guests: 41 },
  { from: 'Confirmed', to: 'Stayed', guests: 731 },
  { from: 'Confirmed', to: 'No-show', guests: 80 },
  { from: 'Stayed', to: 'Reviewed', guests: 296 },
]
</script>
