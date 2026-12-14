<template>
  <div class="year-demo">
    <SelectButton v-model="view" :items="views" :allow-empty="false" aria-label="View" />
    <Chart
      :chart="{
        type: 'area',
        data: view === 'day' ? days : weeks,
        x: 'date',
        y: 'guests',
        xFormat: (d: Date) => month.format(d),
      }"
      aria-label="Guests in house every day of 2026"
    />
  </div>
</template>

<script setup lang="ts">
import { shallowRef } from 'vue'
import { SelectButton } from 'vael-ui'
import { Chart } from 'vael-ui/chart'

// 365 days of guests in house: a summer peak, weekends higher, some noise.
const days = Array.from({ length: 365 }, (_, i) => {
  const date = new Date(Date.UTC(2026, 0, 1 + i))
  const season = Math.sin(((i - 80) / 365) * Math.PI * 2) * 38
  const weekend = date.getUTCDay() >= 5 ? 14 : 0
  const noise = Math.sin(i * 12.9898) * 43758.5453
  return { date, guests: Math.round(90 + season + weekend + (noise - Math.floor(noise)) * 16) }
})
// The same year as a weekly average: the line morphs between the two.
const weeks = Array.from({ length: 52 }, (_, w) => {
  const slice = days.slice(w * 7, w * 7 + 7)
  return { date: slice[3]!.date, guests: Math.round(slice.reduce((s, d) => s + d.guests, 0) / 7) }
})

const view = shallowRef<'day' | 'week'>('day')
const views = [
  { label: 'Every day', value: 'day' },
  { label: 'Weekly average', value: 'week' },
]
const month = new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' })
</script>

<style scoped>
.year-demo {
  display: grid;
  gap: 0.75rem;
  justify-items: start;
}
.year-demo > :last-child {
  justify-self: stretch;
}
</style>
