<template>
  <section class="demo">
    <h3>Driven from a field</h3>
    <p class="note">
      With the field as <code>trigger-el</code> and a <code>trigger</code>, typing <code>/</code> at
      the start or after a space opens the menu at that word and filters it as you type. ArrowUp,
      ArrowDown, Enter and Tab pick a row while focus stays in the field, and the pick replaces the
      word: Cmd+Z takes it back. Escape keeps it closed until the next word.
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
      :items="matching"
      :trigger-el="field"
      trigger="/"
      :insert-text="snippet"
      aria-label="Commands"
      @update:query="(word) => (query = word)"
    />
  </section>
</template>

<script setup lang="ts">
import { computed, shallowRef, useTemplateRef } from 'vue'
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
// Menu reports the word after "/"; which commands match it is yours to say.
const query = shallowRef('')
const matching = computed(() =>
  commands.filter((command) => command.label!.toLowerCase().includes(query.value.toLowerCase())),
)
// What a command puts in place of "/word".
const snippet = (item: MenuItemData) =>
  item.value === 'date' ? new Date().toLocaleDateString() : item.value!
</script>

<style scoped>
.composer {
  max-inline-size: 30rem;
}
</style>
