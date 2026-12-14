<template>
  <div class="brand-demo">
    <SelectButton
      v-model="primary"
      :items="brands"
      :allow-empty="false"
      aria-label="Brand colour"
    />
    <ConfigProvider :theme="{ primary }">
      <Chart
        :chart="{ type: 'bar', data: week, x: 'day', y: 'nights' }"
        aria-label="Nights booked by weekday"
      />
    </ConfigProvider>
  </div>
</template>

<script setup lang="ts">
import { shallowRef } from 'vue'
import { ConfigProvider, SelectButton } from 'vael-ui'
import { Chart } from 'vael-ui/chart'

const brands = [
  { label: 'Black', value: '#18181b' },
  { label: 'Violet', value: '#7c3aed' },
  { label: 'Teal', value: '#0d9488' },
  { label: 'Coral', value: '#e5484d' },
]
const primary = shallowRef('#7c3aed')

const week = [14, 11, 16, 19, 27, 31, 22].map((nights, i) => ({
  day: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][i]!,
  nights,
}))
</script>

<style scoped>
.brand-demo {
  display: grid;
  gap: 0.75rem;
  justify-items: start;
}
.brand-demo > :last-child {
  justify-self: stretch;
}
</style>
