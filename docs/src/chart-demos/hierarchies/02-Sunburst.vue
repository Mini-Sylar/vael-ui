<template>
  <Chart
    :chart="{
      type: 'sunburst',
      data: sales,
      path: ['department', 'category'],
      value: 'revenue',
      format: (v) => usd.format(v),
    }"
    :height="300"
    aria-label="Store revenue by department and category"
  />
</template>

<script setup lang="ts">
import { Chart } from 'vael-ui/chart'

const sales = [
  { department: 'Clothing', category: 'Jackets', revenue: 48200 },
  { department: 'Clothing', category: 'Knitwear', revenue: 31500 },
  { department: 'Clothing', category: 'Shirts', revenue: 22800 },
  { department: 'Footwear', category: 'Boots', revenue: 36400 },
  { department: 'Footwear', category: 'Trainers', revenue: 27900 },
  { department: 'Home', category: 'Bedding', revenue: 19600 },
  { department: 'Home', category: 'Kitchen', revenue: 14300 },
  { department: 'Home', category: 'Lighting', revenue: 8700 },
]

const usd = new Intl.NumberFormat('en', { style: 'currency', currency: 'USD', notation: 'compact' })
</script>
