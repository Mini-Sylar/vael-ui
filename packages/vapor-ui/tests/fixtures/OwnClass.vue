<template>
  <div>
    <div v-hover-indicator="'.row'" class="list" :class="{ busy }">
      <button class="row" @click="busy = !busy">One</button>
    </div>
    <div v-scroll-mask.fixed class="belt" :class="{ busy }" />
  </div>
</template>

<script setup vapor lang="ts">
import { shallowRef } from 'vue'
import { vHoverIndicator, vScrollMask } from 'vael-ui/vapor'

const busy = shallowRef(false)
defineExpose({ busy })
</script>
