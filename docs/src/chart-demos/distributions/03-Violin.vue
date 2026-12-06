<template>
  <Chart
    :chart="{ type: 'violin', data: runners, value: 'minutes', by: 'age', format: minutes }"
    aria-label="Marathon finish times by age group"
  />
</template>

<script setup lang="ts">
import { Chart } from 'vael-ui/chart'

const minutes = (v: number) => `${Math.round(v)} min`
// City marathon finish times in minutes: slower and more spread with age.
let seed = 9
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const normal = (mean: number, sd: number) => mean + sd * (rand() + rand() + rand() - 1.5) * 2
const runners = ['18–29', '30–39', '40–49', '50+'].flatMap((age, i) =>
  Array.from({ length: 80 }, () => ({
    age,
    // A quarter run for a time; most run to finish.
    minutes: Math.round(rand() < 0.25 ? normal(205 + i * 8, 12) : normal(245 + i * 12, 22 + i * 4)),
  })),
)
</script>
