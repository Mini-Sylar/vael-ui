<template>
  <section class="demo">
    <h3>Full-width rows: <code>justify-content</code> and truncation on the button</h3>
    <p class="note">
      Alignment and truncation set on the button reach its label and icons. A class with
      <code>justify-content: space-between</code> puts the trailing icon at the far end, and
      <code>overflow: hidden</code> with <code>text-overflow: ellipsis</code> ends a long label in
      “…”. With Tailwind, that’s <code>class="justify-between truncate"</code>.
    </p>
    <nav class="rows" aria-label="Projects">
      <Button
        v-for="row in rows"
        :key="row.label"
        block
        variant="ghost"
        :motion="false"
        class="row"
      >
        <template #leading><component :is="row.icon" /></template>
        {{ row.label }}
        <template #trailing><PhCaretRight /></template>
      </Button>
    </nav>
  </section>
</template>

<script setup lang="ts">
import { Button } from 'vael-ui'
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
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
