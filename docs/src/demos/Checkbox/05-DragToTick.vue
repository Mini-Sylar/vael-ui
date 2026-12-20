<template>
  <section class="demo">
    <h3>Drag to tick</h3>
    <p class="note">
      Boxes that share a <code>name</code> tick as a group: press one and drag over the others, and
      each takes the state the first one switched to. Drag back to undo. Each box still changes by
      an ordinary click, so <code>v-model</code> works as usual. A Switch does the same.
    </p>
    <div class="days">
      <Checkbox
        v-for="day in DAYS"
        :key="day"
        v-model="open"
        :value="day"
        :label="day"
        name="open-days"
      />
    </div>
    <p class="demo-status">Open on: {{ open.length ? open.join(', ') : '(no days)' }}</p>
  </section>
</template>

<script setup lang="ts">
import { shallowRef } from 'vue'
import { Checkbox } from 'vael-ui'

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const open = shallowRef<string[]>(['Monday', 'Tuesday'])
</script>

<style scoped>
.days {
  display: grid;
  gap: 0.5rem;
  justify-items: start;
}
</style>
