<template>
  <Chart
    :chart="{
      type: 'difference',
      data: occupancy,
      x: 'month',
      y: [
        { key: 'thisYear', label: '2026' },
        { key: 'lastYear', label: '2025' },
      ],
      xFormat: (d: Date) => monthName.format(d),
      format: (v) => `${v}%`,
    }"
    aria-label="Hotel occupancy by month, 2026 against 2025, in percent"
  />
</template>

<script setup lang="ts">
import { Chart } from 'vael-ui/chart'

const thisYear = [62, 58, 66, 71, 78, 86, 91, 93, 80, 72, 64, 70]
const lastYear = [60, 61, 63, 74, 76, 82, 88, 95, 83, 70, 61, 66]
const occupancy = thisYear.map((v, m) => ({
  month: new Date(Date.UTC(2026, m, 1)),
  thisYear: v,
  lastYear: lastYear[m]!,
}))

const monthName = new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' })
</script>
