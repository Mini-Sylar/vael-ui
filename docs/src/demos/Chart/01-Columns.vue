<template>
  <section class="demo">
    <h3>Columns</h3>
    <p class="note">
      One object describes the chart: its <code>type</code>, the rows, the <code>x</code> key and
      the <code>y</code> key to measure. Bars rise one after another when the chart scrolls into
      view.
    </p>
    <Chart
      :chart="{ type: 'bar', data: week, x: 'day', y: 'nights' }"
      aria-label="Nights booked by weekday"
    />
  </section>
</template>

<script setup lang="ts">
import { Chart } from 'vael-ui/chart'

const week = [
  { day: 'Mon', nights: 14 },
  { day: 'Tue', nights: 11 },
  { day: 'Wed', nights: 16 },
  { day: 'Thu', nights: 19 },
  { day: 'Fri', nights: 27 },
  { day: 'Sat', nights: 31 },
  { day: 'Sun', nights: 22 },
]
</script>
