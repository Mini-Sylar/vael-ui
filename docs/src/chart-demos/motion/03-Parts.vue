<template>
  <div class="parts-demo">
    <div class="parts-controls">
      <SelectButton v-model="look" :items="looks" :allow-empty="false" aria-label="Entrance" />
      <Button variant="outline" @click="replay++">Replay</Button>
    </div>
    <Chart
      :chart="{ type: 'bar', data: days, x: 'day', y: 'nights' }"
      :motion="{ ...motions[look], replay }"
      aria-label="Nights booked by day"
    />
  </div>
</template>

<script setup lang="ts">
import { shallowRef } from 'vue'
import { Button, SelectButton } from 'vael-ui'
import { Chart } from 'vael-ui/chart'
import type { ChartMotion } from 'vael-ui/chart'

type Look = 'rise' | 'blur' | 'center'
const look = shallowRef<Look>('rise')
const looks = [
  { label: 'Rise', value: 'rise' },
  { label: 'Blur', value: 'blur' },
  { label: 'From the centre', value: 'center' },
]
const motions: Record<Look, Exclude<ChartMotion, boolean>> = {
  rise: { initial: { bar: { opacity: 0, y: 12 } } },
  blur: { initial: { bar: { opacity: 0, blur: 6 }, tick: { opacity: 0 } } },
  center: { initial: { bar: { opacity: 0, scale: '1 0.6' } }, stagger: 'center' },
}
const replay = shallowRef(0)

const days = [12, 18, 15, 22, 27, 31, 24, 19, 14, 17, 25, 29].map((nights, i) => ({
  day: String(i + 1),
  nights,
}))
</script>

<style scoped>
.parts-demo {
  display: grid;
  gap: 0.75rem;
}
.parts-controls {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
</style>
