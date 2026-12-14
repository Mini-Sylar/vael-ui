<template>
  <section class="demo">
    <h3>Full-width rows: <code>justify-content</code> and <code>v-truncate</code> on the button</h3>
    <p class="note">
      Alignment set on the button reaches its label and icons:
      <code>justify-content: space-between</code> puts the trailing icon at the far end.
      <code>v-truncate.marquee</code> ends a long label in “…” and keeps both icons whole; resting
      on it, or focusing it, slides the rest into view. Plain CSS truncation works too: with
      Tailwind, <code>class="justify-between truncate"</code>.
    </p>
    <nav class="rows" aria-label="Projects">
      <Button
        v-for="row in rows"
        :key="row.label"
        block
        variant="ghost"
        :motion="false"
        class="row"
        v-truncate.marquee
      >
        <template #leading><component :is="row.icon" /></template>
        {{ row.label }}
        <template #trailing><PhCaretRight /></template>
      </Button>
    </nav>
  </section>
</template>

<script setup lang="ts">
import { Button, vTruncate } from 'vael-ui'
import { PhCaretRight, PhFolder, PhFolderOpen, PhKanban } from '@phosphor-icons/vue'

const rows = [
  { label: 'Website', icon: PhFolder },
  { label: 'Quarterly planning and the roadmap review for every team', icon: PhKanban },
  { label: 'Archive', icon: PhFolderOpen },
]
</script>

<style scoped>
.rows {
  display: grid;
  gap: 0.125rem;
  max-inline-size: 18rem;
}
.row {
  justify-content: space-between;
}
</style>
