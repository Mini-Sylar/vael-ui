<!-- A button whose label travels into the panel it grows into, around content with its own entrance. -->
<template>
  <Popover
    v-model:open="open"
    open-on-trigger-click
    :motion="{ morph: 'trigger', swap: 'sync', spring: { damping: 0.85, response: 0.32 } }"
  >
    <template #trigger>
      <Button><span v-animate="label" class="label">Feedback</span></Button>
    </template>
    <div key="form" v-animate="view" class="view">
      <span v-animate="label" class="label">Feedback</span>
      <Textarea aria-label="Feedback" :rows="3" />
    </div>
  </Popover>
</template>

<script setup lang="ts">
import { shallowRef } from 'vue'
import Button from '../../src/components/Button/Button.vue'
import Popover from '../../src/components/Popover/Popover.vue'
import Textarea from '../../src/components/Textarea/Textarea.vue'
import { vAnimate } from '../../src/motion/vAnimate'

const open = shallowRef(false)
const label = { layoutId: 'morph-label' }
const view = {
  initial: { opacity: 0, blur: 2, y: 4 },
  exit: { opacity: 0, blur: 2 },
  duration: 200,
  easing: 'out',
}
</script>

<style scoped>
.label {
  display: inline-block;
}
.view {
  inline-size: 18rem;
}
</style>
