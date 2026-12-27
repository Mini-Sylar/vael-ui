<template>
  <div ref="box" style="block-size: 300px; overflow-y: auto">
    <ul :style="listStyle">
      <li
        v-for="row in items"
        :key="row.index"
        :ref="measureRow(row.index)"
        :data-virtual-index="row.index"
        :style="dynamic ? { ...row.style, blockSize: 'auto' } : row.style"
      >
        Row {{ row.index }}
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { useVirtualizer } from '../../src/composables/useVirtualizer'

const props = defineProps<{ dynamic?: boolean }>()

const { items, listStyle, measureRow } = useVirtualizer({
  containerEl: useTemplateRef<HTMLElement>('box'),
  count: 1000,
  dynamic: () => props.dynamic,
})
</script>
