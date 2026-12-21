<template>
  <section class="demo">
    <h3>At a selection</h3>
    <p class="note">
      <code>trigger-el</code> also takes a rect, such as a <code>Range</code>. A rect has nothing to
      hover, so you open it with <code>v-model:open</code>. Select some text below to count it;
      clear the selection and it goes.
    </p>
    <p class="passage" @pointerup="countSelection" @keyup="countSelection">
      Write the way you talk to a friend who is smart but busy. Short sentences, common words, and
      the point first. Then stop.
    </p>
    <Tooltip v-model:open="open" :trigger-el="range">{{ count }}</Tooltip>
  </section>
</template>

<script setup lang="ts">
import { shallowRef } from 'vue'
import { useEventListener } from '@vueuse/core'
import { Tooltip } from 'vael-ui'

const open = shallowRef(false)
const range = shallowRef<Range>()
const count = shallowRef('')

function countSelection(event: Event) {
  const selection = getSelection()
  const picked = selection && !selection.isCollapsed ? selection.getRangeAt(0) : null
  if (!picked || !(event.currentTarget as HTMLElement).contains(picked.commonAncestorContainer))
    return
  const text = picked.toString().trim()
  const words = text.split(/\s+/).filter(Boolean).length
  count.value = `${words} ${words === 1 ? 'word' : 'words'}, ${text.length} characters`
  range.value = picked.cloneRange()
  open.value = true
}

// Cleared anywhere on the page, the count goes too.
useEventListener(document, 'selectionchange', () => {
  if (getSelection()?.isCollapsed) open.value = false
})
</script>

<style scoped>
.passage {
  max-inline-size: 34rem;
  line-height: 1.6;
}
</style>
