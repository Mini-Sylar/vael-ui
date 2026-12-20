<template>
  <section class="demo">
    <h3>Driven from a field</h3>
    <p class="note">
      With <code>input</code>, the field keeps focus and drives the menu: ArrowUp, ArrowDown, Enter
      and Tab move through and pick the rows, and every other key stays with the field. You decide
      when it opens and what <code>items</code> it shows; it opens at the word you're typing.
      Picking a row, Escape or a click away closes it. Type <code>/</code> anywhere after a space.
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
      :open="open"
      :items="matches"
      :input="field"
      aria-label="Commands"
      @update:open="(value: boolean) => !value && dismiss()"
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
// The "/word" the caret is in, at the start of the text or after a space.
const command = shallowRef<{ start: number; end: number; query: string } | null>(null)

function sync() {
  const el = field.value?.textareaEl
  if (!el) return
  const before = text.value.slice(0, el.selectionStart)
  const match = /(?:^|\s)\/(\w*)$/.exec(before)
  command.value = match
    ? { start: el.selectionStart - match[1]!.length - 1, end: el.selectionStart, query: match[1]! }
    : null
  if (command.value?.start !== dismissed) dismissed = null
  open.value = !!command.value && dismissed === null && matches.value.length > 0
}
// Escape or a click away puts it away for this "/"; the next one opens it again.
let dismissed: number | null = null
function dismiss() {
  open.value = false
  dismissed = command.value?.start ?? null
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
