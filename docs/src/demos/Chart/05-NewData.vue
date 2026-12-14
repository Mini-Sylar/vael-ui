<template>
  <section class="demo">
    <h3>New data moves into place</h3>
    <p class="note">
      Pass new rows and each bar springs from where it is to where it goes. Bars that leave the data
      sink to the baseline and fade. Set <code>:motion="false"</code> to draw it still.
    </p>
    <SelectButton
      v-model="range"
      class="range"
      :items="ranges"
      :allow-empty="false"
      aria-label="Range"
    />
    <Chart
      :chart="{
        type: 'bar',
        data: days,
        x: 'date',
        y: 'nights',
        xFormat: (d: Date) => day.format(d),
      }"
      aria-label="Nights booked by day"
    />
  </section>
</template>

<script setup lang="ts">
import { computed, shallowRef } from 'vue'
import { SelectButton } from 'vael-ui'
import { Chart } from 'vael-ui/chart'

const range = shallowRef(14)
const ranges = [
  { label: '7 days', value: 7 },
  { label: '14 days', value: 14 },
  { label: '21 days', value: 21 },
]

const nights = [
  18, 22, 15, 12, 16, 20, 27, 31, 24, 14, 11, 17, 19, 28, 33, 25, 13, 12, 18, 21, 29,
].map((n, i) => ({ date: new Date(Date.UTC(2026, 10, 10 + i)), nights: n }))
const days = computed(() => nights.slice(-range.value))
const day = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: 'UTC' })
</script>

<style scoped>
.range {
  margin-block-end: 0.75rem;
}
</style>
