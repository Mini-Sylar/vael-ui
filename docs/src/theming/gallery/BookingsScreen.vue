<template>
  <div class="screen">
    <header class="head">
      <h3>Bookings</h3>
      <div class="tools">
        <SelectButton
          v-model="range"
          :items="ranges"
          :allow-empty="false"
          size="sm"
          aria-label="Range"
        />
        <Button size="sm" @click="$emit('book')">
          <template #leading><PhPlus /></template>
          New booking
        </Button>
      </div>
    </header>

    <DataTable :data="rows" row-key="id" size="sm">
      <template #columns="{ Column }">
        <component :is="Column" field="name" label="Band" sortable />
        <component :is="Column" field="room" label="Room" />
        <component :is="Column" field="time" label="Time" />
        <component :is="Column" field="status" label="Status">
          <template #cell="{ row }">
            <Tag :variant="row.variant">{{ row.status }}</Tag>
          </template>
        </component>
      </template>
      <template #footer>
        <Pagination v-model:page="page" :total="48" :page-size="4" :sibling-count="0" />
      </template>
    </DataTable>
  </div>
</template>

<script setup lang="ts">
import { shallowRef } from 'vue'
import { Button, DataTable, Pagination, SelectButton, Tag } from 'vael-ui'
import { PhPlus } from '@phosphor-icons/vue'

defineEmits<{ book: [] }>()

const range = shallowRef('week')
const ranges = [
  { label: 'Day', value: 'day' },
  { label: 'Week', value: 'week' },
  { label: 'Month', value: 'month' },
]
const page = shallowRef(1)
const rows = [
  {
    id: 1,
    name: 'The Quiet Hours',
    room: 'Live room',
    time: 'Mon 10:00',
    status: 'Paid',
    variant: 'success' as const,
  },
  {
    id: 2,
    name: 'Sam Taylor',
    room: 'Vocal booth',
    time: 'Mon 13:30',
    status: 'Due',
    variant: 'warning' as const,
  },
  {
    id: 3,
    name: 'Jordan Lee Trio',
    room: 'Control room',
    time: 'Tue 09:00',
    status: 'Paid',
    variant: 'success' as const,
  },
  {
    id: 4,
    name: 'Riley Chen',
    room: 'Live room',
    time: 'Tue 16:00',
    status: 'Cancelled',
    variant: 'danger' as const,
  },
]
</script>

<style scoped>
.screen {
  display: grid;
  gap: 1rem;
}
.head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}
h3 {
  margin: 0;
  font-size: 1.5rem;
  text-wrap: balance;
}
.tools {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
</style>
