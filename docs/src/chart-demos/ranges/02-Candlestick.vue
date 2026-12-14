<template>
  <Chart
    :chart="{
      type: 'candlestick',
      data: days,
      x: 'day',
      open: 'open',
      high: 'high',
      low: 'low',
      close: 'close',
      xFormat: (d: Date) => short.format(d),
      format: (v) => usd.format(v),
    }"
    aria-label="Daily share price of a travel company over two weeks, in dollars"
  />
</template>

<script setup lang="ts">
import { Chart } from 'vael-ui/chart'

// Trading days only: the weekend leaves no gap.
const days = [
  [2, 41.2, 42.8, 40.6, 42.1],
  [3, 42.1, 43.5, 41.8, 43.2],
  [4, 43.2, 43.9, 42.0, 42.4],
  [5, 42.4, 42.9, 40.9, 41.3],
  [6, 41.3, 42.2, 40.8, 41.9],
  [9, 41.9, 44.1, 41.7, 43.8],
  [10, 43.8, 44.6, 43.1, 44.2],
  [11, 44.2, 44.5, 42.6, 42.9],
  [12, 42.9, 43.4, 41.9, 43.1],
  [13, 43.1, 45.2, 42.8, 44.9],
].map(([d, open, high, low, close]) => ({
  day: new Date(Date.UTC(2026, 2, d!)),
  open: open!,
  high: high!,
  low: low!,
  close: close!,
}))

const short = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const usd = new Intl.NumberFormat('en', { style: 'currency', currency: 'USD' })
</script>
