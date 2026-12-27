<template>
  <div class="v-scroll-mask-demos">
    <Vertical />
    <Horizontal />
    <AlwaysFaded />
  </div>
</template>

<script setup lang="ts">
import Vertical from './VScrollMask/01-Vertical.vue'
import Horizontal from './VScrollMask/02-Horizontal.vue'
import AlwaysFaded from './VScrollMask/03-AlwaysFaded.vue'
</script>

<style scoped>
.v-scroll-mask-demos {
  display: grid;
  gap: 0.75rem;
}
</style>
