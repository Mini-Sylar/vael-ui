<template>
  <div class="worst-demo">
    <SelectButton v-model="data" :items="cases" :allow-empty="false" aria-label="Data" />
    <Chart
      :chart="{
        type: 'bar',
        data: CASES[data]!,
        x: 'room',
        y: 'net',
        format: (v) => money.format(v),
      }"
      aria-label="Net revenue by room type"
    />
  </div>
</template>

<script setup lang="ts">
import { shallowRef } from 'vue'
import { SelectButton } from 'vael-ui'
import { Chart } from 'vael-ui/chart'

type Row = { room: string; net: number }
const CASES: Record<string, Row[]> = {
  usual: [
    { room: 'Suite', net: 4200 },
    { room: 'Double', net: 3100 },
    { room: 'Single', net: 1800 },
    { room: 'Loft', net: 2600 },
  ],
  losses: [
    { room: 'Suite', net: 4200 },
    { room: 'Double', net: -1300 },
    { room: 'Single', net: -2400 },
    { room: 'Loft', net: 900 },
  ],
  zeros: [
    { room: 'Suite', net: 0 },
    { room: 'Double', net: 0 },
    { room: 'Single', net: 0 },
    { room: 'Loft', net: 0 },
  ],
  huge: [
    { room: 'Suite', net: 1_250_000_000 },
    { room: 'Double', net: 3 },
    { room: 'Single', net: 480_000_000 },
    { room: 'Loft', net: 72_000 },
  ],
  one: [{ room: 'Suite', net: 4200 }],
  long: [
    { room: 'Presidential suite with a private terrace', net: 9100 },
    { room: 'Double', net: 3100 },
    { room: 'Twin room facing the inner courtyard', net: 2400 },
  ],
  none: [],
}
const cases = Object.keys(CASES).map((key) => ({ label: key, value: key }))
const data = shallowRef('usual')
const money = new Intl.NumberFormat('en', { notation: 'compact' })
</script>

<style scoped>
.worst-demo {
  display: grid;
  gap: 0.75rem;
  justify-items: start;
}
.worst-demo > :last-child {
  justify-self: stretch;
}
</style>
