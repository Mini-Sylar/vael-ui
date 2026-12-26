<template>
  <section class="demo">
    <h3>Go to a row</h3>
    <p class="note">
      <code>scrollToRow(key)</code> on a template ref brings a row into view by its
      <code>row-key</code>, in a long virtual table too. With <code>rows</code> it turns to the
      row's page first.
    </p>
    <div class="row">
      <Button
        v-for="id in [12, 480, 940]"
        :key="id"
        size="sm"
        variant="secondary"
        @click="goTo(id)"
      >
        Order {{ id }}
      </Button>
    </div>
    <DataTable ref="table" :data="orders" row-key="id" scroll-height="16rem" virtualize>
      <template #columns="{ Column }">
        <component :is="Column" field="id" label="Order" :width="110" :ui="{ td: mark }" />
        <component :is="Column" field="customer" label="Customer" fill :ui="{ td: mark }" />
        <component :is="Column" field="total" label="Total" :width="110" :ui="{ td: mark }" />
      </template>
    </DataTable>
  </section>
</template>

<script setup lang="ts">
import { shallowRef, useTemplateRef } from 'vue'
import { Button, DataTable } from 'vael-ui'

const PEOPLE = ['Alex Morgan', 'Sam Taylor', 'Jordan Lee', 'Riley Chen', 'Casey Brooks']
const orders = Array.from({ length: 1000 }, (_, i) => ({
  id: i + 1,
  customer: PEOPLE[(i * 7) % PEOPLE.length]!,
  total: `$${20 + ((i * 37) % 480)}`,
}))

const table = useTemplateRef('table')
const found = shallowRef(0)
const mark = (order: { id: number }) => (order.id === found.value ? 'found' : '')

function goTo(id: number) {
  found.value = id
  table.value?.scrollToRow(id, 'center')
}
</script>

<style scoped>
.row {
  margin-block-end: 0.75rem;
}

:deep(.found) {
  background: var(--ui-muted);
  font-weight: 600;
}
</style>
