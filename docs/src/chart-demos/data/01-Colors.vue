<template>
  <Chart
    :chart="{
      type: 'bar',
      data: week,
      x: 'day',
      y: [
        { key: 'checkIns', label: 'Check-ins', color: 'success' },
        { key: 'cancelled', label: 'Cancelled', color: 'danger' },
      ],
    }"
    aria-label="Check-ins and cancellations by weekday"
  />
</template>

<script setup lang="ts">
import { Chart } from 'vael-ui/chart'

const week = [
  { day: 'Mon', checkIns: 18, cancelled: 2 },
  { day: 'Tue', checkIns: 14, cancelled: 3 },
  { day: 'Wed', checkIns: 21, cancelled: 1 },
  { day: 'Thu', checkIns: 24, cancelled: 4 },
  { day: 'Fri', checkIns: 33, cancelled: 6 },
  { day: 'Sat', checkIns: 38, cancelled: 5 },
  { day: 'Sun', checkIns: 26, cancelled: 3 },
]
</script>
