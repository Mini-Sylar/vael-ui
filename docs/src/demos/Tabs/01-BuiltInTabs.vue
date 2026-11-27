<template>
  <section class="demo">
    <h3>Built-in tabs</h3>
    <p class="note">
      Pass <code>items</code> and Tabs renders a tab for each, with the sliding indicator, roving
      focus and arrow keys. The <code>#tab</code> slot sets a tab's label from its
      <code>item</code> and <code>active</code> state, here with a count. Style the tabs through
      <code>ui.item</code>, and set <code>indicator="underline"</code> to underline the selected tab
      instead of filling it. For tabs of your own, use the default slot below.
    </p>
    <div class="stack">
      <Tabs v-model:active="active" :items="items" aria-label="Inbox">
        <template #tab="{ item, active: selected }">
          <span class="tab-label">
            {{ labels[item] }}
            <Badge v-if="counts[item]" :variant="selected ? 'primary' : 'muted'">
              {{ counts[item] }}
            </Badge>
          </span>
        </template>
      </Tabs>
      <Tabs
        v-model:active="active"
        :items="items"
        indicator="underline"
        aria-label="Inbox, underlined"
      >
        <template #tab="{ item }">{{ labels[item] }}</template>
      </Tabs>
    </div>
  </section>
</template>

<script setup lang="ts">
import { shallowRef } from 'vue'
import { Badge, Tabs } from 'vael-ui'

type Folder = 'inbox' | 'drafts' | 'archive'
const items: Folder[] = ['inbox', 'drafts', 'archive']
const labels: Record<Folder, string> = { inbox: 'Inbox', drafts: 'Drafts', archive: 'Archive' }
const counts: Record<Folder, number> = { inbox: 12, drafts: 3, archive: 0 }
const active = shallowRef<Folder>('inbox')
</script>

<style scoped>
.stack {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.75rem;
}
.tab-label {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
}
</style>
