<template>
  <Chart
    :chart="{ type: 'bar', data: week, x: 'day', y: ['suites', 'doubles'], stacked: true }"
    aria-label="Nights booked by weekday and room type"
  >
    <template #tooltip="{ title, rows }">
      <div class="custom-tip">
        <span class="custom-tip-title">{{ title }}</span>
        <span class="custom-tip-total">
          <AnimatedNumber :value="rows.reduce((sum, row) => sum + row.value, 0)" />
          nights
        </span>
        <Badge v-if="rows[0]!.value > rows[1]!.value" variant="primary">Suites lead</Badge>
      </div>
    </template>
  </Chart>
</template>

<script setup lang="ts">
import { AnimatedNumber, Badge } from 'vael-ui'
import { Chart } from 'vael-ui/chart'

const week = [
  { day: 'Mon', suites: 4, doubles: 7 },
  { day: 'Tue', suites: 3, doubles: 6 },
  { day: 'Wed', suites: 9, doubles: 8 },
  { day: 'Thu', suites: 6, doubles: 9 },
  { day: 'Fri', suites: 13, doubles: 12 },
  { day: 'Sat', suites: 11, doubles: 14 },
  { day: 'Sun', suites: 7, doubles: 10 },
]
</script>

<style scoped>
.custom-tip {
  display: grid;
  gap: 0.25rem;
  justify-items: start;
}
.custom-tip-title {
  color: var(--ui-text-muted);
}
.custom-tip-total {
  font-size: 1.125rem;
  font-weight: 600;
}
</style>
