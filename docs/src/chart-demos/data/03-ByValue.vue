<template>
  <Chart
    :chart="{
      type: 'bar',
      data: months,
      x: 'month',
      y: { key: 'net', label: 'Net', color: (v) => (v < 0 ? 'danger' : 'success') },
      format: (v) => usd.format(v),
    }"
    aria-label="Net revenue per month, in dollars"
  />
</template>

<script setup lang="ts">
import { Chart } from 'vael-ui/chart'

const months = [4200, 3100, -1300, -2400, 900, 2800, 5100, -600].map((net, i) => ({
  month: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug'][i]!,
  net,
}))

const usd = new Intl.NumberFormat('en', { style: 'currency', currency: 'USD', notation: 'compact' })
</script>
