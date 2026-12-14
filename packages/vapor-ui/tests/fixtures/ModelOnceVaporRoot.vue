<template>
  <Drawer :open="true" @update:open="(v: boolean) => calls.push(v)"><p>body</p></Drawer>
</template>

<script setup lang="ts" vapor>
// Built `vael-ui/vapor`: a controlled Drawer whose parent hasn't answered, counting each close.
import { Drawer } from 'vael-ui/vapor'

defineProps<{ calls: boolean[] }>()
</script>
