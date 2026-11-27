<template>
  <div class="scroller">
    <Sortable
      v-model:items="items"
      item-key="id"
      label-key="title"
      :virtualize="40"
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

const props = withDefaults(defineProps<{ count?: number }>(), { count: 500 })
const items = ref(Array.from({ length: props.count }, (_, i) => ({ id: i, title: `Task ${i}` })))
</script>

<style scoped>
.scroller {
  block-size: 480px;
  overflow: auto;
}
</style>
