<template>
  <div class="own-fill-demo">
    <SelectButton v-model="look" :items="looks" :allow-empty="false" aria-label="Fill" />
    <!-- Your own patterns: masks keep each series' colour and cut the shape into it. -->
    <svg class="own-fill-defs" aria-hidden="true">
      <defs>
        <pattern
          id="stripes"
          width="6"
          height="6"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <rect width="3" height="6" fill="white" />
        </pattern>
        <mask id="striped">
          <rect x="-5000" y="-5000" width="10000" height="10000" fill="url(#stripes)" />
        </mask>
        <linearGradient id="fade" x2="0" y2="1">
          <stop offset="0" stop-color="white" />
          <stop offset="1" stop-color="white" stop-opacity="0.15" />
        </linearGradient>
        <mask id="faded" maskContentUnits="objectBoundingBox">
          <rect width="1" height="1" fill="url(#fade)" />
        </mask>
      </defs>
    </svg>
    <Chart
      :chart="{ type: 'bar', data: week, x: 'day', y: ['direct', 'agencies'] }"
      :class="look"
      aria-label="Bookings per day by channel"
    />
  </div>
</template>

<script setup lang="ts">
import { shallowRef } from 'vue'
import { SelectButton } from 'vael-ui'
import { Chart } from 'vael-ui/chart'

const look = shallowRef<'striped' | 'faded'>('striped')
const looks = [
  { label: 'Stripes', value: 'striped' },
  { label: 'Fade', value: 'faded' },
]
const week = [
  { day: 'Mon', direct: 14, agencies: 9 },
  { day: 'Tue', direct: 12, agencies: 11 },
  { day: 'Wed', direct: 17, agencies: 8 },
  { day: 'Thu', direct: 19, agencies: 12 },
  { day: 'Fri', direct: 24, agencies: 15 },
  { day: 'Sat', direct: 28, agencies: 18 },
  { day: 'Sun', direct: 21, agencies: 13 },
]
</script>

<style scoped>
.own-fill-demo {
  display: grid;
  gap: 0.75rem;
  justify-items: start;
}
.own-fill-demo > :last-child {
  justify-self: stretch;
}
.own-fill-defs {
  position: absolute;
  width: 0;
  height: 0;
}
/* Any CSS fill or mask wins over the series colour, so plain CSS is enough. */
.striped :deep(.ui-chart-bar) {
  mask: url(#striped);
}
.faded :deep(.ui-chart-bar) {
  mask: url(#faded);
}
</style>
