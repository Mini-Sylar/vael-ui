<template>
  <Chart
    :chart="{ type: 'radialBar', data: week, name: 'sport', value: 'km', max: 'goal', format }"
    aria-label="Kilometres this week against each goal"
  />
</template>

<script setup lang="ts">
import { Chart } from 'vael-ui/chart'

const week = [
  { sport: 'Running', km: 42, goal: 60 },
  { sport: 'Cycling', km: 118, goal: 150 },
  { sport: 'Swimming', km: 6, goal: 10 },
  { sport: 'Walking', km: 31, goal: 35 },
]
const format = (v: number) => `${v} km`
</script>
