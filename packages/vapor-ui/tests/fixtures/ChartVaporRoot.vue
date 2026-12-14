<template>
  <div style="width: 480px">
    <Chart
      :chart="{
        type: 'line',
        data: days,
        x: 'day',
        y: [
          { key: 'left', label: 'Übrig' },
          { key: 'ideal', label: 'Ideal' },
        ],
        referenceLines: [{ x: 'Wed', label: 'Today' }],
      }"
      :motion="false"
      aria-label="Left per day"
    />
  </div>
</template>

<script setup lang="ts" vapor>
import { Chart } from 'vael-ui/vapor/chart'

const days = [
  { day: 'Mon', left: 9, ideal: 9 },
  { day: 'Tue', left: 7, ideal: 6 },
  { day: 'Wed', left: 5, ideal: 3 },
  { day: 'Thu', left: null, ideal: 0 },
]
</script>
