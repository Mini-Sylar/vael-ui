<template>
  <button
    v-for="row in rows"
    :key="row.id"
    type="button"
    aria-haspopup="listbox"
    :aria-label="`Assignee of ${row.id}`"
    :aria-expanded="open && current === row"
    @click="toggle($event, row)"
  >
    {{ row.who ?? 'Nobody' }}
  </button>
  <button type="button">After</button>
  <Select
    v-model:open="open"
    :model-value="current?.who ?? null"
    :items="people"
    :trigger-el="trigger"
    :filter="filter || undefined"
    :multiple="false"
    @update:model-value="(who) => current && (current.who = who as string)"
  />
</template>

<script setup lang="ts">
import { reactive, shallowRef } from 'vue'
import Select from '../../src/components/Select/Select.vue'

defineProps<{ filter?: true }>()

interface Row {
  id: string
  who: string | null
}
const rows = reactive<Row[]>([
  { id: 'one', who: 'sam' },
  { id: 'two', who: null },
])
const people = [
  { value: 'alex', label: 'Alex Morgan' },
  { value: 'jo', label: 'Jo Carter' },
  { value: 'sam', label: 'Sam Taylor' },
]
const trigger = shallowRef<HTMLElement | null>(null)
const current = shallowRef<Row | null>(null)
const open = shallowRef(false)
function toggle(event: MouseEvent, row: Row) {
  if (open.value && current.value === row) {
    open.value = false
    return
  }
  current.value = row
  trigger.value = event.currentTarget as HTMLElement
  open.value = true
}
</script>
