<template>
  <section class="demo">
    <h3>Bars across</h3>
    <p class="note">
      <code>horizontal: true</code> grows each bar from the left, which suits a ranking with long
      names.
    </p>
    <Chart
      :chart="{ type: 'bar', data: rooms, x: 'room', y: 'nights', horizontal: true }"
      :height="220"
      aria-label="Nights booked by room type"
    />
  </section>
</template>

<script setup lang="ts">
import { Chart } from 'vael-ui/chart'

const rooms = [
  { room: 'Garden suite', nights: 148 },
  { room: 'Harbour room', nights: 121 },
  { room: 'Loft studio', nights: 96 },
  { room: 'Family room', nights: 74 },
  { room: 'Courtyard twin', nights: 52 },
]
</script>
