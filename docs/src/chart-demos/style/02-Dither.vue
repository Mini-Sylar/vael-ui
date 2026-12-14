<template>
  <div class="dither-demo">
    <SelectButton v-model="type" :items="types" :allow-empty="false" aria-label="Type" />
    <Chart
      v-if="type === 'donut'"
      :chart="{ type: 'donut', data: rooms, name: 'room', value: 'nights', fill: 'dither' }"
      aria-label="Nights booked by room type"
    />
    <Chart
      v-else
      :chart="{
        type: type === 'bar' ? 'bar' : 'area',
        data: days,
        x: 'date',
        y: ['direct', 'agencies'],
        fill: 'dither',
      }"
      aria-label="Bookings per day by channel"
    />
  </div>
</template>

<script setup lang="ts">
import { shallowRef } from 'vue'
import { SelectButton } from 'vael-ui'
import { Chart } from 'vael-ui/chart'

const type = shallowRef<'area' | 'bar' | 'donut'>('area')
const types = [
  { label: 'Area', value: 'area' },
  { label: 'Bars', value: 'bar' },
  { label: 'Donut', value: 'donut' },
]

const wave = (i: number, seed: number) => {
  const x = Math.sin(i * 12.9898 + seed) * 43758.5453
  return x - Math.floor(x)
}
const days = Array.from({ length: 14 }, (_, i) => ({
  date: new Date(Date.UTC(2026, 10, 1 + i)),
  direct: Math.round(12 + wave(i, 1) * 8 + i * 0.4),
  agencies: Math.round(8 + wave(i, 2) * 7),
}))
const rooms = [
  { room: 'Doubles', nights: 61 },
  { room: 'Suites', nights: 42 },
  { room: 'Singles', nights: 23 },
  { room: 'Lofts', nights: 14 },
]
</script>

<style scoped>
.dither-demo {
  display: grid;
  gap: 0.75rem;
  justify-items: start;
}
.dither-demo > :last-child {
  justify-self: stretch;
}
</style>
