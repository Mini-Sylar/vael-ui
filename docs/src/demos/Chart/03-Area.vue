<template>
  <section class="demo">
    <h3>Stacked areas</h3>
    <p class="note">
      <code>type: 'area'</code> with <code>stacked: true</code> piles each series on the one before,
      so the top edge is the total.
    </p>
    <Chart
      :chart="{
        type: 'area',
        data: days,
        x: 'date',
        y: ['direct', 'agencies', 'corporate'],
        stacked: true,
      }"
      aria-label="Bookings per day by channel"
    />
  </section>
</template>

<script setup lang="ts">
import { Chart } from 'vael-ui/chart'

const wave = (i: number, seed: number) => {
  const x = Math.sin(i * 12.9898 + seed) * 43758.5453
  return x - Math.floor(x)
}
const days = Array.from({ length: 21 }, (_, i) => ({
  date: new Date(Date.UTC(2026, 10, 1 + i)),
  direct: Math.round(14 + wave(i, 1) * 6 + i * 0.4),
  agencies: Math.round(9 + wave(i, 2) * 5),
  corporate: Math.round(4 + wave(i, 3) * 4),
}))
</script>
