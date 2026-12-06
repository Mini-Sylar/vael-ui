<template>
  <div class="active-demo">
    <Chart
      v-model:active="active"
      :chart="{ type: 'bar', data: guests, x: 'name', y: 'nights', horizontal: true }"
      aria-label="Nights stayed by guest"
    />
    <ul class="active-demo-list">
      <li v-for="guest in guests" :key="guest.name">
        <Button
          variant="ghost"
          size="sm"
          class="active-demo-button"
          :class="{ 'is-active': active === guest }"
          @pointerenter="active = guest"
          @pointerleave="active = undefined"
          @focus="active = guest"
          @blur="active = undefined"
        >
          {{ guest.name }}
          <span class="active-demo-nights">{{ guest.nights }} nights</span>
        </Button>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { shallowRef } from 'vue'
import { Button } from 'vael-ui'
import { Chart } from 'vael-ui/chart'

const guests = [
  { name: 'Alex Morgan', nights: 12 },
  { name: 'Sam Taylor', nights: 9 },
  { name: 'Jordan Lee', nights: 15 },
  { name: 'Riley Chen', nights: 6 },
]
const active = shallowRef<(typeof guests)[number]>()
</script>

<style scoped>
.active-demo {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 1rem;
  align-items: center;
}
.active-demo-list {
  display: grid;
  gap: 0.125rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.active-demo-button {
  inline-size: 100%;
  justify-content: space-between;
  gap: 1rem;
}
.is-active {
  background: var(--ui-muted);
}
.active-demo-nights {
  color: var(--ui-text-muted);
}
@media (width < 40rem) {
  .active-demo {
    grid-template-columns: 1fr;
  }
}
</style>
