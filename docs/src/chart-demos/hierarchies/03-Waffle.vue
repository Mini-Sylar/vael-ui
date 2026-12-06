<template>
  <Chart
    :chart="{ type: 'waffle', data: channels, name: 'channel', value: 'bookings' }"
    aria-label="Bookings by channel, one square per percent"
  />
</template>

<script setup lang="ts">
import { Chart } from 'vael-ui/chart'

const channels = [
  { channel: 'Direct', bookings: 1150 },
  { channel: 'Travel agents', bookings: 700 },
  { channel: 'Online partners', bookings: 475 },
  { channel: 'Corporate', bookings: 175 },
]
</script>
