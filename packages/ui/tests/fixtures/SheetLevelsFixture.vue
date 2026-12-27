<template>
  <BottomSheet v-model:open="open" :snap-points="[{ id: 'fit', height: 'fit' }]">
    <div v-animate.size style="overflow: clip">
      <div :key="String(deep)" v-animate="deep ? DEEPER : SHALLOWER" class="level">Boats</div>
    </div>
  </BottomSheet>
</template>

<script setup lang="ts">
import BottomSheet from '../../src/components/BottomSheet/BottomSheet.vue'
import { vAnimate } from '../../src/motion'

const open = defineModel<boolean>('open', { required: true })
defineProps<{ deep: boolean }>()
const DEEPER = { initial: { x: '100%', opacity: 0 }, exit: { x: '100%', opacity: 0 } }
const SHALLOWER = {
  initial: { x: '-30%', opacity: 0 },
  exit: { x: '-30%', opacity: 0 },
  appear: false,
}
</script>
