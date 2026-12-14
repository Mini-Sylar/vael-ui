<template>
  <section class="demo">
    <h3>Parts of a whole</h3>
    <p class="note">
      <code>type: 'donut'</code> or <code>'pie'</code> draws a slice per row:
      <code>name</code> labels it and <code>value</code> sizes it. Hover a slice and the others dim;
      the tooltip follows the pointer.
    </p>
    <Chart
      :chart="{ type: 'donut', data: rooms, name: 'room', value: 'nights' }"
      aria-label="Nights booked by room type"
    />
  </section>
</template>

<script setup lang="ts">
import { Chart } from 'vael-ui/chart'

const rooms = [
  { room: 'Doubles', nights: 61 },
  { room: 'Suites', nights: 42 },
  { room: 'Singles', nights: 23 },
  { room: 'Lofts', nights: 14 },
]
</script>
