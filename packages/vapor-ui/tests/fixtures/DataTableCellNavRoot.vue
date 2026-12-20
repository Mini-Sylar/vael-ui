<template>
  <DataTable
    :data="people"
    row-key="id"
    cell-navigation
    :ui="{ th: ['head-a', { 'head-b': true }] }"
  >
    <template #columns="{ columnData }">
      <Column :data="columnData" field="name" label="Name" row-header />
      <Column
        :data="columnData"
        field="role"
        label="Role"
        :ui="{ td: (row: { id: string }) => ['role', row.id === '2' && 'is-two'] }"
      />
    </template>
  </DataTable>
  <button type="button" data-testid="drop-last" @click="people = people.slice(0, 2)">drop</button>
</template>

<script setup lang="ts" vapor>
import { DataTable, Column } from 'vael-ui/vapor'
import { shallowRef } from 'vue'

const people = shallowRef([
  { id: '1', name: 'Maria', role: 'Engineer' },
  { id: '2', name: 'James', role: 'Designer' },
  { id: '3', name: 'Sophie', role: 'Support' },
])
</script>
