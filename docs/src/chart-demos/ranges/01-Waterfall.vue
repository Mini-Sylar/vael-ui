<template>
  <Chart
    :chart="{
      type: 'waterfall',
      data: march,
      x: 'item',
      value: 'amount',
      total: 'Profit',
      format: (v) => usd.format(v),
    }"
    aria-label="Hotel profit for March, from revenue to costs, in dollars"
  />
</template>

<script setup lang="ts">
import { Chart } from 'vael-ui/chart'

const march = [
  { item: 'Rooms', amount: 48200 },
  { item: 'Restaurant', amount: 12600 },
  { item: 'Spa', amount: 5400 },
  { item: 'Staff', amount: -27800 },
  { item: 'Supplies', amount: -6900 },
  { item: 'Marketing', amount: -4300 },
]

const usd = new Intl.NumberFormat('en', { style: 'currency', currency: 'USD', notation: 'compact' })
</script>
