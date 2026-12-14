<template>
  <div class="room-card">
    <div class="room-card-head">
      <strong>{{ room }}</strong>
      <span>{{ nights }} of 14 nights booked</span>
    </div>
    <Progress :value="(nights / 14) * 100" :label="`${room} occupancy`" />
    <p class="room-card-next">{{ next ? `Next arrival: ${next.guest}` : 'No arrivals' }}</p>
  </div>
</template>

<script setup lang="ts">
// A component from your app, unchanged. The screen passes it a room name.
import { computed } from 'vue'
import { Progress } from 'vael-ui'
import { bookings } from '../data'

const props = defineProps<{ room?: string }>()
const today = new Date().toISOString().slice(0, 10)
const stays = computed(() => bookings.filter((b) => b.room === props.room))
const nights = computed(() =>
  Math.min(
    14,
    stays.value.reduce(
      (n, b) => n + (Date.parse(String(b.checkOut)) - Date.parse(String(b.checkIn))) / 864e5,
      0,
    ),
  ),
)
const next = computed(
  () =>
    stays.value
      .filter((b) => String(b.checkIn) >= today)
      .sort((a, b) => String(a.checkIn).localeCompare(String(b.checkIn)))[0],
)
</script>

<style scoped>
.room-card {
  display: grid;
  gap: 0.5rem;
}
.room-card-head {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
}
.room-card-head span,
.room-card-next {
  margin: 0;
  color: var(--ui-text-muted);
  font-size: 0.875rem;
  font-variant-numeric: tabular-nums;
}
</style>
