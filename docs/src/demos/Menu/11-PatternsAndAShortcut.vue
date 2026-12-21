<template>
  <section class="demo">
    <h3>Several triggers, a pattern and a shortcut</h3>
    <p class="note">
      Each trigger is its own Menu on the same field. <code>@</code> finds people; a RegExp finds a
      page after <code>[[</code>, spaces and all, and the pick closes the link. Ctrl+Space, wired
      with VueUse’s <code>onKeyStroke</code>, opens the people list at the word you’re in.
    </p>
    <Textarea
      ref="field"
      v-model="text"
      :rows="3"
      class="composer"
      placeholder="Type @, [[ or press Ctrl+Space"
      aria-label="Note"
    />
    <Menu
      v-model:open="peopleOpen"
      :items="matching(people, personQuery)"
      :trigger-el="field"
      trigger="@"
      aria-label="People"
      @update:query="(word) => (personQuery = word)"
    />
    <Menu
      :items="matching(pages, pageQuery)"
      :trigger-el="field"
      :trigger="/\[\[([^\]]*)$/"
      :insert-text="(page) => `[[${page.label}]]`"
      aria-label="Pages"
      @update:query="(word) => (pageQuery = word)"
    />
  </section>
</template>

<script setup lang="ts">
import { shallowRef, useTemplateRef } from 'vue'
import { onKeyStroke } from '@vueuse/core'
import { Menu, Textarea } from 'vael-ui'
import type { MenuItemData } from 'vael-ui'

const people: MenuItemData[] = [
  { label: 'Alex Morgan', value: 'alex' },
  { label: 'Sam Taylor', value: 'sam' },
  { label: 'Jordan Lee', value: 'jordan' },
  { label: 'Riley Chen', value: 'riley' },
]
const pages: MenuItemData[] = [
  { label: 'Launch plan', value: 'launch' },
  { label: 'Design review notes', value: 'review' },
  { label: 'Release checklist', value: 'checklist' },
]

const field = useTemplateRef('field')
const text = shallowRef('')
const peopleOpen = shallowRef(false)
// Each Menu reports its own word; the rows that match it are yours to pass.
const personQuery = shallowRef('')
const pageQuery = shallowRef('')
const matching = (list: MenuItemData[], query: string) =>
  list.filter((item) => item.label!.toLowerCase().includes(query.toLowerCase()))

onKeyStroke(
  (event) => event.ctrlKey && event.code === 'Space',
  (event) => {
    event.preventDefault()
    peopleOpen.value = true
  },
  { target: () => field.value?.textareaEl },
)
</script>

<style scoped>
.composer {
  max-inline-size: 30rem;
}
</style>
