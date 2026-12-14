<template>
  <div class="live-demo">
    <div class="live-head">
      <span class="live-dot" :class="{ 'is-on': running }" />
      <span>Bookings per minute</span>
      <Button size="sm" variant="outline" @click="running = !running">
        {{ running ? 'Pause' : 'Resume' }}
      </Button>
    </div>
    <Chart
      :chart="{
        type: 'bar',
        data: feed,
        x: 'time',
        y: 'bookings',
        xFormat: (d: Date) => clock.format(d),
      }"
      :motion="{ spring: 'snappy' }"
      aria-label="Bookings per minute, live"
    />
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, shallowRef, watchEffect } from 'vue'
import { Button } from 'vael-ui'
import { Chart } from 'vael-ui/chart'

// A new minute arrives every 900 ms; the oldest leaves on the left.
let minute = 0
const start = Date.UTC(2026, 11, 5, 9)
const next = () => ({
  time: new Date(start + minute++ * 60_000),
  bookings: Math.round(4 + Math.random() * 14),
})
const clock = new Intl.DateTimeFormat('en', { timeStyle: 'short', timeZone: 'UTC' })
const feed = shallowRef(Array.from({ length: 20 }, next))
const running = shallowRef(true)

let timer: ReturnType<typeof setInterval> | undefined
watchEffect(() => {
  clearInterval(timer)
  if (running.value) timer = setInterval(() => (feed.value = [...feed.value.slice(1), next()]), 900)
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<style scoped>
.live-demo {
  display: grid;
  gap: 0.75rem;
}
.live-head {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-weight: 500;
}
.live-head > :last-child {
  margin-inline-start: auto;
}
.live-dot {
  inline-size: 0.5rem;
  block-size: 0.5rem;
  border-radius: 999px;
  background: var(--ui-text-muted);
}
.live-dot.is-on {
  background: var(--ui-success);
}
</style>
