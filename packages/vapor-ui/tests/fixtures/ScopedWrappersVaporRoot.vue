<template>
  <Drawer v-if="show === 'drawer'" :open="true" :motion="false" :ui="{ panel: 'my-drawer' }"
    >Drawer body</Drawer
  >
  <CascadeSelect
    v-else
    :open="true"
    aria-label="City"
    :items="items"
    :ui="{ panel: 'my-cascade' }"
  />
</template>

<script setup lang="ts" vapor>
import { CascadeSelect, Drawer } from 'vael-ui/vapor'

defineProps<{ show: 'drawer' | 'cascade' }>()
const items = [{ label: 'Accra', value: 'accra' }]
</script>

<style scoped>
.my-drawer,
.my-cascade {
  outline: 3px solid rgb(1, 2, 3);
}
</style>
