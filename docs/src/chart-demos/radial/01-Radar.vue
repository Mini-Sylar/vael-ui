<template>
  <Chart
    :chart="{
      type: 'radar',
      data: skills,
      name: 'skill',
      y: [
        { key: 'alex', label: 'Alex Morgan' },
        { key: 'sam', label: 'Sam Taylor' },
      ],
      max: 100,
    }"
    aria-label="Match ratings for Alex Morgan and Sam Taylor"
  />
</template>

<script setup lang="ts">
import { Chart } from 'vael-ui/chart'

const skills = [
  { skill: 'Pace', alex: 82, sam: 64 },
  { skill: 'Stamina', alex: 70, sam: 88 },
  { skill: 'Passing', alex: 91, sam: 75 },
  { skill: 'Defending', alex: 55, sam: 80 },
  { skill: 'Shooting', alex: 77, sam: 60 },
  { skill: 'Vision', alex: 84, sam: 71 },
]
</script>
