<template>
  <section class="demo">
    <h3>Your own tooltip</h3>
    <p class="note">
      The <code>#tooltip</code> slot gets the <code>title</code> and one row per series. Any
      component goes inside; here the total counts up as you move between days.
    </p>
    <Chart
      :chart="{ type: 'bar', data: week, x: 'day', y: ['suites', 'doubles'], stacked: true }"
      aria-label="Nights booked by weekday and room type"
    >
      <template #tooltip="{ title, rows }">
        <div class="tip">
          <span class="tip-title">{{ title }}</span>
          <span class="tip-total">
            <AnimatedNumber :value="rows.reduce((sum, row) => sum + row.value, 0)" />
            nights
          </span>
        </div>
      </template>
    </Chart>
  </section>
</template>

<script setup lang="ts">
import { AnimatedNumber } from 'vael-ui'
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
.tip {
  display: grid;
  gap: 0.125rem;
}
.tip-title {
  color: var(--ui-text-muted);
}
.tip-total {
  font-size: 1.125rem;
  font-weight: 600;
}
</style>
