<template>
  <section class="demo">
    <h3>One Select for many rows</h3>
    <p>
      Point <code>triggerEl</code> at the button that was pressed, and one Select serves the whole
      list. It draws no trigger of its own: each row costs a <code>Button</code>.
    </p>
    <ul class="rows">
      <li v-for="row in rows" :key="row.id">
        {{ row.title }}
        <Button
          variant="ghost"
          size="sm"
          aria-haspopup="listbox"
          :aria-expanded="open && current?.id === row.id"
          :aria-label="`Reviewer of ${row.title}: ${nameOf(row.reviewer)}`"
          @click="(event: MouseEvent) => toggle(event, row)"
        >
          {{ nameOf(row.reviewer) }}
        </Button>
      </li>
    </ul>
    <Select
      v-model:open="open"
      :model-value="current?.reviewer ?? null"
      :items="people"
      :trigger-el="trigger"
      align="end"
      filter
      @update:model-value="(value) => current && (current.reviewer = value)"
    />
  </section>
</template>

<script setup lang="ts">
import { ref, shallowRef } from 'vue'
import { Button, Select } from 'vael-ui'

interface Row {
  id: number
  title: string
  reviewer: string | null
}
const rows = ref<Row[]>([
  { id: 1, title: 'Pricing page', reviewer: 'alex' },
  { id: 2, title: 'Release notes', reviewer: null },
  { id: 3, title: 'Onboarding email', reviewer: 'sam' },
])
const people = [
  { value: null, label: 'Nobody' },
  { value: 'alex', label: 'Alex Morgan' },
  { value: 'jo', label: 'Jo Carter' },
  { value: 'sam', label: 'Sam Taylor' },
]
const nameOf = (id: string | null) => people.find((person) => person.value === id)?.label

const open = ref(false)
const current = ref<Row>()
const trigger = shallowRef<HTMLElement | null>(null)
function toggle(event: MouseEvent, row: Row) {
  if (open.value && current.value?.id === row.id) {
    open.value = false
    return
  }
  current.value = row
  trigger.value = event.currentTarget as HTMLElement
  open.value = true
}
</script>

<style scoped>
.rows {
  inline-size: min(100%, 24rem);
  margin: 0;
  padding: 0;
  list-style: none;
}

.rows li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-block: 0.25rem;
}
</style>
