<template>
  <section class="demo">
    <h3>At a selection</h3>
    <p class="note">
      <code>trigger-el</code> also takes a rect: anything with <code>getBoundingClientRect()</code>,
      such as a <code>Range</code>. Select some text below and a toolbar opens over it. It follows
      the text as the page scrolls, and goes when the selection does.
    </p>
    <p class="passage" @pointerup="showAtSelection" @keyup="showAtSelection">
      A good tool disappears while you use it. You notice the handle only when it slips, and the
      blade only when it’s dull. The rest of the time you see the work.
    </p>
    <Popover
      v-model:open="open"
      :trigger-el="range"
      side="top"
      role="toolbar"
      aria-label="Selection"
      :ui="{ body: { style: { padding: '0.25rem' } } }"
    >
      <!-- Pressing a button keeps the selection, so the toolbar stays. -->
      <div class="toolbar" @mousedown.prevent>
        <Button size="sm" variant="ghost" @click="copy">
          <template #leading><PhCopy /></template>
          {{ copied ? 'Copied' : 'Copy' }}
        </Button>
        <Button size="sm" variant="ghost" @click="quote">
          <template #leading><PhQuotes /></template>
          Quote
        </Button>
      </div>
    </Popover>
    <blockquote v-for="(text, index) in quotes" :key="index" class="quote">{{ text }}</blockquote>
  </section>
</template>

<script setup lang="ts">
import { shallowRef } from 'vue'
import { useEventListener } from '@vueuse/core'
import { PhCopy, PhQuotes } from '@phosphor-icons/vue'
import { Button, Popover } from 'vael-ui'

const open = shallowRef(false)
const range = shallowRef<Range>()
const copied = shallowRef(false)
const quotes = shallowRef<string[]>([])

function showAtSelection(event: Event) {
  const selection = getSelection()
  if (!selection || selection.isCollapsed) return
  const picked = selection.getRangeAt(0)
  if (!(event.currentTarget as HTMLElement).contains(picked.commonAncestorContainer)) return
  // A copy: the live selection changes as soon as the toolbar is clicked.
  range.value = picked.cloneRange()
  copied.value = false
  open.value = true
}

async function copy() {
  await navigator.clipboard.writeText(range.value!.toString())
  copied.value = true
}

// Cleared anywhere, even by a click on the selected text itself, the toolbar goes too.
useEventListener(document, 'selectionchange', () => {
  if (getSelection()?.isCollapsed) open.value = false
})

function quote() {
  quotes.value = [...quotes.value, range.value!.toString().trim()]
  open.value = false
}
</script>

<style scoped>
.passage {
  max-inline-size: 34rem;
  line-height: 1.6;
}
.toolbar {
  display: flex;
  gap: 0.25rem;
}
.quote {
  margin-block-start: 0.75rem;
  padding-inline-start: 0.75rem;
  border-inline-start: 2px solid var(--ui-border);
  color: var(--ui-text-muted);
}
</style>
