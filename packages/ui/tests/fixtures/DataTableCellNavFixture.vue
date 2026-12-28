<template>
  <DataTable
    :data="people"
    row-key="id"
    cell-navigation
    :selectable="selectable"
    :selection-mode="selectionMode"
    :scroll-height="scrollHeight"
    @cell-keydown="(event, cell) => onCell?.(event.key, cell.row.id, cell.field)"
  >
    <template #columns="{ Column }">
      <Column field="name" label="Person" row-header />
      <Column field="mon" label="Mon">
        <template #cell="{ row }">
          <button type="button" class="chip">{{ row.mon }}</button>
          <button type="button" class="chip">second</button>
        </template>
      </Column>
      <Column
        field="tue"
        label="Tue"
        :ui="{
          th: 'tue-head',
          td: (row: { id: number }) => ({
            class: ['tue', row.id === 2 && 'is-two'],
            style: { color: 'red' },
          }),
        }"
      />
    </template>
  </DataTable>
</template>

<script setup lang="ts">
import DataTable from '../../src/components/DataTable/DataTable.vue'

withDefaults(
  defineProps<{
    selectable?: boolean
    selectionMode?: 'checkbox' | 'row'
    scrollHeight?: string
    onCell?: (key: string, id: number, field: string | undefined) => void
  }>(),
  { selectable: false, selectionMode: 'checkbox', scrollHeight: undefined, onCell: undefined },
)

const people = [
  { id: 1, name: 'Ada', mon: 'Ship', tue: 'Rest' },
  { id: 2, name: 'Bo', mon: 'Plan', tue: 'Test' },
  { id: 3, name: 'Cy', mon: 'Call', tue: 'Read' },
]
</script>
