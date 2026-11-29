<template>
  <button data-testid="open-dialog" @click="dialog = true">Open dialog</button>
  <output data-testid="state-dialog">{{ dialog ? 'open' : 'closed' }}</output>
  <output data-testid="state-menu">{{ menu ? 'open' : 'closed' }}</output>

  <Dialog v-model:open="dialog" aria-label="Sheet" close-on-history-back>
    <Menu v-model:open="menu" :items close-on-history-back @select="onSelect">
      <template #trigger><button data-testid="trigger">Actions</button></template>
    </Menu>
  </Dialog>
</template>

<script setup lang="ts">
import { shallowRef } from 'vue'
import Dialog from '../../src/components/Dialog/Dialog.vue'
import Menu from '../../src/components/Menu/Menu.vue'

const dialog = shallowRef(false)
const menu = shallowRef(false)
const items = [
  { label: 'Rename', value: 'rename' },
  { label: 'Open page', value: 'go' },
]

// A link whose page still has to load: a popstate in between cancels it, as vue-router's does.
function onSelect(item: { value: string }) {
  if (item.value !== 'go') return
  let cancelled = false
  const cancel = () => (cancelled = true)
  window.addEventListener('popstate', cancel)
  setTimeout(() => {
    window.removeEventListener('popstate', cancel)
    if (!cancelled) history.pushState({ page: 'loaded later' }, '')
  }, 300)
}
</script>
