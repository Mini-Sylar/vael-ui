<template>
  <Chart
    :chart="{
      type: 'range',
      data: trips,
      y: 'person',
      start: 'from',
      end: 'to',
      by: 'purpose',
      xFormat: (d: Date) => short.format(d),
    }"
    aria-label="Team travel in March, by person and purpose"
  />
</template>

<script setup lang="ts">
import { Chart } from 'vael-ui/chart'

const day = (d: number) => new Date(Date.UTC(2026, 2, d))
const trips = [
  { person: 'Alex Morgan', from: day(2), to: day(6), purpose: 'Conference' },
  { person: 'Alex Morgan', from: day(16), to: day(20), purpose: 'Holiday' },
  { person: 'Sam Taylor', from: day(4), to: day(11), purpose: 'Client visit' },
  { person: 'Jordan Lee', from: day(9), to: day(13), purpose: 'Conference' },
  { person: 'Jordan Lee', from: day(23), to: day(30), purpose: 'Holiday' },
  { person: 'Riley Chen', from: day(12), to: day(25), purpose: 'Client visit' },
]

const short = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: 'UTC' })
</script>
