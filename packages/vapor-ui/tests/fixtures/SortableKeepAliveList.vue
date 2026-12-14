<template>
  <Sortable v-model:items="items" item-key="id" label-key="title" virtualize :motion="false">
    <template #item="{ item }">
      <div style="block-size: 40px">{{ drawn(item.title) }}</div>
    </template>
  </Sortable>
</template>

<script setup lang="ts" vapor>
import { ref } from 'vue'
import { Sortable } from 'vael-ui/vapor'

const items = ref(Array.from({ length: 1000 }, (_, i) => ({ id: i, title: `Task ${i}` })))
// Counts every row drawn, on the window for the test to read.
const drawn = (title: string) => ((window.__rowsDrawn = (window.__rowsDrawn ?? 0) + 1), title)
</script>
