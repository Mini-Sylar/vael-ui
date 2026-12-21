<template>
  <section class="demo">
    <h3>Driven from a field</h3>
    <p class="note">
      With <code>input-el</code> and <code>trigger</code>, typing <code>/</code> at the start or
      after a space opens the menu at that word and filters it as you type. ArrowUp, ArrowDown,
      Enter and Tab pick a row while focus stays in the field, and the pick replaces the word: Cmd+Z
      takes it back. Escape keeps it closed until the next word.
    </p>
    <Textarea
      ref="field"
      v-model="text"
      :rows="3"
      class="composer"
      placeholder="Type / for commands"
      aria-label="Message"
    />
    <Menu
      :items="commands"
      :input-el="field"
      trigger="/"
      :insert-text="snippet"
      aria-label="Commands"
    />
  </section>
</template>

<script setup lang="ts">
import { shallowRef, useTemplateRef } from 'vue'
import { PhCalendarBlank, PhCheckSquare, PhCode, PhListBullets } from '@phosphor-icons/vue'
import { Menu, Textarea } from 'vael-ui'
import type { MenuItemData } from 'vael-ui'

const commands: MenuItemData[] = [
  { label: 'Checklist', value: '- [ ] ', icon: PhCheckSquare },
  { label: 'Bulleted list', value: '- ', icon: PhListBullets },
  { label: 'Code block', value: '```\n\n```', icon: PhCode },
  { label: 'Today’s date', value: 'date', icon: PhCalendarBlank },
]

const field = useTemplateRef('field')
const text = shallowRef('')
// What a command puts in place of "/word".
const snippet = (item: MenuItemData) =>
  item.value === 'date' ? new Date().toLocaleDateString() : item.value!
</script>

<style scoped>
.composer {
  max-inline-size: 30rem;
}
</style>
