<template>
  <section class="demo">
    <h3>A line per series</h3>
    <p class="note">
      Each key in <code>y</code> draws its own series, with a legend once there is more than one.
      The tooltip names every series at the hovered month.
    </p>
    <Chart
      :chart="{
        type: 'line',
        data: months,
        x: 'month',
        y: [
          { key: 'garden', label: 'Garden suite' },
          { key: 'harbour', label: 'Harbour room' },
        ],
        xFormat: (d: Date) => monthName.format(d),
        format: (v) => usd.format(v),
      }"
      aria-label="Revenue by room type, per month"
    />
  </section>
</template>

<script setup lang="ts">
import { Chart } from 'vael-ui/chart'

const garden = [8.2, 8.9, 10.4, 12.1, 14.8, 17.2, 19.6, 19.1, 15.3, 12.4, 9.8, 11.6]
const harbour = [5.1, 5.4, 6.2, 7.9, 9.3, 11.8, 13.9, 14.4, 10.7, 8.1, 6.0, 7.2]
const months = garden.map((g, m) => ({
  month: new Date(Date.UTC(2026, m, 1)),
  garden: g * 1000,
  harbour: harbour[m]! * 1000,
}))

const monthName = new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' })
const usd = new Intl.NumberFormat('en', { style: 'currency', currency: 'USD', notation: 'compact' })
</script>
