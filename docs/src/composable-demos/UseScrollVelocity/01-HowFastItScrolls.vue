<template>
  <section class="demo">
    <h3>How fast a list scrolls</h3>
    <p class="note">
      <code>useScrollVelocity</code> is the scroll speed in px per second: positive going down,
      negative going up, and back to 0 when it stops. Flick the list and watch the bar.
    </p>
    <div class="row">
      <Progress
        class="meter"
        :value="Math.min(100, (Math.abs(velocity) / 4000) * 100)"
        aria-label="Scroll speed"
      />
      <span class="status">{{ velocity }} px/s</span>
    </div>
    <div ref="list" class="scroll-list" tabindex="0" aria-label="Rows">
      <div v-for="n in 200" :key="n" class="scroll-row">Row {{ n }}</div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { Progress } from 'vael-ui'
import { useScrollVelocity } from 'vael-ui/motion'

const list = useTemplateRef<HTMLElement>('list')
const velocity = useScrollVelocity(list)
</script>

<style scoped>
.row {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  max-inline-size: 22rem;
  margin-bottom: 0.75rem;
}
.meter {
  flex: 1;
}
.status {
  min-inline-size: 6rem;
  text-align: end;
  color: var(--ui-text-muted);
  font-size: 0.8125rem;
  font-variant-numeric: tabular-nums;
}
.scroll-list {
  max-inline-size: 16rem;
  max-block-size: 10rem;
  overflow-y: auto;
  padding: 0.25rem;
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-radius);
}
.scroll-list:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: 2px;
}
.scroll-row {
  padding: 0.375rem 0.75rem;
  font-size: 0.875rem;
}
</style>
