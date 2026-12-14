<template>
  <div class="entrance-demo">
    <div class="entrance-controls">
      <SelectButton v-model="spring" :items="springs" :allow-empty="false" aria-label="Spring" />
      <SelectButton v-model="stagger" :items="staggers" :allow-empty="false" aria-label="Stagger" />
      <Button variant="outline" @click="replay++">Replay</Button>
    </div>
    <Chart
      :chart="{ type: 'bar', data: days, x: 'day', y: 'nights' }"
      :motion="{ spring, stagger, replay }"
      aria-label="Nights booked by day"
    />
  </div>
</template>

<script setup lang="ts">
import { shallowRef } from 'vue'
import { Button, SelectButton } from 'vael-ui'
import { Chart } from 'vael-ui/chart'

const spring = shallowRef<'smooth' | 'bouncy' | 'snappy'>('smooth')
const springs = [
  { label: 'smooth', value: 'smooth' },
  { label: 'bouncy', value: 'bouncy' },
  { label: 'snappy', value: 'snappy' },
]
const stagger = shallowRef(0.028)
const staggers = [
  { label: 'stagger 0.028', value: 0.028 },
  { label: '0.08', value: 0.08 },
]
const replay = shallowRef(0)

const days = [12, 18, 15, 22, 27, 31, 24, 19, 14, 17, 25, 29].map((nights, i) => ({
  day: String(i + 1),
  nights,
}))
</script>

<style scoped>
.entrance-demo {
  display: grid;
  gap: 0.75rem;
}
.entrance-controls {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
</style>
