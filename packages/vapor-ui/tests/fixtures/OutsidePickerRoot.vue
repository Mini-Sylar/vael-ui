<template>
  <button
    v-for="row in rows"
    :key="row.id"
    type="button"
    :aria-label="`Pick for ${row.id}`"
    :aria-expanded="open && current === row"
    @click="toggle($event, row)"
  >
    {{ row.value ?? 'None' }}
  </button>
  <button type="button">After</button>
  <Select
    v-if="kind === 'select'"
    v-model:open="open"
    :model-value="current?.value as string | null"
    :items="flat"
    :trigger-el="trigger"
    @update:model-value="set"
  />
  <TreeSelect
    v-else-if="kind === 'tree'"
    v-model:open="open"
    :model-value="current?.value as string | null"
    :items="flat"
    :trigger-el="trigger"
    @update:model-value="set"
  />
  <CascadeSelect
    v-else-if="kind === 'cascade'"
    v-model:open="open"
    :model-value="current?.value as string | null"
    :items="flat"
    :trigger-el="trigger"
    @update:model-value="set"
  />
  <DatePicker
    v-else-if="kind === 'date'"
    v-model:open="open"
    :model-value="current?.value ? new Date(2026, 4, 12) : null"
    :trigger-el="trigger"
    @update:model-value="(date) => set(date instanceof Date ? `day ${date.getDate()}` : null)"
  />
  <ColorPicker
    v-else
    v-model:open="open"
    :model-value="current?.value ? '#ff0000' : '#000000'"
    :presets="['#00ff00']"
    :trigger-el="trigger"
    @update:model-value="set"
  />
</template>

<script setup lang="ts" vapor>
import { reactive, shallowRef } from 'vue'
import { CascadeSelect, ColorPicker, DatePicker, Select, TreeSelect } from 'vael-ui/vapor'

defineProps<{ kind: string }>()

interface Row {
  id: string
  value: string | null
}
const rows = reactive<Row[]>([
  { id: 'one', value: 'b' },
  { id: 'two', value: null },
])
const flat = [
  { value: 'a', label: 'Alpha' },
  { value: 'b', label: 'Beta' },
  { value: 'c', label: 'Gamma' },
]
const trigger = shallowRef<HTMLElement | null>(null)
const current = shallowRef<Row | null>(null)
const open = shallowRef(false)
function set(value: unknown) {
  if (current.value) current.value.value = value as string | null
}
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
