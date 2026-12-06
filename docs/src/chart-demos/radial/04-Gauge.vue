<template>
  <div class="gauge-demo">
    <SelectButton v-model="hotel" :items="hotels" :allow-empty="false" aria-label="Hotel" />
    <Chart
      :chart="{
        type: 'gauge',
        data: [occupancy[hotel]],
        name: 'hotel',
        value: 'rate',
        max: 100,
        format,
      }"
      aria-label="Occupancy tonight"
    />
  </div>
</template>

<script setup lang="ts">
import { shallowRef } from 'vue'
import { SelectButton } from 'vael-ui'
import { Chart } from 'vael-ui/chart'

const occupancy = {
  harbour: { hotel: 'Harbour View', rate: 78 },
  old: { hotel: 'Old Town', rate: 64 },
  airport: { hotel: 'Airport', rate: 41 },
}
type Hotel = keyof typeof occupancy
const hotel = shallowRef<Hotel>('harbour')
const hotels = [
  { label: 'Harbour View', value: 'harbour' },
  { label: 'Old Town', value: 'old' },
  { label: 'Airport', value: 'airport' },
]
const format = (v: number) => `${v}%`
</script>

<style scoped>
.gauge-demo {
  display: grid;
  gap: 0.75rem;
  justify-items: start;
}
.gauge-demo > :last-child {
  justify-self: stretch;
}
</style>
