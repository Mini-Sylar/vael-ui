<template>
  <Chart :definition="chart" aria-label="Revenue per week, in dollars" />
</template>

<script setup lang="ts">
import { Chart } from 'vael-ui/chart'
import { defineChart } from '@tanstack/charts'
import { barY } from '@tanstack/charts/bar'
import { scaleBand } from '@tanstack/charts/scales/band'
import { scaleLinear } from '@tanstack/charts/scales/linear'

const weeks = [18400, 21250, 19800, 26100, 31400, 28950].map((revenue, i) => ({
  week: new Date(Date.UTC(2026, 9, 5 + i * 7)).toISOString().slice(0, 10),
  revenue,
}))
const money = new Intl.NumberFormat('en', {
  style: 'currency',
  currency: 'USD',
  notation: 'compact',
})
const weekOf = (iso: string) =>
  new Date(iso).toLocaleDateString('en', { month: 'short', day: 'numeric', timeZone: 'UTC' })

const chart = defineChart({
  marks: [barY(weeks, { x: 'week', y: 'revenue', key: 'week' })],
  scales: {
    x: { scale: () => scaleBand<string>().padding(0.36), axis: { ticks: { format: weekOf } } },
    y: {
      scale: scaleLinear,
      nice: true,
      grid: true,
      axis: { ticks: { format: (v: number) => money.format(v) } },
    },
  },
})
</script>
