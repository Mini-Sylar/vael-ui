<!-- A menu two levels deep: a strip held one panel along, inside a popover that closes. -->
<template>
  <Popover v-model:open="open" aria-label="Levels">
    <template #trigger><button type="button">Levels</button></template>
    <div v-animate="{ animate: { x: deep ? '-100%' : '0%' } }" class="strip">One</div>
  </Popover>
</template>

<script setup lang="ts" vapor>
import { shallowRef } from 'vue'
import { Popover } from 'vael-ui/vapor'
import { vAnimateVapor as vAnimate } from 'vael-ui/motion'

const open = shallowRef(true)
const deep = shallowRef(false)
defineExpose({ open, deep })
</script>
