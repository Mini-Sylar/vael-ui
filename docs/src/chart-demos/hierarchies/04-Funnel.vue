<template>
  <Chart
    :chart="{ type: 'funnel', data: steps, name: 'step', value: 'people' }"
    aria-label="Visitors at each step of booking a room"
  />
</template>

<script setup lang="ts">
import { Chart } from 'vael-ui/chart'

const steps = [
  { step: 'Searched dates', people: 12400 },
  { step: 'Viewed a room', people: 6900 },
  { step: 'Started booking', people: 2950 },
  { step: 'Paid', people: 1680 },
]
</script>
