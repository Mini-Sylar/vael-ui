<template>
  <section class="demo">
    <h3>Mentions with <code>#display</code></h3>
    <p class="note">
      <code>#display</code> draws the text over the textarea, wrapped and scrolled the same way, so
      finished <code>@mentions</code> can be highlighted and the one you're typing is a real element
      the list opens at. The list is a Menu with <code>input</code> and <code>trigger="@"</code>:
      the textarea keeps focus, its arrow keys and Enter pick someone, and Cmd+Z takes a pick back.
      Hover a mention: it sets
      <code>pointer-events: auto</code>
      to show a tooltip. The textarea underneath still handles the caret, selection and screen
      reader text.
    </p>
    <Textarea
      ref="field"
      v-model="text"
      :rows="3"
      class="composer"
      placeholder="Write a note, @ to mention someone"
      aria-label="Note"
      @keyup="syncCaret"
      @click="syncCaret"
      @input="syncCaret"
    >
      <template #display="{ value, placeholder }">
        <span v-if="!value" class="ghost">{{ placeholder }}</span>
        <template v-for="(part, i) in segments(value)" :key="i">
          <span v-if="part.kind === 'mention'" v-tooltip="part.person!.role" class="mention">{{
            part.text
          }}</span>
          <span v-else-if="part.kind === 'draft'" :ref="setDraft" class="draft">{{
            part.text
          }}</span>
          <template v-else>{{ part.text }}</template>
        </template>
      </template>
    </Textarea>
    <Menu
      :items="rows"
      :input-el="field"
      trigger="@"
      :filter="(item: MenuItemData, query: string) => item.value!.startsWith(query.toLowerCase())"
      :insert-text="(item: MenuItemData) => `@${item.value} `"
      :trigger-el="draftEl"
      aria-label="People"
    >
      <template #label="{ item }">
        <span class="person">
          <strong>{{ item.label }}</strong> <span>{{ byHandle.get(item.value!)!.role }}</span>
        </span>
      </template>
    </Menu>
  </section>
</template>

<script setup lang="ts">
import { shallowRef, useTemplateRef } from 'vue'
import { Menu, Textarea, vTooltip } from 'vael-ui'
import type { MenuItemData } from 'vael-ui'

interface Person {
  handle: string
  name: string
  role: string
}
const people: Person[] = [
  { handle: 'ada', name: 'Ada Lovelace', role: 'Analyst' },
  { handle: 'alan', name: 'Alan Turing', role: 'Research' },
  { handle: 'grace', name: 'Grace Hopper', role: 'Engineering' },
  { handle: 'katherine', name: 'Katherine Johnson', role: 'Navigation' },
  { handle: 'margaret', name: 'Margaret Hamilton', role: 'Flight software' },
]
const byHandle = new Map(people.map((person) => [person.handle, person]))

const text = shallowRef('Thanks @grace, can @alan review the draft?')
const field = useTemplateRef('field')
const caret = shallowRef(0)
const draftEl = shallowRef<HTMLElement | null>(null)
const setDraft = (el: unknown) => (draftEl.value = el as HTMLElement | null)

// The @word the caret is in, if any.
const draft = shallowRef<{ start: number; query: string } | null>(null)
function syncCaret() {
  const el = field.value?.textareaEl
  if (!el) return
  caret.value = el.selectionStart
  const match = /@(\w*)$/.exec(text.value.slice(0, caret.value))
  const next = match ? { start: match.index, query: match[1]!.toLowerCase() } : null
  draft.value = next
}
const rows: MenuItemData[] = people.map((person) => ({ label: person.name, value: person.handle }))

interface Segment {
  text: string
  kind: 'plain' | 'mention' | 'draft'
  person?: Person
}
function segments(value: string): Segment[] {
  const out: Segment[] = []
  const draftRange = draft.value ? [draft.value.start, caret.value] : null
  let at = 0
  const push = (end: number) => end > at && out.push({ text: value.slice(at, end), kind: 'plain' })
  for (const match of value.matchAll(/@(\w+)/g)) {
    const start = match.index!
    if (draftRange && start === draftRange[0]) continue
    const person = byHandle.get(match[1]!.toLowerCase())
    if (!person) continue
    push(start)
    out.push({ text: match[0], kind: 'mention', person })
    at = start + match[0].length
  }
  if (draftRange && draftRange[0] >= at) {
    push(draftRange[0])
    out.push({ text: value.slice(draftRange[0], draftRange[1]), kind: 'draft' })
    at = draftRange[1]
  }
  push(value.length)
  return out
}
</script>

<style scoped>
.composer {
  max-inline-size: 30rem;
}
.ghost {
  color: var(--ui-text-muted);
}
.mention {
  border-radius: 4px;
  background: color-mix(in oklab, var(--ui-info) 14%, transparent);
  color: var(--ui-info-text, var(--ui-info));
  pointer-events: auto;
}
.draft {
  color: var(--ui-info-text, var(--ui-info));
}
.person {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
  inline-size: 100%;
}
.person span {
  color: var(--ui-text-muted);
}
</style>
