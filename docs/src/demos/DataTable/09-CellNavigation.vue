<template>
  <section class="demo">
    <h3>Move cell by cell</h3>
    <p class="note">
      <code>cell-navigation</code> makes the body a grid, as in a planner. Tab in once, then the
      arrow keys move between cells, Home and End go to the row's ends, and Enter goes into a cell's
      own buttons (Escape comes back). <code>row-header</code> marks the column that names each row.
      A Column's <code>ui</code> styles its cells, here today's. <code>@cell-keydown</code> gets the
      keys the grid leaves alone, with the row and field: here Space flips a shift.
    </p>
    <DataTable :data="rota" row-key="id" cell-navigation @cell-keydown="onCellKeydown">
      <template #columns="{ Column }">
        <component :is="Column" field="name" label="Person" row-header />
        <component
          :is="Column"
          v-for="day in DAYS"
          :key="day"
          :field="day"
          :label="day"
          :ui="day === TODAY ? { th: 'today', td: 'today' } : undefined"
        >
          <template #cell="{ row }">
            <Button size="sm" variant="ghost" @click="toggle(row, day)">
              {{ row[day] ? 'On shift' : 'Off' }}
            </Button>
          </template>
        </component>
      </template>
    </DataTable>
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { Button, DataTable } from 'vael-ui'

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'] as const
type Day = (typeof DAYS)[number]
const TODAY: Day = 'Wed'
type Person = { id: number; name: string } & Record<Day, boolean>

const rota = ref<Person[]>([
  { id: 1, name: 'Alex Morgan', Mon: true, Tue: true, Wed: false, Thu: true, Fri: false },
  { id: 2, name: 'Sam Taylor', Mon: false, Tue: true, Wed: true, Thu: false, Fri: true },
  { id: 3, name: 'Jordan Lee', Mon: true, Tue: false, Wed: true, Thu: true, Fri: false },
])

function toggle(row: Person, day: Day) {
  row[day] = !row[day]
}

function onCellKeydown(event: KeyboardEvent, cell: { row: Person; field?: keyof Person }) {
  const day = DAYS.find((d) => d === cell.field)
  if (event.key !== ' ' || !day) return
  event.preventDefault()
  toggle(cell.row, day)
}
</script>

<style scoped>
:deep(.today) {
  background: color-mix(in oklab, var(--ui-primary) 8%, transparent);
}
</style>
