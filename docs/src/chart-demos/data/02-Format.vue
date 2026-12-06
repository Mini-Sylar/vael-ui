<template>
  <Chart
    :chart="{
      type: 'bar',
      data: weeks,
      x: 'week',
      y: 'revenue',
      xFormat: (d: Date) => day.format(d),
      format: (v) => usd.format(v),
    }"
    aria-label="Revenue per week, in dollars"
  />
</template>

<script setup lang="ts">
import { Chart } from 'vael-ui/chart'

const weeks = [18400, 21250, 19800, 26100, 31400, 28950].map((revenue, i) => ({
  week: new Date(Date.UTC(2026, 9, 5 + i * 7)),
  revenue,
}))

const day = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const usd = new Intl.NumberFormat('en', { style: 'currency', currency: 'USD', notation: 'compact' })
</script>
