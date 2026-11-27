<template>
  <section class="demo">
    <h3>Separate buttons</h3>
    <p class="note">
      <code>:attached="false"</code> keeps each button whole, a gap apart, and wraps them when the
      row runs out. It's still one group with a <code>v-model</code>, so the buttons toggle like the
      joined ones do: here, a row of weekday pills.
    </p>
    <div class="row">
      <ButtonGroup v-model="days" multiple :attached="false" aria-label="Repeat on">
        <Button
          v-for="day in weekdays"
          :key="day.value"
          :value="day.value"
          variant="outline"
          size="sm"
          :aria-label="day.label"
          class="day"
        >
          {{ day.short }}
        </Button>
      </ButtonGroup>
      <output class="panel-text">{{ days.length ? days.join(', ') : '(none)' }}</output>
    </div>
  </section>
</template>

<script setup lang="ts">
import { shallowRef } from 'vue'
import { Button, ButtonGroup } from 'vael-ui'

const weekdays = [
  { value: 'mon', short: 'M', label: 'Monday' },
  { value: 'tue', short: 'T', label: 'Tuesday' },
  { value: 'wed', short: 'W', label: 'Wednesday' },
  { value: 'thu', short: 'T', label: 'Thursday' },
  { value: 'fri', short: 'F', label: 'Friday' },
  { value: 'sat', short: 'S', label: 'Saturday' },
  { value: 'sun', short: 'S', label: 'Sunday' },
]
const days = shallowRef(['mon', 'wed', 'fri'])
</script>

<style scoped>
.row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 1rem;
}
.day {
  inline-size: 2rem;
  border-radius: 999px;
}
</style>
