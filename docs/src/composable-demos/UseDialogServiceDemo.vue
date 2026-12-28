<template>
  <section class="demo">
    <div class="demo-row">
      <Button variant="danger" :loading="false" @click="onDelete">Delete file</Button>
      <Button variant="outline" :loading="false" @click="onEditName">Open custom dialog</Button>
    </div>
    <p class="demo-status">Last result: <strong>{{ lastResult }}</strong></p>
  </section>
</template>

<script setup lang="ts">
import { shallowRef } from 'vue'
import { Button, openDialog } from 'vael-ui'
import RenameFileDialogBody from './RenameFileDialogBody.vue'
import DeleteFileDialogBody from './DeleteFileDialogBody.vue'

const lastResult = shallowRef('none yet')

// :loading="false" opts the trigger out of Button's own loading="auto":
// the awaited promise here spans the whole dialog interaction, not just a
// real request, so auto-detecting it as "loading" would be wrong.
async function onDelete() {
  const confirmed = await openDialog<void, boolean>(DeleteFileDialogBody, {
    title: 'Delete report.pdf?',
  }).result
  lastResult.value = confirmed === undefined ? 'dismissed' : String(confirmed)
}

async function onEditName() {
  const next = await openDialog<void, string>(RenameFileDialogBody, { title: 'Rename file' }).result
  lastResult.value = next === undefined ? 'dismissed' : next
}
</script>

<style scoped>
.demo {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.75rem;
}

.demo-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.demo-status {
  color: var(--ui-text-muted);
  font-size: 0.875rem;
}
</style>
