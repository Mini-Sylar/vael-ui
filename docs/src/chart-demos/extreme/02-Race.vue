<template>
  <div class="race-demo">
    <div class="race-head">
      <strong>{{ months[month] }}</strong>
      <Button size="sm" variant="outline" @click="playing ? stop() : play()">
        {{ playing ? 'Stop' : 'Play the year' }}
      </Button>
    </div>
    <Chart
      :chart="{ type: 'bar', data: rows, x: 'room', y: 'nights', horizontal: true }"
      :height="240"
      aria-label="Nights booked by room type, month by month"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, shallowRef } from 'vue'
import { Button } from 'vael-ui'
import { Chart } from 'vael-ui/chart'

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
// Nights per month for each room type: the order changes with the seasons.
const nights: Record<string, number[]> = {
  'Garden suite': [40, 44, 58, 71, 90, 112, 131, 128, 96, 70, 48, 62],
  'Harbour room': [62, 60, 66, 70, 78, 96, 120, 134, 101, 80, 66, 71],
  'Loft studio': [55, 58, 61, 64, 66, 70, 74, 72, 69, 66, 60, 88],
  'Family room': [20, 24, 41, 58, 62, 98, 140, 138, 60, 44, 26, 52],
  'Courtyard twin': [48, 47, 50, 52, 55, 57, 61, 63, 58, 54, 51, 49],
}
const month = shallowRef(0)
const playing = shallowRef(false)
let timer: ReturnType<typeof setInterval> | undefined
function play() {
  playing.value = true
  month.value = 0
  timer = setInterval(() => (month.value < 11 ? month.value++ : stop()), 1100)
}
function stop() {
  playing.value = false
  clearInterval(timer)
}
onBeforeUnmount(stop)

// Sorted each month: a row that overtakes glides past the others.
const rows = computed(() =>
  Object.entries(nights)
    .map(([room, n]) => ({ room, nights: n[month.value]! }))
    .sort((a, b) => b.nights - a.nights),
)
</script>

<style scoped>
.race-demo {
  display: grid;
  gap: 0.75rem;
}
.race-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-variant-numeric: tabular-nums;
}
</style>
