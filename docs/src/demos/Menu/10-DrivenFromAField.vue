<template>
  <section class="demo">
    <h3>Driven from a field</h3>
    <p class="note">
      With <code>input</code>, the field keeps focus and drives the menu: ArrowUp, ArrowDown, Enter
      and Tab move through and pick the rows, and every other key stays with the field. You decide
      when it opens and what <code>items</code> it shows. Type <code>/</code> at the start of a
      line.
    </p>
    <Textarea
      ref="field"
      v-model="text"
      :rows="3"
      class="composer"
      placeholder="Type / for commands"
      aria-label="Message"
      @input="sync"
      @click="sync"
      @keyup="onKeyup"
    />
    <Menu
      v-model:open="open"
      :items="matches"
      :input="field"
      :trigger-el="field"
      aria-label="Commands"
      @select="insert"
    />
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, shallowRef, useTemplateRef } from 'vue'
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
const open = shallowRef(false)
// The "/word" the caret is in, at the start of a line.
const command = shallowRef<{ start: number; end: number; query: string } | null>(null)

function sync() {
  const el = field.value?.textareaEl
  if (!el) return
  const before = text.value.slice(0, el.selectionStart)
  const match = /(?:^|\n)\/(\w*)$/.exec(before)
  command.value = match
    ? { start: el.selectionStart - match[1]!.length - 1, end: el.selectionStart, query: match[1]! }
    : null
  open.value = !!command.value && matches.value.length > 0
}
// The arrow keys the menu leaves alone move the caret, which can leave the command.
function onKeyup(event: KeyboardEvent) {
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') sync()
}

const matches = computed(() => {
  const query = command.value?.query.toLowerCase() ?? ''
  return commands.filter((item) => item.label.toLowerCase().includes(query))
})

async function insert(item: MenuItemData) {
  const el = field.value?.textareaEl
  if (!command.value || !el) return
  const snippet = item.value === 'date' ? new Date().toLocaleDateString() : item.value!
  const { start, end } = command.value
  text.value = text.value.slice(0, start) + snippet + text.value.slice(end)
  command.value = null
  await nextTick()
  el.setSelectionRange(start + snippet.length, start + snippet.length)
}
</script>

<style scoped>
.composer {
  max-inline-size: 30rem;
}
</style>
