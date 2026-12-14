<template>
  <Chart
    :chart="{ type: 'treemap', data: guests, path: ['region', 'country'], value: 'guests' }"
    aria-label="Hotel guests by region and country"
  />
</template>

<script setup lang="ts">
import { Chart } from 'vael-ui/chart'

const guests = [
  { region: 'Europe', country: 'France', guests: 420 },
  { region: 'Europe', country: 'Italy', guests: 310 },
  { region: 'Europe', country: 'Spain', guests: 260 },
  { region: 'Europe', country: 'Portugal', guests: 120 },
  { region: 'Asia', country: 'Japan', guests: 380 },
  { region: 'Asia', country: 'Thailand', guests: 150 },
  { region: 'Asia', country: 'Vietnam', guests: 70 },
  { region: 'Americas', country: 'Mexico', guests: 210 },
  { region: 'Americas', country: 'Canada', guests: 90 },
  { region: 'Americas', country: 'Brazil', guests: 60 },
]
</script>
