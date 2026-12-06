<template>
  <Chart :definition="chart" aria-label="Nightly rate against review score, one dot per stay" />
</template>

<script setup lang="ts">
import { Chart } from 'vael-ui/chart'
import { defineChart } from '@tanstack/charts'
import { dot } from '@tanstack/charts/dot'
import { scaleLinear } from '@tanstack/charts/scales/linear'

const rate = [92, 110, 128, 135, 149, 156, 170, 184, 199, 214, 228, 240, 255, 268, 289, 310]
const score = [7.1, 7.6, 7.4, 8.0, 8.2, 7.9, 8.5, 8.4, 8.8, 8.6, 9.0, 8.9, 9.2, 9.1, 9.4, 9.3]
const stays = rate.map((r, i) => ({ id: String(i), rate: r, score: score[i]! }))

const chart = defineChart({
  marks: [dot(stays, { x: 'rate', y: 'score', key: 'id' })],
  scales: {
    x: {
      scale: scaleLinear,
      nice: true,
      grid: true,
      axis: { ticks: { format: (v: number) => `$${v}` } },
    },
    y: { scale: scaleLinear().domain([7, 10]), grid: true },
  },
})
</script>
