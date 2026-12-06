<template>
  <Chart
    :chart="{
      type: 'bar',
      data: days,
      x: 'day',
      y: 'rooms',
      referenceLines: [
        { y: average, label: `Average ${average}` },
        { x: 'Thu', label: 'Today', color: 'primary' },
      ],
    }"
    aria-label="Rooms booked per day, against the week's average"
  />
</template>

<script setup lang="ts">
import { Chart } from 'vael-ui/chart'

const days = [
  { day: 'Mon', rooms: 42 },
  { day: 'Tue', rooms: 38 },
  { day: 'Wed', rooms: 51 },
  { day: 'Thu', rooms: 47 },
  { day: 'Fri', rooms: 64 },
  { day: 'Sat', rooms: 71 },
  { day: 'Sun', rooms: 55 },
]
const average = Math.round(days.reduce((sum, d) => sum + d.rooms, 0) / days.length)
</script>
