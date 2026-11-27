<template>
  <section class="demo">
    <h3>Your own mark</h3>
    <p class="note">
      <code>ui.box</code> shapes the box and the <code>#indicator</code> slot draws the mark in it,
      from the <code>checked</code> and <code>indeterminate</code> it receives. Here, a round box
      whose check draws itself in.
    </p>
    <div class="row">
      <Checkbox
        v-for="task in tasks"
        :key="task.value"
        v-model="done"
        :value="task.value"
        :label="task.label"
        :ui="{ box: { style: { borderRadius: '50%' } } }"
      >
        <template #indicator="{ checked }">
          <svg class="mark" :data-on="checked || undefined" viewBox="0 0 16 16" fill="none">
            <path
              d="M4 8.5l2.5 2.5 5.5-6"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        </template>
      </Checkbox>
    </div>
  </section>
</template>

<script setup lang="ts">
import { shallowRef } from 'vue'
import { Checkbox } from 'vael-ui'

const tasks = [
  { value: 'draft', label: 'Draft the brief' },
  { value: 'review', label: 'Get a review' },
  { value: 'ship', label: 'Ship it' },
]
const done = shallowRef<string[]>(['draft'])
</script>

<style scoped>
.row {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
}
.mark {
  inline-size: 0.75rem;
  block-size: 0.75rem;
}
.mark path {
  stroke-dasharray: 14;
  stroke-dashoffset: 14;
}
.mark[data-on] path {
  stroke-dashoffset: 0;
  transition: stroke-dashoffset var(--ui-duration-press) var(--ui-ease-out);
}
@media (prefers-reduced-motion: reduce) {
  .mark[data-on] path {
    transition: none;
  }
}
</style>
