<template>
  <div class="dash">
    <SelectButton v-model="range" :items="ranges" :allow-empty="false" aria-label="Range" />
    <div class="dash-stats">
      <Card :ui="{ body: 'dash-stat' }">
        <span>Nights booked</span>
        <AnimatedNumber :value="totalNights" />
      </Card>
      <Card :ui="{ body: 'dash-stat' }">
        <span>Revenue</span>
        <AnimatedNumber
          :value="totalRevenue"
          :format="{ style: 'currency', currency: 'USD', maximumFractionDigits: 0 }"
        />
      </Card>
    </div>
    <div class="dash-charts">
      <Card title="Nights by day">
        <Chart
          :chart="{
            type: 'bar',
            data: shown,
            x: 'date',
            y: 'nights',
            xFormat: (d: Date) => day.format(d),
          }"
          :height="200"
          aria-label="Nights booked by day"
        />
      </Card>
      <Card title="Revenue by room type">
        <Chart
          :chart="{
            type: 'line',
            data: shown,
            x: 'date',
            y: [
              { key: 'suiteRevenue', label: 'Suites' },
              { key: 'doubleRevenue', label: 'Doubles' },
            ],
            xFormat: (d: Date) => day.format(d),
            format: (v) => usd.format(v),
          }"
          :height="200"
          aria-label="Revenue by room type, by day"
        />
      </Card>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, shallowRef } from 'vue'
import { AnimatedNumber, Card, SelectButton } from 'vael-ui'
import { Chart } from 'vael-ui/chart'

const range = shallowRef(14)
const ranges = [
  { label: '7 days', value: 7 },
  { label: '14 days', value: 14 },
  { label: '28 days', value: 28 },
]

// Four weeks of stays, the same every visit.
const wave = (i: number, seed: number) => {
  const x = Math.sin(i * 12.9898 + seed) * 43758.5453
  return x - Math.floor(x)
}
const DAYS = Array.from({ length: 28 }, (_, i) => {
  const date = new Date(Date.UTC(2026, 10, 3 + i))
  const weekend = date.getUTCDay() >= 5 ? 9 : 0
  const suite = Math.round(4 + weekend * 0.6 + wave(i, 1) * 5)
  const double = Math.round(7 + weekend + wave(i, 2) * 6)
  return {
    date,
    nights: suite + double,
    suiteRevenue: suite * 240,
    doubleRevenue: double * 140,
  }
})
const shown = computed(() => DAYS.slice(-range.value))
const totalNights = computed(() => shown.value.reduce((s, d) => s + d.nights, 0))
const totalRevenue = computed(() =>
  shown.value.reduce((s, d) => s + d.suiteRevenue + d.doubleRevenue, 0),
)
const day = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const usd = new Intl.NumberFormat('en', { style: 'currency', currency: 'USD', notation: 'compact' })
</script>

<style scoped>
.dash {
  display: grid;
  gap: 0.75rem;
}
.dash-stats,
.dash-charts {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
  gap: 0.75rem;
}
:deep(.dash-stat) {
  display: grid;
  gap: 0.25rem;
}
:deep(.dash-stat) > span:first-child {
  color: var(--ui-text-muted);
  font-size: 0.8125rem;
}
:deep(.dash-stat .ui-animated-number) {
  font-size: 1.5rem;
  font-weight: 600;
}
</style>
