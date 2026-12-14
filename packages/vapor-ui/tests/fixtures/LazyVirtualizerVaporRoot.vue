<template>
  <Menu v-model:open="open" :items="items">
    <template #trigger><button class="trig">Open</button></template>
  </Menu>
  <DataTable class="table" :data="rows" row-key="id" scroll-height="200px" virtualize>
    <template #columns="{ Column }">
      <component :is="Column" field="name" label="Name" />
    </template>
  </DataTable>
</template>

<script setup lang="ts" vapor>
import { shallowRef } from 'vue'
import { DataTable, Menu } from 'vael-ui/vapor'

const open = shallowRef(true)
const items = Array.from({ length: 1000 }, (_, i) => ({ label: `Item ${i}`, value: `item-${i}` }))
const rows = Array.from({ length: 2000 }, (_, i) => ({ id: i, name: `Row ${i}` }))
</script>
