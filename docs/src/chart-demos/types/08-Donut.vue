<template>
  <div class="donut-demo">
    <SelectButton v-model="type" :items="types" :allow-empty="false" aria-label="Type" />
    <Chart
      :chart="{ type, data: rooms, name: 'room', value: 'nights' }"
      aria-label="Nights booked by room type"
    />
  </div>
</template>

<script setup lang="ts">
import { shallowRef } from 'vue'
import { SelectButton } from 'vael-ui'
import { Chart } from 'vael-ui/chart'

const type = shallowRef<'donut' | 'pie'>('donut')
const types = [
  { label: 'Donut', value: 'donut' },
  { label: 'Pie', value: 'pie' },
]

const rooms = [
  { room: 'Doubles', nights: 61 },
  { room: 'Suites', nights: 42 },
  { room: 'Singles', nights: 23 },
  { room: 'Lofts', nights: 14 },
]
</script>

<style scoped>
.donut-demo {
  display: grid;
  gap: 0.75rem;
  justify-items: start;
}
.donut-demo > :last-child {
  justify-self: stretch;
}
</style>
