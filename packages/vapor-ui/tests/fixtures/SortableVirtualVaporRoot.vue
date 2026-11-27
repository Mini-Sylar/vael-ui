<template>
  <div class="scroller">
    <Sortable
      v-model:items="items"
      item-key="id"
      label-key="title"
      :virtualize="48"
      :motion="false"
    >
      <template #item="{ item }">
        <div>{{ item.title }}</div>
      </template>
    </Sortable>
  </div>
</template>

<script setup lang="ts" vapor>
import { ref } from 'vue'
import { Sortable } from 'vael-ui/vapor'

const items = ref(Array.from({ length: 500 }, (_, i) => ({ id: i, title: `Task ${i}` })))
</script>

<style scoped>
.scroller {
  block-size: 480px;
  overflow: auto;
}
</style>
